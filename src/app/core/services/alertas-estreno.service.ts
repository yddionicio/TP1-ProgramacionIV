import { Injectable, inject, signal } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { Movie } from '../models/movie.model';

export interface InfoPreventa {
  esEstrenoFuturo: boolean;
  diasPreventa: number;
  fechaInicioPreventa: Date | null;
  fechaInicioPreventaTexto: string; // "dd/mm"
  preventaAbierta: boolean; // Si hoy >= fechaInicioPreventa y hoy < fecha_estreno
  preventaFutura: boolean; // Si hoy < fechaInicioPreventa
  precioPreventa?: number | null;
}

export interface AlertaNotificada {
  alertaId: string;
  peliculaId: string;
  nombrePelicula: string;
  imagenUrl: string;
  fechaEstreno: string;
  precioPreventa?: number | null;
}

export function calcularInfoPreventa(pelicula: Partial<Movie> | null | undefined): InfoPreventa {
  if (!pelicula || !pelicula.fecha_estreno) {
    return {
      esEstrenoFuturo: false,
      diasPreventa: 0,
      fechaInicioPreventa: null,
      fechaInicioPreventaTexto: '',
      preventaAbierta: false,
      preventaFutura: false,
    };
  }

  // Parsear fecha_estreno asegurando comparación precisa de fechas a medianoche
  const partes = pelicula.fecha_estreno.split('-');
  const ano = parseInt(partes[0], 10);
  const mes = parseInt(partes[1], 10) - 1;
  const dia = parseInt(partes[2], 10);
  const fechaEstreno = new Date(ano, mes, dia, 0, 0, 0);

  const ahora = new Date();
  const hoyMedianoche = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate(), 0, 0, 0);

  // Si hoy ya es la fecha de estreno o posterior: pasó el estreno, desaparece la preventa
  if (hoyMedianoche.getTime() >= fechaEstreno.getTime()) {
    return {
      esEstrenoFuturo: false,
      diasPreventa: 0,
      fechaInicioPreventa: null,
      fechaInicioPreventaTexto: '',
      preventaAbierta: false,
      preventaFutura: false,
      precioPreventa: null,
    };
  }

  // Si es estreno futuro:
  const diasPreventa = pelicula.dias_preventa != null && pelicula.dias_preventa > 0
    ? pelicula.dias_preventa
    : 7;

  const fechaInicioMs = fechaEstreno.getTime() - diasPreventa * 86_400_000;
  const fechaInicio = new Date(fechaInicioMs);

  const diaStr = String(fechaInicio.getDate()).padStart(2, '0');
  const mesStr = String(fechaInicio.getMonth() + 1).padStart(2, '0');
  const fechaTexto = `${diaStr}/${mesStr}`;

  const preventaAbierta = hoyMedianoche.getTime() >= fechaInicioMs;
  const preventaFutura = hoyMedianoche.getTime() < fechaInicioMs;

  return {
    esEstrenoFuturo: true,
    diasPreventa,
    fechaInicioPreventa: fechaInicio,
    fechaInicioPreventaTexto: fechaTexto,
    preventaAbierta,
    preventaFutura,
    precioPreventa: pelicula.precio_preventa,
  };
}

@Injectable({ providedIn: 'root' })
export class AlertasEstrenoService {
  private supabase = inject(SupabaseService);

  // Alertas abiertas para mostrar al usuario en la sesión actual
  alertasAbiertas = signal<AlertaNotificada[]>([]);
  modalAlertaAbierto = signal<boolean>(false);

  /**
   * Suscribe al usuario para recibir alerta cuando abra la venta de la película.
   */
  async suscribirAlerta(peliculaId: string, usuarioId: string): Promise<void> {
    const { error } = await this.supabase.client
      .from('alertas_estreno')
      .insert({
        pelicula_id: peliculaId,
        usuario_id: usuarioId,
        notificada: false,
      });

    if (error) {
      // Si ya existía, no lanzamos error
      if (error.code === '23505') return;
      throw error;
    }

    // Solicitar permiso de Notification API si aún no se solicitó
    this.solicitarPermisoNavegador();
  }

  /**
   * Comprueba si el usuario ya está suscrito a la alerta de una película.
   */
  async consultarSuscripcion(peliculaId: string, usuarioId: string): Promise<boolean> {
    try {
      const { data, error } = await this.supabase.client
        .from('alertas_estreno')
        .select('id')
        .eq('pelicula_id', peliculaId)
        .eq('usuario_id', usuarioId)
        .maybeSingle();

      return !error && !!data;
    } catch {
      return false;
    }
  }

  /**
   * Al iniciar sesión y al abrir la app:
   * Busca alertas donde `notificada = false` cuya preventa ya haya abierto.
   * Muestra el aviso en la app, lanza Notification si está disponible y marca `notificada = true`.
   */
  async verificarAlertasPendientes(usuarioId: string): Promise<AlertaNotificada[]> {
    try {
      const { data, error } = await this.supabase.client
        .from('alertas_estreno')
        .select(`
          id,
          pelicula_id,
          notificada,
          peliculas(
            id,
            nombre,
            fecha_estreno,
            dias_preventa,
            precio_preventa,
            imagen_url
          )
        `)
        .eq('usuario_id', usuarioId)
        .eq('notificada', false);

      if (error || !data || data.length === 0) {
        return [];
      }

      const notificadasAhora: AlertaNotificada[] = [];
      const idsAMarcar: string[] = [];

      for (const item of data) {
        const peli = item.peliculas as any;
        if (!peli) continue;

        const info = calcularInfoPreventa(peli);
        // Si la preventa ya abrió o la película ya se estrenó
        if (info.preventaAbierta || !info.esEstrenoFuturo) {
          notificadasAhora.push({
            alertaId: item.id,
            peliculaId: peli.id,
            nombrePelicula: peli.nombre,
            imagenUrl: peli.imagen_url,
            fechaEstreno: peli.fecha_estreno,
            precioPreventa: peli.precio_preventa,
          });
          idsAMarcar.push(item.id);
        }
      }

      if (idsAMarcar.length > 0) {
        // Marcar en la base de datos notificada = true
        await this.supabase.client
          .from('alertas_estreno')
          .update({ notificada: true })
          .in('id', idsAMarcar);

        this.alertasAbiertas.set(notificadasAhora);
        this.modalAlertaAbierto.set(true);

        // Disparar Notification API en el navegador si está permitido
        this.dispararNotificacionesNavegador(notificadasAhora);
      }

      return notificadasAhora;
    } catch (err) {
      console.warn('Error al verificar alertas pendientes:', err);
      return [];
    }
  }

  cerrarModal(): void {
    this.modalAlertaAbierto.set(false);
  }

  private solicitarPermisoNavegador(): void {
    if (typeof window !== 'undefined' && 'Notification' in window) {
      if (Notification.permission === 'default') {
        Notification.requestPermission().catch(() => {});
      }
    }
  }

  private dispararNotificacionesNavegador(alertas: AlertaNotificada[]): void {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    if (Notification.permission !== 'granted') return;

    for (const a of alertas) {
      try {
        new Notification(`¡Ya abrió la preventa de ${a.nombrePelicula}!`, {
          body: `Conseguí tus entradas anticipadas en CineApp.`,
          icon: a.imagenUrl || '/favicon.ico',
        });
      } catch (e) {
        console.warn('No se pudo enviar notificación nativa:', e);
      }
    }
  }
}
