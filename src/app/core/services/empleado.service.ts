import { Injectable, inject, signal } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { CandyService } from './candy.service';
import { conContenidoCombos } from '../utils/comprobante';

export type ModoValidacion = 'ingreso' | 'candy';

/**
 * Estados de validar_qr más uno local:
 * - 'error': la consulta no llegó o la RPC falló. NO es un ticket inválido: hay que reintentar.
 */
export type EstadoValidacion =
  | 'valido'
  | 'ya_usado'
  | 'invalido'
  | 'cancelada'
  | 'fuera_de_horario'
  | 'sin_productos'
  | 'error';

export interface ResultadoValidacionQR {
  estado: EstadoValidacion;
  modo: ModoValidacion;
  mensaje?: string;
  pelicula?: string;
  sala?: string;
  fecha_hora?: string;
  restriccion_edad?: number | null;
  butacas?: string[];
  /** contenido = lo que trae cada combo (tabla combo_productos), si se conoce. */
  productos?: { nombre: string; cantidad: number; contenido?: string | null }[];
  usado_en?: string;
  codigo: string;
  timestamp: string;
}

/** Cantidad de escaneos que se guardan en el historial de la sesión. */
export const MAX_HISTORIAL = 10;

const CODIGO_MANUAL = /^[0-9A-F]{8}$/; // compras.codigo_manual (8 hexadecimales)
const TOKEN_QR = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i; // compras.qr_token (contenido del QR)

/**
 * Normaliza lo que escribió o escaneó el empleado. Devuelve el código listo para validar_qr,
 * o null si no tiene un formato posible (así no se consulta a la base por un error de tipeo).
 */
export function normalizarCodigo(entrada: string): string | null {
  const limpio = (entrada || '').trim();
  if (CODIGO_MANUAL.test(limpio.toUpperCase())) return limpio.toUpperCase();
  if (TOKEN_QR.test(limpio)) return limpio.toLowerCase();
  return null;
}

@Injectable({ providedIn: 'root' })
export class EmpleadoService {
  private supabase = inject(SupabaseService);
  private candy = inject(CandyService);

  /** Últimos MAX_HISTORIAL escaneos de la sesión (el más reciente primero). */
  historial = signal<ResultadoValidacionQR[]>([]);

  async validarQR(codigo: string, modo: ModoValidacion): Promise<ResultadoValidacionQR> {
    const base = { modo, codigo, timestamp: new Date().toISOString() };
    let res: ResultadoValidacionQR;

    try {
      const { data, error } = await this.supabase.client.rpc('validar_qr', { p_codigo: codigo, p_modo: modo });
      if (error) {
        console.error('Error al llamar a validar_qr:', error);
        // supabase-js devuelve las fallas de red como error (no las lanza): se distinguen por el mensaje
        const sinRed = !error.code && /fetch|network|load failed|timeout/i.test(error.message || '');
        res = {
          ...base,
          estado: 'error',
          mensaje: sinRed
            ? 'No hay conexión con el servidor. Revisá la red y volvé a intentar.'
            : `La base no pudo validar el código${error.message ? ': ' + error.message : '.'}`,
        };
      } else {
        res = {
          ...base,
          estado: (data?.estado as EstadoValidacion) || 'invalido',
          mensaje: data?.mensaje,
          pelicula: data?.pelicula,
          sala: data?.sala,
          fecha_hora: data?.fecha_hora,
          restriccion_edad: data?.restriccion_edad ?? null,
          butacas: this.normalizarButacas(data?.butacas),
          productos: this.normalizarProductos(data?.productos),
          usado_en: data?.usado_en,
        };
        const [, contenido] = await Promise.all([this.completarDatosFuncion(res), this.candy.contenidoCombos()]);
        res.productos = conContenidoCombos(res.productos, contenido) ?? [];
      }
    } catch (err) {
      console.error('Sin conexión al validar el QR:', err);
      res = { ...base, estado: 'error', mensaje: 'No hay conexión con el servidor. Revisá la red y volvé a intentar.' };
    }

    this.historial.update((lista) => [res, ...lista].slice(0, MAX_HISTORIAL));
    return res;
  }

  /**
   * Si validar_qr no devolvió la fecha/hora de la función o la restricción de edad, se leen de la
   * compra (el staff puede leer compras) y de funciones/peliculas, que son públicas.
   */
  private async completarDatosFuncion(res: ResultadoValidacionQR): Promise<void> {
    const reconocido = res.estado !== 'invalido' && res.estado !== 'error';
    if (!reconocido || (res.fecha_hora && res.restriccion_edad !== undefined && res.restriccion_edad !== null)) return;
    try {
      const columna = TOKEN_QR.test(res.codigo) ? 'qr_token' : 'codigo_manual';
      const { data } = await this.supabase.client
        .from('compras')
        .select('funciones(fecha_hora, peliculas(nombre, restriccion_edad), salas(nombre))')
        .eq(columna, res.codigo)
        .maybeSingle();
      const f: any = (data as any)?.funciones;
      if (!f) return;
      res.fecha_hora ??= f.fecha_hora;
      if (res.restriccion_edad === undefined || res.restriccion_edad === null) res.restriccion_edad = f.peliculas?.restriccion_edad ?? null;
      res.pelicula ??= f.peliculas?.nombre;
      res.sala ??= f.salas?.nombre;
    } catch (e) {
      console.warn('No se pudieron completar los datos de la función:', e);
    }
  }

  /** validar_qr puede devolver las butacas como texto ("A1, A2") o como lista: siempre se usa una lista. */
  private normalizarButacas(valor: unknown): string[] {
    if (Array.isArray(valor)) return valor.map((b: any) => (typeof b === 'string' ? b : `${b?.fila ?? ''}${b?.numero ?? ''}`)).filter(Boolean);
    if (typeof valor === 'string') return valor.split(',').map((b) => b.trim()).filter(Boolean);
    return [];
  }

  private normalizarProductos(valor: unknown): { nombre: string; cantidad: number }[] {
    if (!Array.isArray(valor)) return [];
    return valor.map((p: any) => ({ nombre: p?.nombre ?? String(p), cantidad: Number(p?.cantidad) || 1 }));
  }

  limpiarHistorial(): void {
    this.historial.set([]);
  }
}
