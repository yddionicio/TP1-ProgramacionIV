// src/app/core/services/funciones.service.ts
import { Injectable } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { inicioDelDiaUtc } from '../utils/red';
import { precioVigenteFuncion } from '../utils/precios';

@Injectable({ providedIn: 'root' })
export class FuncionesService {
  constructor(private supabase: SupabaseService) {}

  /**
   * Funciones futuras y no canceladas de una película. La consulta pide desde el inicio del día (UTC) para que la URL
   * no cambie en todo el día y el service worker la encuentre guardada sin conexión; las que ya
   * empezaron se descartan acá.
   */
  async listarPorPelicula(peliculaId: string) {
    const { data, error } = await this.supabase.client
      .from('funciones')
      .select('*, peliculas(*), salas(*)')
      .eq('pelicula_id', peliculaId)
      .eq('cancelada', false)
      .gte('fecha_hora', inicioDelDiaUtc())
      .order('fecha_hora');
    if (error) throw error;
    const ahora = Date.now();
    return (data ?? []).filter((f: any) => new Date(f.fecha_hora).getTime() >= ahora);
  }

  /** Una función por id, aunque esté cancelada (el mapa y el checkout muestran "Función cancelada"). */
  async obtenerPorId(id: string) {
    const { data, error } = await this.supabase.client
      .from('funciones')
      .select('*, peliculas(*), salas(*)')
      .eq('id', id)
      .single();
    if (error) throw error;
    return data as any;
  }

  precioVigente(funcion: { precio_base: number; precio_preventa: number | null; fin_preventa: string | null }) {
    return precioVigenteFuncion(funcion);
  }
}