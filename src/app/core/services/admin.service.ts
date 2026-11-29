import { Injectable, inject } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { PerfilUsuario } from '../models/perfil-usuario.model';
import { esObjetoInexistente } from './recompensas.service';

/** Vista de la base con los productos y combos vendidos (SQL propuesto en el reporte 5D). */
export const VISTA_CANDY_VENDIDO = 'reporte_candy_vendido';

export interface MetricasDashboard {
  facturacionHoy: number;
  entradasHoy: number;
  peliculaMasVistaMes: { nombre: string; entradas: number } | null;
  productoMasVendido: { nombre: string; unidades: number } | null;
  /** false si la vista reporte_candy_vendido todavía no existe en la base. */
  candyDisponible: boolean;
}

export interface Genero {
  id: number;
  nombre: string;
}

export interface PeliculaAdmin {
  id?: string;
  nombre: string;
  sinopsis: string;
  duracion_min: number;
  imagen_url: string;
  restriccion_edad: number | null;
  fecha_estreno: string;
  formatos: string[];
  idiomas: string[];
  dias_preventa?: number | null;
  precio_preventa?: number | null;
  pelicula_generos?: { genero_id: number; generos: Genero }[];
}

export interface SalaAdmin {
  id: string;
  nombre: string;
  filas: number;
}

export interface ButacaAdmin {
  id: string;
  sala_id: string;
  fila: string;
  numero: number;
  tipo: 'normal' | 'accesible' | 'vip';
}

export interface FuncionAdmin {
  id: string;
  pelicula_id: string;
  sala_id: string;
  fecha_hora: string;
  precio_base: number;
  precio_preventa: number | null;
  fin_preventa: string | null;
  peliculas?: { nombre: string; duracion_min: number };
  salas?: { nombre: string };
}

export interface ProgramarFuncionesParams {
  p_pelicula_id: string;
  p_dias_semana: number[]; // 0=domingo..6=sábado
  p_hora: string; // 'HH:MM:SS'
  p_desde: string; // 'YYYY-MM-DD'
  p_hasta: string; // 'YYYY-MM-DD'
  p_precio_base: number;
}

export interface ResultadoProgramacion {
  creadas: number;
  no_creadas: { fecha: string; motivo: string }[];
}

// ==========================================
// FASE 3 INTERFACES
// ==========================================
export interface CategoriaProducto {
  id: number;
  nombre: string;
}

export interface ProductoCandy {
  id?: string;
  nombre: string;
  precio: number;
  categoria_id?: number | null;
  descripcion?: string | null;
  imagen_url?: string | null;
  categorias_producto?: { nombre: string };
}

export interface ComboCandy {
  id?: string;
  nombre: string;
  precio: number;
  descripcion?: string | null;
  imagen_url?: string | null;
}

export interface ConfiguracionItem {
  clave: string;
  valor: string;
  descripcion?: string | null;
}

export interface CuponItem {
  id?: string;
  codigo: string;
  tipo: 'primera_compra' | 'mayores_50' | 'general';
  porcentaje: number;
  activo: boolean;
}

// ==========================================
// FASE 4 INTERFACES (REPORTES Y LOG)
// ==========================================
export interface FacturacionDiariaItem {
  dia: string;
  compras: number;
  facturacion: number;
  entradas_vendidas: number;
}

export interface PeliculaVistaItem {
  pelicula_id: string;
  nombre: string;
  /** Lunes de la semana de la función (YYYY-MM-DD). */
  semana: string;
  /** Primer día del mes de la función (YYYY-MM-01). */
  mes: string;
  entradas: number;
}

/** Fila de reporte_candy_vendido: productos y combos de compras confirmadas. */
export interface CandyVendidoItem {
  tipo: 'producto' | 'combo';
  item_id: string;
  nombre: string;
  unidades: number;
  facturacion: number;
}

export interface ResultadoReporte<T> {
  existe: boolean;
  datos: T[];
  detalle?: string;
}

export interface LogActividadItem {
  id: string;
  usuario_id: string;
  accion: string;
  entidad: string;
  entidad_id?: string | null;
  detalle: any;
  creado_en: string;
  usuarios?: {
    nombre: string;
    apellido: string;
    email: string;
  };
}

@Injectable({ providedIn: 'root' })
export class AdminService {
  private supabase = inject(SupabaseService);

