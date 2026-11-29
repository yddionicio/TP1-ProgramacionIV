import { Injectable, inject } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { Review } from '../models/review.model';

@Injectable({ providedIn: 'root' })
export class ReviewsService {
  private supabase = inject(SupabaseService);

  async listarPorPelicula(peliculaId: string): Promise<Review[]> {
    // Intentar primero con 'resenas', si falla probar 'reviews'
    try {
      const { data, error } = await this.supabase.client
        .from('resenas')
        .select('*, usuarios(nombre, apellido)')
        .eq('pelicula_id', peliculaId)
        .order('creado_en', { ascending: false });
      if (!error && data) return data as any[];
    } catch (_) {}

    const { data, error } = await this.supabase.client
      .from('reviews')
      .select('*, usuarios(nombre, apellido)')
      .eq('pelicula_id', peliculaId)
      .order('creado_en', { ascending: false });
    if (error) return [];
    return data as any[];
  }

  async obtenerResenaDeUsuario(peliculaId: string, usuarioId: string): Promise<Review | null> {
    try {
      const { data, error } = await this.supabase.client
        .from('resenas')
        .select('*')
        .eq('pelicula_id', peliculaId)
        .eq('usuario_id', usuarioId)
        .maybeSingle();
      if (!error && data) return data as Review;
    } catch (_) {}

    try {
      const { data, error } = await this.supabase.client
        .from('reviews')
        .select('*')
        .eq('pelicula_id', peliculaId)
        .eq('usuario_id', usuarioId)
        .maybeSingle();
      if (!error && data) return data as Review;
    } catch (_) {}

    return null;
  }

  async agregar(review: { pelicula_id: string; puntuacion: number; comentario: string }) {
    const usuario = (await this.supabase.client.auth.getUser()).data.user;
    if (!usuario) throw new Error('Debés iniciar sesión para dejar una reseña.');

    const payload = {
      pelicula_id: review.pelicula_id,
      usuario_id: usuario.id,
      puntuacion: review.puntuacion,
      comentario: review.comentario,
    };

    // Intentar 'resenas'
    try {
      const { data, error } = await this.supabase.client
        .from('resenas')
        .upsert(payload, { onConflict: 'usuario_id,pelicula_id' })
        .select()
        .single();
      if (!error && data) return data;
    } catch (_) {}

    // Fallback a 'reviews'
    const { data, error } = await this.supabase.client
      .from('reviews')
      .upsert(payload, { onConflict: 'usuario_id,pelicula_id' })
      .select()
      .single();
    if (error) {
      // Si upsert con onConflict falla por restricción de clave, intentar insert directo
      const { data: insData, error: insErr } = await this.supabase.client
        .from('reviews')
        .insert(payload)
        .select()
        .single();
      if (insErr) throw insErr;
      return insData;
    }
    return data;
  }
}
