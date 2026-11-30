import { Injectable, inject } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { Propuesta } from '../utils/propuestas';

/** Propuesta con el nombre de quien la envió (solo para el panel). */
export interface PropuestaAdmin extends Propuesta {
  autor: { nombre: string | null; apellido: string | null } | null;
}

/** Datos que viajan en el state de la navegación de Propuestas a Crear película. */
export interface PropuestaParaPelicula {
  id: string;
  titulo: string;
  descripcion: string;
}

/**
 * Propuestas de películas (tabla `propuestas_peliculas`).
 * Cliente: lee las suyas e inserta solo titulo, descripcion y motivo (usuario_id y estado los pone la base).
 * Admin: lee todas y resuelve con las RPC resolver_propuesta y vincular_propuesta_pelicula.
 */
@Injectable({ providedIn: 'root' })
export class PropuestasService {
  private supabase = inject(SupabaseService);

  async misPropuestas(usuarioId: string): Promise<Propuesta[]> {
    const { data, error } = await this.supabase.client
      .from('propuestas_peliculas')
      .select('*')
      .eq('usuario_id', usuarioId)
      .order('creada_en', { ascending: false });
    if (error) throw error;
    return (data ?? []) as Propuesta[];
  }

  /** Inserta solo las columnas permitidas; el índice único rechaza una segunda pendiente (23505). */
  async enviar(datos: { titulo: string; descripcion: string; motivo: string }): Promise<void> {
    const { error } = await this.supabase.client.from('propuestas_peliculas').insert({
      titulo: datos.titulo.trim(),
      descripcion: datos.descripcion.trim(),
      motivo: datos.motivo.trim(),
    });
    if (error) throw error;
  }

  /** Todas, con el nombre del autor (hay dos FK a usuarios: usuario_id y resuelta_por). */
  async listarTodas(): Promise<PropuestaAdmin[]> {
    const { data, error } = await this.supabase.client
      .from('propuestas_peliculas')
      .select('*, autor:usuarios!propuestas_peliculas_usuario_id_fkey(nombre, apellido)')
      .order('creada_en', { ascending: false });
    if (error) throw error;
    return (data ?? []) as PropuestaAdmin[];
  }

  async resolver(id: string, estado: 'aceptada' | 'rechazada', motivo: string | null = null): Promise<void> {
    const { error } = await this.supabase.client.rpc('resolver_propuesta', {
      p_id: id,
      p_estado: estado,
      p_motivo: motivo && motivo.trim() ? motivo.trim() : null,
    });
    if (error) throw error;
  }

  async vincularPelicula(propuestaId: string, peliculaId: string): Promise<void> {
    const { error } = await this.supabase.client.rpc('vincular_propuesta_pelicula', {
      p_propuesta_id: propuestaId,
      p_pelicula_id: peliculaId,
    });
    if (error) throw error;
  }
}