  // ==========================================
  // DASHBOARD
  // ==========================================
  /**
   * Fecha de hoy (YYYY-MM-DD) en America/Argentina/Buenos_Aires, a partir de la hora del servidor
   * (hora_servidor). Antes se usaba toISOString(), que da la fecha UTC: entre las 21 y las 24 h de
   * Buenos Aires mostraba el día siguiente.
   */
  private async hoyBuenosAires(): Promise<string> {
    let ahora = new Date();
    const { data, error } = await this.supabase.client.rpc('hora_servidor');
    if (!error && data) ahora = new Date(data as string);
    return ahora.toLocaleDateString('sv-SE', { timeZone: 'America/Argentina/Buenos_Aires' });
  }

  async obtenerMetricasDashboard(): Promise<MetricasDashboard> {
    const hoy = await this.hoyBuenosAires();
    const mesActual = hoy.slice(0, 7) + '-01'; // la vista reporte_peliculas_vistas guarda el mes como YYYY-MM-01
    const metricas: MetricasDashboard = {
      facturacionHoy: 0,
      entradasHoy: 0,
      peliculaMasVistaMes: null,
      productoMasVendido: null,
      candyDisponible: true,
    };

    try {
      const { data: facturacion } = await this.supabase.client
        .from('reporte_facturacion_diaria')
        .select('facturacion, entradas_vendidas')
        .eq('dia', hoy)
        .maybeSingle();

      if (facturacion) {
        metricas.facturacionHoy = Number(facturacion.facturacion) || 0;
        metricas.entradasHoy = Number(facturacion.entradas_vendidas) || 0;
      }

      // La vista tiene una fila por película y semana: se suman todas las semanas del mes en curso
      const { data: filasMes } = await this.supabase.client
        .from('reporte_peliculas_vistas')
        .select('pelicula_id, nombre, entradas')
        .eq('mes', mesActual);

      const porPelicula = new Map<string, { nombre: string; entradas: number }>();
      for (const f of filasMes ?? []) {
        const actual = porPelicula.get(f.pelicula_id) ?? { nombre: f.nombre, entradas: 0 };
        actual.entradas += Number(f.entradas) || 0;
        porPelicula.set(f.pelicula_id, actual);
      }
      const top = [...porPelicula.values()].sort((a, b) => b.entradas - a.entradas)[0];
      if (top) metricas.peliculaMasVistaMes = top;

      // Top candy: productos y combos (vista reporte_candy_vendido; si no existe se avisa en el dashboard)
      const candy = await this.obtenerReporteCandy();
      metricas.candyDisponible = candy.existe;
      const topCandy = candy.datos[0];
      if (topCandy) metricas.productoMasVendido = { nombre: topCandy.nombre, unidades: Number(topCandy.unidades) || 0 };
    } catch (e) {
      console.error('Error al obtener métricas del dashboard:', e);
    }

    return metricas;
  }

  // ==========================================
  // PELÍCULAS (CRUD & STORAGE)
  // ==========================================
  async listarPeliculas(): Promise<PeliculaAdmin[]> {
    const { data, error } = await this.supabase.client
      .from('peliculas')
      .select('*, pelicula_generos(genero_id, generos(id, nombre))')
      .order('nombre');

    if (error) throw error;
    return (data || []) as unknown as PeliculaAdmin[];
  }

  async listarGeneros(): Promise<Genero[]> {
    const { data, error } = await this.supabase.client
      .from('generos')
      .select('*')
      .order('nombre');

    if (error) throw error;
    return (data || []) as Genero[];
  }

  async subirPoster(archivo: File): Promise<string> {
    const extension = archivo.name.split('.').pop() || 'jpg';
    const nombreArchivo = `${Date.now()}-${Math.random().toString(36).substring(2, 9)}.${extension}`;
    const ruta = `posters/${nombreArchivo}`;

    const { error: uploadError } = await this.supabase.client.storage
      .from('posters')
      .upload(ruta, archivo, {
        cacheControl: '3600',
        upsert: false,
      });

    if (uploadError) throw uploadError;

    const { data } = this.supabase.client.storage.from('posters').getPublicUrl(ruta);
    return data.publicUrl;
  }

