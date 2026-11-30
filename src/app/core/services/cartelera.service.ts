import { Injectable, inject } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { Movie } from '../models/movie.model';

export interface PuntuacionPelicula {
  pelicula_id: string;
  promedio: number;
  cantidad: number;
}

export interface HorarioFuncion {
  id: string;
  hora: string;
  precio_base: number;
  precio_preventa: number | null;
}

@Injectable({ providedIn: 'root' })
export class CarteleraService {
  private supabase = inject(SupabaseService);

  /**
   * Consulta las 3 películas más vendidas según la vista `peliculas_mas_vendidas`.
   * Si la vista viene vacía, hace fallback a las 3 películas estrenadas más recientes.
   * Devuelve las películas y un flag booleano indicando si provienen de ventas reales.
   */
  async obtenerMasVendidas(): Promise<{ peliculas: Movie[]; esRankingVentas: boolean }> {
    try {
      const { data: ranking, error } = await this.supabase.client
        .from('peliculas_mas_vendidas')
        .select('pelicula_id, entradas_vendidas')
        .order('entradas_vendidas', { ascending: false })
        .limit(3);

      if (error) {
        console.error('No se pudo leer la vista peliculas_mas_vendidas (se usa el respaldo por estreno):', error);
      }
      if (!error && ranking && ranking.length > 0) {
        const ids = ranking.map(r => r.pelicula_id);
        const { data: pelis } = await this.supabase.client
          .from('peliculas')
          .select('*, pelicula_generos(generos(nombre))')
          .in('id', ids);

        if (pelis && pelis.length > 0) {
          // Mantener el orden del ranking
          const ordenadas = ids.map(id => pelis.find(p => p.id === id)).filter(Boolean) as Movie[];
          return { peliculas: ordenadas, esRankingVentas: true };
        }
      }
    } catch (e) {
      console.warn('Fallback a películas recientes para carrusel hero:', e);
    }

    // Fallback: 3 películas estrenadas más recientes
    const hoy = new Date().toISOString().slice(0, 10);
    const { data: recientes } = await this.supabase.client
      .from('peliculas')
      .select('*, pelicula_generos(generos(nombre))')
      .lte('fecha_estreno', hoy)
      .order('fecha_estreno', { ascending: false })
      .limit(3);

    return { peliculas: ((recientes as Movie[]) ?? []), esRankingVentas: false };
  }

  /**
   * Consulta las puntuaciones y cantidad de reseñas de la vista `peliculas_puntuacion`.
   */
  async obtenerPuntuaciones(): Promise<Map<string, PuntuacionPelicula>> {
    const mapa = new Map<string, PuntuacionPelicula>();
    try {
      const { data, error } = await this.supabase.client
        .from('peliculas_puntuacion')
        .select('pelicula_id, promedio, cantidad');

      if (!error && data) {
        for (const item of data) {
          mapa.set(item.pelicula_id, item);
        }
      }
    } catch (e) {
      console.warn('Error obteniendo puntuaciones:', e);
    }
    return mapa;
  }

  /**
   * Consulta las funciones de TODAS las películas para un día específico (YYYY-MM-DD).
   * Se ejecuta en UNA SOLA llamada para evitar consultas por tarjeta.
   */
  async obtenerHorariosPorDia(fechaYMD: string): Promise<Map<string, HorarioFuncion[]>> {
    const mapa = new Map<string, HorarioFuncion[]>();
    const inicio = `${fechaYMD}T00:00:00`;
    const fin = `${fechaYMD}T23:59:59`;

    try {
      const { data, error } = await this.supabase.client
        .from('funciones')
        .select('id, pelicula_id, fecha_hora, precio_base, precio_preventa')
        .eq('cancelada', false)
        .gte('fecha_hora', inicio)
        .lte('fecha_hora', fin)
        .order('fecha_hora', { ascending: true });

      if (!error && data) {
        for (const f of data) {
          const hora = new Date(f.fecha_hora).toLocaleTimeString('es-AR', {
            hour: '2-digit',
            minute: '2-digit',
            hour12: false,
          });

          const lista = mapa.get(f.pelicula_id) ?? [];
          lista.push({
            id: f.id,
            hora,
            precio_base: f.precio_base,
            precio_preventa: f.precio_preventa,
          });
          mapa.set(f.pelicula_id, lista);
        }
      }
    } catch (e) {
      console.error('Error al consultar funciones del día:', e);
    }

    return mapa;
  }

  /**
   * Consulta la lista completa de géneros disponibles en la base de datos.
   */
  async listarGeneros(): Promise<string[]> {
    try {
      const { data, error } = await this.supabase.client
        .from('generos')
        .select('nombre')
        .order('nombre', { ascending: true });

      if (!error && data) {
        return data.map(g => g.nombre);
      }
    } catch (e) {
      console.warn('Error al listar géneros:', e);
    }
    return ['Acción', 'Ciencia ficción', 'Comedia', 'Drama', 'Terror', 'Animación', 'Romance', 'Suspenso'];
  }

  /**
   * Registra una alerta de estreno para un usuario autenticado.
   */
  async suscribirAlertaEstreno(peliculaId: string, usuarioId: string): Promise<boolean> {
    const { error } = await this.supabase.client
      .from('alertas_estreno')
      .insert({ pelicula_id: peliculaId, usuario_id: usuarioId });
    if (error) throw error;
    return true;
  }

  /**
   * Quita la alerta de estreno del usuario (RF-07). Si la base no borró ninguna fila (por ejemplo, sin
   * permiso de borrado), lanza un error en lugar de dar la alerta por quitada.
   */
  async quitarAlertaEstreno(peliculaId: string, usuarioId: string): Promise<void> {
    const { data, error } = await this.supabase.client
      .from('alertas_estreno')
      .delete()
      .eq('pelicula_id', peliculaId)
      .eq('usuario_id', usuarioId)
      .select('pelicula_id');
    if (error) throw error;
    if (!data || data.length === 0) throw new Error('No se pudo quitar la alerta: la base no la borró.');
  }

  /**
   * Consulta los IDs de películas a los que el usuario ya se suscribió para alertas.
   */
  async obtenerAlertasUsuario(usuarioId: string): Promise<Set<string>> {
    const ids = new Set<string>();
    try {
      const { data, error } = await this.supabase.client
        .from('alertas_estreno')
        .select('pelicula_id')
        .eq('usuario_id', usuarioId);

      if (!error && data) {
        data.forEach(d => ids.add(d.pelicula_id));
      }
    } catch (e) {
      console.warn('Error consultando alertas de usuario:', e);
    }
    return ids;
  }
}
