import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { RealtimeChannel } from '@supabase/supabase-js';
import { SupabaseService } from './supabase.service';
import { AutenticacionService } from './auth.service';
import { ToastService } from './toast.service';
import { esObjetoInexistente } from './recompensas.service';
import { esSinConexion } from '../utils/red';
import { MAX_NOTIFICACIONES, Notificacion, agregarNotificacion, contarNoLeidas, destinoNotificacion } from '../utils/notificaciones';

export type EstadoNotificaciones = 'inactivo' | 'cargando' | 'ok' | 'sin_conexion' | 'error' | 'pendiente_base';
/** Permiso de avisos del navegador ('no_soportado' si no hay Notification API). */
export type PermisoAvisos = NotificationPermission | 'no_soportado';

/**
 * Notificaciones del usuario (tabla `notificaciones`, que solo llena la base):
 * - carga las últimas 50 propias y se suscribe por Realtime a los INSERT de su usuario_id;
 * - marca como leída una o todas (UPDATE de `leida`, la única columna que el usuario puede cambiar);
 * - aviso del navegador con el service worker (showNotification) solo para las que llegan en vivo.
 * Arranca y se limpia sola según la sesión (effect sobre usuarioActual).
 */
@Injectable({ providedIn: 'root' })
export class NotificacionesService {
  private supabase = inject(SupabaseService);
  private auth = inject(AutenticacionService);
  private toast = inject(ToastService);

  lista = signal<Notificacion[]>([]);
  noLeidas = computed(() => contarNoLeidas(this.lista()));
  estado = signal<EstadoNotificaciones>('inactivo');
  permisoAvisos = signal<PermisoAvisos>(this.leerPermiso());

  private usuarioId: string | null = null;
  private canal: RealtimeChannel | null = null;

  constructor() {
    if (typeof window === 'undefined') return;
    effect(() => {
      const id = this.auth.usuarioActual()?.id ?? null;
      untracked(() => {
        if (id && id !== this.usuarioId) this.iniciar(id);
        else if (!id && this.usuarioId) this.detener();
      });
    });
  }

  private async iniciar(usuarioId: string): Promise<void> {
    this.detener();
    this.usuarioId = usuarioId;
    await this.cargar();
    // Si mientras cargaba se cerró la sesión o cambió el usuario, no suscribir
    if (this.usuarioId === usuarioId && this.estado() !== 'pendiente_base') this.suscribir(usuarioId);
  }

  /** Corta la suscripción y vacía la lista (al cerrar sesión). */
  detener(): void {
    if (this.canal) {
      try {
        this.supabase.client.removeChannel(this.canal);
      } catch (e) {
        console.warn('No se pudo cerrar el canal de notificaciones:', e);
      }
      this.canal = null;
    }
    this.usuarioId = null;
    this.lista.set([]);
    this.estado.set('inactivo');
  }

  /** Últimas 50 propias, más nuevas primero. */
  async cargar(): Promise<void> {
    const id = this.usuarioId;
    if (!id) return;
    this.estado.set('cargando');
    const { data, error } = await this.supabase.client
      .from('notificaciones')
      .select('*')
      .eq('usuario_id', id)
      .order('creada_en', { ascending: false })
      .limit(MAX_NOTIFICACIONES);
    if (this.usuarioId !== id) return;
    if (error) {
      if (esObjetoInexistente(error)) this.estado.set('pendiente_base');
      else if (esSinConexion(error)) this.estado.set('sin_conexion');
      else {
        console.error('Error al cargar notificaciones:', error);
        this.estado.set('error');
      }
      return;
    }
    this.lista.set((data ?? []) as Notificacion[]);
    this.estado.set('ok');
  }

