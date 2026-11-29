import { Injectable, inject } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { Review, ResenaPublica } from '../models/review.model';

/** Mensaje cuando la política de `resenas` rechaza la escritura (42501). */
export const MENSAJE_SIN_PERMISO_RESENA = 'Solo pueden reseñar quienes ya vieron la película.';

@Injectable({ providedIn: 'root' })
export class ReviewsService {
  private supabase = inject(SupabaseService);

  /**
   * Reseñas de una película con el autor ("Maria G."), desde la vista `resenas_publicas`
   * (lectura pública: con y sin sesión). `usuarios` solo deja leer el propio perfil.
   */
  async listarPorPelicula(peliculaId: string): Promise<ResenaPublica[]> {
    const { data, error } = await this.supabase.client
      .from('resenas_publicas')
      .select('*')
      .eq('pelicula_id', peliculaId)
      .order('creado_en', { ascending: false });
    if (error) throw error;
    return (data ?? []) as ResenaPublica[];
  }

  /** Reseña propia de una película, o null si todavía no la escribió. */
  async obtenerResenaDeUsuario(peliculaId: string, usuarioId: string): Promise<Review | null> {
    const { data, error } = await this.supabase.client
      .from('resenas')
      .select('*')
      .eq('pelicula_id', peliculaId)
      .eq('usuario_id', usuarioId)
      .maybeSingle();
    if (error) throw error;
    return (data as Review) ?? null;
  }

  /**
   * Publica o edita (upsert por pelicula_id + usuario_id) la reseña del usuario autenticado.
   * La base decide quién puede (compra confirmada de una función ya comenzada): si la política
   * la rechaza (42501) se lanza un error con un mensaje claro; cualquier otro error, con su mensaje real.
   */
  async agregar(review: { pelicula_id: string; puntuacion: number; comentario: string }): Promise<Review> {
    const usuario = (await this.supabase.client.auth.getUser()).data.user;
    if (!usuario) throw new Error('Iniciá sesión para dejar una reseña.');

    const { data, error } = await this.supabase.client
      .from('resenas')
      .upsert(
        {
          pelicula_id: review.pelicula_id,
          usuario_id: usuario.id,
          puntuacion: review.puntuacion,
          comentario: review.comentario,
        },
        { onConflict: 'pelicula_id,usuario_id' }
      )
      .select()
      .single();

    if (error) {
      const err = new Error(error.code === '42501' ? MENSAJE_SIN_PERMISO_RESENA : error.message);
      (err as any).code = error.code;
      throw err;
    }
    return data as Review;
  }
}