  async guardarPelicula(
    pelicula: Partial<PeliculaAdmin>,
    generoIds: number[],
    archivoPoster?: File | null
  ): Promise<PeliculaAdmin> {
    let imagen_url = pelicula.imagen_url || '';

    if (archivoPoster) {
      try {
        imagen_url = await this.subirPoster(archivoPoster);
      } catch (err) {
        console.warn('No se pudo subir imagen a Storage:', err);
      }
    }

    const payload = {
      nombre: pelicula.nombre,
      sinopsis: pelicula.sinopsis,
      duracion_min: pelicula.duracion_min,
      imagen_url: imagen_url || 'https://placehold.co/400x600/14141C/00E5FF?text=CineApp',
      restriccion_edad: pelicula.restriccion_edad ?? null,
      fecha_estreno: pelicula.fecha_estreno,
      formatos: pelicula.formatos ?? ['2D'],
      idiomas: pelicula.idiomas ?? ['castellano'],
      dias_preventa: pelicula.dias_preventa ?? null,
      precio_preventa: pelicula.precio_preventa ?? null,
    };

    let peliGuardada: any;

    if (pelicula.id) {
      const { data, error } = await this.supabase.client
        .from('peliculas')
        .update(payload)
        .eq('id', pelicula.id)
        .select()
        .single();

      if (error) throw error;
      peliGuardada = data;

      await this.supabase.client.from('pelicula_generos').delete().eq('pelicula_id', pelicula.id);
    } else {
      const { data, error } = await this.supabase.client
        .from('peliculas')
        .insert(payload)
        .select()
        .single();

      if (error) throw error;
      peliGuardada = data;
    }

    if (generoIds && generoIds.length > 0 && peliGuardada.id) {
      const inserts = generoIds.map((gId) => ({
        pelicula_id: peliGuardada.id,
        genero_id: gId,
      }));
      await this.supabase.client.from('pelicula_generos').insert(inserts);
    }

    return peliGuardada;
  }

  async eliminarPelicula(id: string): Promise<void> {
    await this.supabase.client.from('pelicula_generos').delete().eq('pelicula_id', id);
    const { error } = await this.supabase.client.from('peliculas').delete().eq('id', id);
    if (error) throw error;
  }

  // ==========================================
  // SALAS Y BUTACAS
  // ==========================================
  async listarSalas(): Promise<SalaAdmin[]> {
    const { data, error } = await this.supabase.client
      .from('salas')
      .select('*')
      .order('nombre');

    if (error) throw error;
    return (data || []) as SalaAdmin[];
  }

  async obtenerButacasPorSala(salaId: string): Promise<ButacaAdmin[]> {
    const { data, error } = await this.supabase.client
      .from('butacas')
      .select('*')
      .eq('sala_id', salaId)
      .order('fila')
      .order('numero');

    if (error) throw error;
    return (data || []) as ButacaAdmin[];
  }

  // ==========================================
  // FUNCIONES (RPC Y CRUD)
  // ==========================================
  async listarFunciones(filtros?: {
    peliculaId?: string;
    salaId?: string;
    desde?: string;
  }): Promise<FuncionAdmin[]> {
    let query = this.supabase.client
      .from('funciones')
      .select('*, peliculas(nombre, duracion_min), salas(nombre)')
      .order('fecha_hora', { ascending: true });

    if (filtros?.peliculaId) {
      query = query.eq('pelicula_id', filtros.peliculaId);
    }
    if (filtros?.salaId) {
      query = query.eq('sala_id', filtros.salaId);
    }
    if (filtros?.desde) {
      query = query.gte('fecha_hora', filtros.desde);
    } else {
      const hoy = new Date();
      hoy.setHours(0, 0, 0, 0);
      query = query.gte('fecha_hora', hoy.toISOString());
    }

    const { data, error } = await query.limit(100);
    if (error) throw error;
    return (data || []) as unknown as FuncionAdmin[];
  }

  async programarFuncionesRPC(params: ProgramarFuncionesParams): Promise<ResultadoProgramacion> {
    const { data, error } = await this.supabase.client.rpc('programar_funciones', {
      p_pelicula_id: params.p_pelicula_id,
      p_dias_semana: params.p_dias_semana,
      p_hora: params.p_hora,
      p_desde: params.p_desde,
      p_hasta: params.p_hasta,
      p_precio_base: params.p_precio_base,
    });

    if (error) throw error;

    if (data) {
      return {
        creadas: Number(data.creadas) || 0,
        no_creadas: Array.isArray(data.no_creadas) ? data.no_creadas : [],
      };
    }

    return { creadas: 0, no_creadas: [] };
  }