  private suscribir(usuarioId: string): void {
    this.canal = this.supabase.client
      .channel(`notificaciones-${usuarioId}-${Date.now()}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'notificaciones', filter: `usuario_id=eq.${usuarioId}` },
        (payload) => {
          const n = payload.new as Notificacion;
          if (!n?.id || n.usuario_id !== this.usuarioId) return;
          this.lista.update((l) => agregarNotificacion(l, n));
          this.avisar(n);
        }
      )
      .subscribe((estado) => {
        // Al reconectar el canal se recarga la lista por si llegaron notificaciones mientras estaba caído
        if (estado === 'SUBSCRIBED' && this.estado() !== 'ok') this.cargar();
      });
  }

  async marcarLeida(n: Notificacion): Promise<void> {
    if (n.leida) return;
    this.lista.update((l) => l.map((x) => (x.id === n.id ? { ...x, leida: true } : x)));
    const { error } = await this.supabase.client.from('notificaciones').update({ leida: true }).eq('id', n.id);
    if (error) {
      console.error('No se pudo marcar la notificación como leída:', error);
      this.lista.update((l) => l.map((x) => (x.id === n.id ? { ...x, leida: false } : x)));
      this.toast.error('No pudimos marcar el aviso como leído. Probá de nuevo.');
    }
  }

  async marcarTodas(): Promise<void> {
    const id = this.usuarioId;
    if (!id || this.noLeidas() === 0) return;
    const antes = this.lista();
    this.lista.update((l) => l.map((x) => ({ ...x, leida: true })));
    const { error } = await this.supabase.client
      .from('notificaciones')
      .update({ leida: true })
      .eq('usuario_id', id)
      .eq('leida', false);
    if (error) {
      console.error('No se pudieron marcar las notificaciones como leídas:', error);
      this.lista.set(antes);
      this.toast.error('No pudimos marcar los avisos como leídos. Probá de nuevo.');
    }
  }

  // ---------- Avisos del navegador ----------

  private leerPermiso(): PermisoAvisos {
    return typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'no_soportado';
  }

  /** Pide el permiso; solo se llama desde un gesto del usuario (botón del panel de la campana). */
  async activarAvisosNavegador(): Promise<void> {
    if (this.leerPermiso() === 'no_soportado') {
      this.permisoAvisos.set('no_soportado');
      return;
    }
    try {
      this.permisoAvisos.set(await Notification.requestPermission());
    } catch {
      this.permisoAvisos.set(this.leerPermiso());
    }
    if (this.permisoAvisos() === 'granted') this.toast.exito('Listo: te vamos a avisar en el navegador mientras CineApp esté abierta.');
    else if (this.permisoAvisos() === 'denied') this.toast.aviso('El navegador bloqueó los avisos. Podés habilitarlos desde la configuración del sitio.');
  }

  /**
   * Aviso de una notificación que llegó en vivo. Con permiso y service worker activo: notificación del
   * sistema (showNotification; `new Notification()` falla en Chrome para Android). Si no hay permiso o
   * no hay service worker (por ejemplo en desarrollo), aviso dentro de la app.
   */
  private async avisar(n: Notificacion): Promise<void> {
    const reg = this.permisoAvisos() === 'granted' ? await this.registroServiceWorker() : null;
    if (reg) {
      try {
        const url = destinoNotificacion(n) ?? '/';
        await reg.showNotification(n.titulo, {
          body: n.mensaje,
          icon: '/icons/icon-192x192.png',
          badge: '/icons/icon-72x72.png',
          tag: n.id,
          // El service worker de Angular abre o enfoca la app en esta URL al tocar el aviso
          data: { onActionClick: { default: { operation: 'navigateLastFocusedOrOpen', url } } },
        });
        return;
      } catch (e) {
        console.warn('No se pudo mostrar el aviso del navegador:', e);
      }
    }
    this.toast.info(`${n.titulo}: ${n.mensaje}`);
  }

  /** Registro del service worker si está activo (con un límite de espera: en desarrollo no hay). */
  private async registroServiceWorker(): Promise<ServiceWorkerRegistration | null> {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return null;
    if (!navigator.serviceWorker.controller) return null;
    const limite = new Promise<null>((r) => setTimeout(() => r(null), 1500));
    return Promise.race([navigator.serviceWorker.ready, limite]);
  }
}
