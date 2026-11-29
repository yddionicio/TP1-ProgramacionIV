import { Injectable, inject, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { SupabaseService } from './supabase.service';
import { Butaca } from '../models/butaca.model';

@Injectable({ providedIn: 'root' })
export class ButacasService {
  private supabase = inject(SupabaseService);
  private platformId = inject(PLATFORM_ID);
  private _sesionId: string | null = null;
  private canalActual: any = null;

  /**
   * Identifica a esta pestaña/navegador. Se almacena en sessionStorage para no perder
   * la sesión al recargar la página. Se envía como p_sesion_id a confirmar_compra.
   */
  get sesionId(): string {
    if (this._sesionId) return this._sesionId;

    if (isPlatformBrowser(this.platformId)) {
      try {
        const guardado = sessionStorage.getItem('cineapp_sesion_id');
        if (guardado) {
          this._sesionId = guardado;
          return guardado;
        }
        const nuevo = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).substring(2);
        sessionStorage.setItem('cineapp_sesion_id', nuevo);
        this._sesionId = nuevo;
        return nuevo;
      } catch (e) {
        console.warn('No se pudo acceder a sessionStorage para sesion_id:', e);
      }
    }

    this._sesionId = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).substring(2);
    return this._sesionId;
  }

  async listarPorSala(salaId: string): Promise<Butaca[]> {
    const { data, error } = await this.supabase.client
      .from('butacas')
      .select('*')
      .eq('sala_id', salaId)
      .order('fila')
      .order('numero');
    if (error) throw error;
    return data as Butaca[];
  }

  /**
   * Butacas vendidas (compras confirmadas) de una función, vía la función de base
   * public.butacas_ocupadas(p_funcion_id). No lee `compras` (tiene datos de otras personas)
   * y funciona con y sin sesión.
   */
  async listarButacasOcupadas(funcionId: string): Promise<string[]> {
    const { data, error } = await this.supabase.client.rpc('butacas_ocupadas', { p_funcion_id: funcionId });
    if (error) throw error;
    return ((data ?? []) as { butaca_id: string }[]).map((e) => e.butaca_id);
  }

  /**
   * Suscribe en tiempo real a INSERT, UPDATE y DELETE en la tabla `entradas`. Como `entradas` no tiene
   * funcion_id no se puede filtrar: cualquier evento solo dispara una nueva llamada a
   * butacas_ocupadas (debounce de 300 ms).
   * Aviso discreto 'reconectando' si el canal cae.
   */
  suscribirEntradas(
    funcionId: string,
    handlers: {
      onNuevaEntrada: () => void;
      onEstadoCanal?: (estado: 'conectado' | 'reconectando') => void;
    }
  ) {
    if (!isPlatformBrowser(this.platformId)) return null;

    this.desuscribirCanal();

    let debounceTimer: any = null;

    const canal = this.supabase.client.channel(`entradas-${funcionId}-${Date.now()}`);

    const disparar = () => {
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => handlers.onNuevaEntrada(), 300);
    };
    canal.on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'entradas' }, disparar);
    canal.on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'entradas' }, disparar);
    // cancelar_compra hace un UPDATE (sin cambios) sobre las entradas de la compra cancelada:
    // así el mapa de otras sesiones libera esas butacas al instante, sin esperar el refresco periódico.
    canal.on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'entradas' }, disparar);

    canal.subscribe((status: string) => {
      if (status === 'SUBSCRIBED') {
        handlers.onEstadoCanal?.('conectado');
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
        handlers.onEstadoCanal?.('reconectando');
      }
    });

    this.canalActual = canal;
    return canal;
  }

  desuscribirCanal() {
    if (this.canalActual) {
      try {
        this.supabase.client.removeChannel(this.canalActual);
      } catch (e) {
        console.warn('Error al desuscribir canal Realtime:', e);
      }
      this.canalActual = null;
    }
  }
}