  async eliminarFuncion(id: string): Promise<void> {
    const { error } = await this.supabase.client.from('funciones').delete().eq('id', id);
    if (error) throw error;
  }

  // ==========================================
  // FASE 3: CANDY BAR
  // ==========================================
  async listarCategoriasCandy(): Promise<CategoriaProducto[]> {
    const { data, error } = await this.supabase.client
      .from('categorias_producto')
      .select('*')
      .order('nombre');

    if (error) throw error;
    return (data || []) as CategoriaProducto[];
  }

  async listarProductosCandy(): Promise<ProductoCandy[]> {
    const { data, error } = await this.supabase.client
      .from('productos')
      .select('*, categorias_producto(nombre)')
      .order('nombre');

    if (error) throw error;
    return (data || []) as unknown as ProductoCandy[];
  }

  async guardarProductoCandy(prod: Partial<ProductoCandy>): Promise<ProductoCandy> {
    const payload = {
      nombre: prod.nombre,
      precio: prod.precio,
      categoria_id: prod.categoria_id ?? null,
      descripcion: prod.descripcion ?? '',
      imagen_url: prod.imagen_url || '',
    };

    if (prod.id) {
      const { data, error } = await this.supabase.client
        .from('productos')
        .update(payload)
        .eq('id', prod.id)
        .select('*, categorias_producto(nombre)')
        .single();

      if (error) throw error;
      return data as unknown as ProductoCandy;
    } else {
      const { data, error } = await this.supabase.client
        .from('productos')
        .insert(payload)
        .select('*, categorias_producto(nombre)')
        .single();

      if (error) throw error;
      return data as unknown as ProductoCandy;
    }
  }

  async eliminarProductoCandy(id: string): Promise<void> {
    const { error } = await this.supabase.client.from('productos').delete().eq('id', id);
    if (error) throw error;
  }

  async listarCombosCandy(): Promise<ComboCandy[]> {
    const { data, error } = await this.supabase.client
      .from('combos')
      .select('*')
      .order('nombre');

    if (error) throw error;
    return (data || []) as ComboCandy[];
  }

  async guardarComboCandy(combo: Partial<ComboCandy>): Promise<ComboCandy> {
    const payload = {
      nombre: combo.nombre,
      precio: combo.precio,
      descripcion: combo.descripcion ?? '',
      imagen_url: combo.imagen_url || '',
    };

    if (combo.id) {
      const { data, error } = await this.supabase.client
        .from('combos')
        .update(payload)
        .eq('id', combo.id)
        .select()
        .single();

      if (error) throw error;
      return data as ComboCandy;
    } else {
      const { data, error } = await this.supabase.client
        .from('combos')
        .insert(payload)
        .select()
        .single();

      if (error) throw error;
      return data as ComboCandy;
    }
  }

  async eliminarComboCandy(id: string): Promise<void> {
    const { error } = await this.supabase.client.from('combos').delete().eq('id', id);
    if (error) throw error;
  }

  // ==========================================
  // FASE 3: CUPONES Y CONFIGURACIÓN
  // ==========================================
  async obtenerConfiguraciones(): Promise<ConfiguracionItem[]> {
    const { data, error } = await this.supabase.client
      .from('configuracion')
      .select('*')
      .order('clave');

    if (error) throw error;
    return (data || []) as ConfiguracionItem[];
  }

  async actualizarConfiguracion(clave: string, valor: string): Promise<void> {
    const { error } = await this.supabase.client
      .from('configuracion')
      .update({ valor })
      .eq('clave', clave);

    if (error) throw error;
  }

  async listarCupones(): Promise<CuponItem[]> {
    const { data, error } = await this.supabase.client
      .from('cupones')
      .select('*')
      .order('codigo');

    if (error) throw error;
    return (data || []) as CuponItem[];
  }

  async guardarCupon(cupon: Partial<CuponItem>): Promise<CuponItem> {
    const payload = {
      codigo: cupon.codigo?.toUpperCase().trim(),
      tipo: cupon.tipo || 'general',
      porcentaje: Number(cupon.porcentaje) || 10,
      activo: cupon.activo ?? true,
    };

    if (cupon.id) {
      const { data, error } = await this.supabase.client
        .from('cupones')
        .update(payload)
        .eq('id', cupon.id)
        .select()
        .single();

      if (error) throw error;
      return data as CuponItem;
    } else {
      const { data, error } = await this.supabase.client
        .from('cupones')
        .insert(payload)
        .select()
        .single();

      if (error) throw error;
      return data as CuponItem;
    }
  }

