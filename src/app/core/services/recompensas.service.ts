import { Injectable, inject } from '@angular/core';
import { SupabaseService } from './supabase.service';

export interface Recompensa {
  id: string;
  nombre: string;
  tipo: 'entrada' | 'producto';
  producto_id?: string | null;
  puntos_costo: number;
  activo: boolean;
  productos?: {
    nombre: string;
    precio: number;
    imagen_url?: string;
  };
}

export interface MovimientoPuntos {
  id: string;
  usuario_id: string;
  tipo: 'acumulacion' | 'canje' | 'reversion' | 'devolucion';
  puntos: number;
  compra_id?: string | null;
  recompensa_id?: string | null;
  creado_en: string;
  recompensas?: {
    nombre: string;
  };
}

/** Resultado de consultar un objeto de la base que puede no existir todavía. */
export interface ResultadoConsulta<T> {
  /** false si la tabla/columna/relación no existe en la base (pendiente de base). */
  existe: boolean;
  datos: T;
  /** Mensaje exacto devuelto por PostgREST, para reportarlo. */
  detalle?: string;
}

/**
 * Códigos de PostgREST/Postgres que indican que el objeto consultado no existe:
 * 42P01 tabla inexistente, 42703 columna inexistente, PGRST205 tabla fuera del schema cache,
 * PGRST200 relación (FK) inexistente para el embed.
 */
export function esObjetoInexistente(error: { code?: string } | null | undefined): boolean {
  return !!error && ['42P01', '42703', 'PGRST205', 'PGRST200', 'PGRST204'].includes(error.code ?? '');
}

@Injectable({ providedIn: 'root' })
export class RecompensasService {
  private supabase = inject(SupabaseService);

  async listarRecompensasActivas(): Promise<Recompensa[]> {
    const { data, error } = await this.supabase.client
      .from('recompensas')
      .select('*, productos(nombre, precio, imagen_url)')
      .eq('activo', true)
      .order('puntos_costo', { ascending: true });

    if (error) {
      console.warn('Error al listar recompensas:', error);
      return [];
    }
    return (data || []) as Recompensa[];
  }

  async listarTodasRecompensas(): Promise<Recompensa[]> {
    const { data, error } = await this.supabase.client
      .from('recompensas')
      .select('*, productos(nombre, precio, imagen_url)')
      .order('puntos_costo', { ascending: true });

    if (error) throw error;
    return (data || []) as Recompensa[];
  }

  async guardarRecompensa(recompensa: Partial<Recompensa>): Promise<void> {
    const payload = {
      nombre: recompensa.nombre?.trim(),
      tipo: recompensa.tipo,
      producto_id: recompensa.tipo === 'producto' ? (recompensa.producto_id || null) : null,
      puntos_costo: Number(recompensa.puntos_costo) || 100,
      activo: recompensa.activo ?? true,
    };

    if (recompensa.id) {
      const { error } = await this.supabase.client
        .from('recompensas')
        .update(payload)
        .eq('id', recompensa.id);
      if (error) throw error;
    } else {
      const { error } = await this.supabase.client
        .from('recompensas')
        .insert(payload);
      if (error) throw error;
    }
  }

  async eliminarRecompensa(id: string): Promise<void> {
    const { error } = await this.supabase.client
      .from('recompensas')
      .delete()
      .eq('id', id);
    if (error) throw error;
  }

  /** Catálogo de recompensas activas para el perfil, distinguiendo "vacío" de "no existe". */
  async consultarCatalogo(): Promise<ResultadoConsulta<Recompensa[]>> {
    const { data, error } = await this.supabase.client
      .from('recompensas')
      .select('*, productos(nombre, precio, imagen_url)')
      .eq('activo', true)
      .order('puntos_costo', { ascending: true });

    if (error) {
      console.error('Error al consultar recompensas:', error);
      if (esObjetoInexistente(error)) return { existe: false, datos: [], detalle: error.message };
      throw new Error(error.message);
    }
    return { existe: true, datos: (data || []) as Recompensa[] };
  }

  /** Historial de movimientos de puntos del usuario (RLS limita a los propios). */
  async consultarMovimientos(usuarioId: string): Promise<ResultadoConsulta<MovimientoPuntos[]>> {
    const { data, error } = await this.supabase.client
      .from('movimientos_puntos')
      .select('*')
      .eq('usuario_id', usuarioId)
      .order('creado_en', { ascending: false });

    if (error) {
      console.error('Error al consultar movimientos_puntos:', error);
      if (esObjetoInexistente(error)) return { existe: false, datos: [], detalle: error.message };
      throw new Error(error.message);
    }
    return { existe: true, datos: (data || []) as MovimientoPuntos[] };
  }

  async obtenerMovimientosUsuario(usuarioId: string): Promise<MovimientoPuntos[]> {
    const { data, error } = await this.supabase.client
      .from('movimientos_puntos')
      .select('*, recompensas(nombre)')
      .eq('usuario_id', usuarioId)
      .order('creado_en', { ascending: false });

    if (error) {
      console.warn('Error al obtener movimientos de puntos:', error);
      return [];
    }
    return (data || []) as MovimientoPuntos[];
  }
}
