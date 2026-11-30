import { Injectable, inject } from '@angular/core';
import { RealtimeChannel } from '@supabase/supabase-js';
import { SupabaseService } from './supabase.service';
import { MiEspera } from '../utils/lista-espera';

/**
 * Lista de espera para funciones agotadas (tabla lista_espera y RPC de la base).
 * La base reserva las butacas liberadas para la primera persona, le avisa y vence la oferta sola.
 */
@Injectable({ providedIn: 'root' })
export class ListaEsperaService {
  private supabase = inject(SupabaseService);

  /** Butacas libres (sin vender ni reservar) por función. Se puede llamar sin sesión. */
  async cupo(ids: string[]): Promise<Map<string, number>> {
    if (ids.length === 0) return new Map();
    const { data, error } = await this.supabase.client.rpc('cupo_funciones', { p_ids: ids });
    if (error) throw error;
    return new Map(((data ?? []) as { funcion_id: string; libres: number }[]).map((f) => [f.funcion_id, Number(f.libres)]));
  }

  async unirse(funcionId: string, cantidad: number): Promise<{ id: string; posicion: number }> {
    const { data, error } = await this.supabase.client.rpc('unirse_lista_espera', { p_funcion_id: funcionId, p_cantidad: cantidad });
    if (error) throw error;
    const d = (Array.isArray(data) ? data[0] : data) as any;
    return { id: d?.id, posicion: Number(d?.posicion) };
  }

  /** Salir de la lista; también rechaza una oferta (las butacas pasan a la siguiente persona). */
  async salir(funcionId: string): Promise<void> {
    const { error } = await this.supabase.client.rpc('salir_lista_espera', { p_funcion_id: funcionId });
    if (error) throw error;
  }

  /** Las propias (activas primero y las de los últimos 7 días). Procesa los vencimientos propios. */
  async misListas(): Promise<MiEspera[]> {
    const { data, error } = await this.supabase.client.rpc('mis_listas_espera');
    if (error) throw error;
    return ((data ?? []) as MiEspera[]).map((e) => ({ ...e, cantidad: Number(e.cantidad), posicion: e.posicion == null ? null : Number(e.posicion) }));
  }

  /** Respaldo de la tarea periódica: reparte butacas liberadas y vence ofertas de esa función. */
  async procesar(funcionId: string): Promise<void> {
    const { error } = await this.supabase.client.rpc('procesar_lista_espera', { p_funcion_id: funcionId });
    if (error) console.warn('procesar_lista_espera:', error.message);
  }

  /** Cambios en las entradas propias (INSERT y UPDATE) por Realtime. Devuelve una función para cortar. */
  suscribirPropias(usuarioId: string, alCambiar: () => void): () => void {
    const canal: RealtimeChannel = this.supabase.client
      .channel(`lista-espera-${usuarioId}-${Date.now()}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'lista_espera', filter: `usuario_id=eq.${usuarioId}` }, () => alCambiar())
      .subscribe();
    return () => {
      try {
        this.supabase.client.removeChannel(canal);
      } catch {}
    };
  }

  /** Panel: personas activas (esperando o notificada) por función. */
  async contarActivasPorFuncion(ids: string[]): Promise<Map<string, number>> {
    if (ids.length === 0) return new Map();
    const { data, error } = await this.supabase.client
      .from('lista_espera')
      .select('funcion_id')
      .in('funcion_id', ids)
      .in('estado', ['esperando', 'notificada']);
    if (error) throw error;
    const m = new Map<string, number>();
    for (const f of (data ?? []) as { funcion_id: string }[]) m.set(f.funcion_id, (m.get(f.funcion_id) ?? 0) + 1);
    return m;
  }
}