  async eliminarCupon(id: string): Promise<void> {
    const { error } = await this.supabase.client.from('cupones').delete().eq('id', id);
    if (error) throw error;
  }

  // ==========================================
  // FASE 3: USUARIOS Y ROLES (RPC asignar_rol)
  // ==========================================
  async listarUsuarios(): Promise<PerfilUsuario[]> {
    const { data, error } = await this.supabase.client
      .from('usuarios')
      .select('*')
      .order('apellido', { ascending: true });

    if (error) throw error;
    return (data || []) as PerfilUsuario[];
  }

  async asignarRolRPC(usuarioId: string, nuevoRol: 'cliente' | 'empleado' | 'administrador'): Promise<void> {
    const { error } = await this.supabase.client.rpc('asignar_rol', {
      p_usuario_id: usuarioId,
      p_rol: nuevoRol,
    });

    if (error) throw error;
  }

  // ==========================================
  // FASE 4: REPORTES Y LOG DE ACTIVIDAD
  // ==========================================
  async obtenerReporteFacturacion(): Promise<FacturacionDiariaItem[]> {
    const { data, error } = await this.supabase.client
      .from('reporte_facturacion_diaria')
      .select('*')
      .order('dia', { ascending: false })
      .limit(30);

    if (error) throw error;
    return (data || []) as FacturacionDiariaItem[];
  }

  async obtenerReportePeliculas(): Promise<PeliculaVistaItem[]> {
    const { data, error } = await this.supabase.client
      .from('reporte_peliculas_vistas')
      .select('*')
      .order('entradas', { ascending: false });

    if (error) throw error;
    return (data || []) as PeliculaVistaItem[];
  }

  /**
   * Productos y combos vendidos en compras confirmadas, de más a menos vendido. Si la vista
   * reporte_candy_vendido todavía no existe en la base, devuelve existe=false (no se emula en el navegador).
   */
  async obtenerReporteCandy(): Promise<ResultadoReporte<CandyVendidoItem>> {
    const { data, error } = await this.supabase.client
      .from(VISTA_CANDY_VENDIDO)
      .select('tipo, item_id, nombre, unidades, facturacion')
      .order('unidades', { ascending: false });
    if (error) {
      if (esObjetoInexistente(error)) return { existe: false, datos: [], detalle: `${error.code}: ${error.message}` };
      throw error;
    }
    return { existe: true, datos: (data ?? []) as CandyVendidoItem[] };
  }

  async obtenerLogActividad(filtros?: {
    entidad?: string;
    accion?: string;
    /** ISO: solo eventos desde esa fecha y hora. */
    desde?: string;
    limite?: number;
    offset?: number;
  }): Promise<{ datos: LogActividadItem[]; total: number }> {
    let query = this.supabase.client
      .from('log_actividad')
      .select('*, usuarios(nombre, apellido, email)', { count: 'exact' })
      .order('creado_en', { ascending: false });

    if (filtros?.entidad) {
      query = query.eq('entidad', filtros.entidad);
    }
    if (filtros?.accion) {
      query = query.eq('accion', filtros.accion);
    }
    if (filtros?.desde) {
      query = query.gte('creado_en', filtros.desde);
    }

    const limite = filtros?.limite || 20;
    const offset = filtros?.offset || 0;
    query = query.range(offset, offset + limite - 1);

    const { data, count, error } = await query;
    if (error) throw error;

    return {
      datos: (data || []) as unknown as LogActividadItem[],
      total: count || 0,
    };
  }

  /** Acciones y entidades que aparecen en el log (para armar los filtros con valores reales). */
  async listarValoresLog(): Promise<{ acciones: string[]; entidades: string[] }> {
    const { data, error } = await this.supabase.client
      .from('log_actividad')
      .select('accion, entidad')
      .order('creado_en', { ascending: false })
      .limit(2000);
    if (error) throw error;
    const acciones = [...new Set((data ?? []).map((r: any) => r.accion as string))].sort();
    const entidades = [...new Set((data ?? []).map((r: any) => r.entidad as string))].sort();
    return { acciones, entidades };
  }
}
