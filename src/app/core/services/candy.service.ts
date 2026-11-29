import { Injectable } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { esObjetoInexistente } from './recompensas.service';
import { ContenidoCombos } from '../utils/comprobante';

@Injectable({ providedIn: 'root' })
export class CandyService {
  constructor(private supabase: SupabaseService) {}

  /** Productos ordenados como las categorías del panel (categorias_producto.orden) y por nombre. */
  async listarProductos() {
    let r: any = await this.supabase.client.from('productos').select('*, categorias_producto(nombre, orden)');
    if (r.error && esObjetoInexistente(r.error)) {
      r = await this.supabase.client.from('productos').select('*, categorias_producto(nombre)');
    }
    if (r.error) throw r.error;
    const orden = (p: any) => p.categorias_producto?.orden ?? Number.MAX_SAFE_INTEGER;
    return ((r.data ?? []) as any[]).sort(
      (a, b) =>
        orden(a) - orden(b) ||
        (a.categorias_producto?.nombre ?? '').localeCompare(b.categorias_producto?.nombre ?? '', 'es') ||
        a.nombre.localeCompare(b.nombre, 'es')
    );
  }

  async listarCombos() {
    const { data, error } = await this.supabase.client.from('combos').select('*').order('nombre');
    if (error) throw error;
    return data;
  }

  /**
   * Contenido de cada combo ("2× Pochoclos grandes + 2× Gaseosa") desde la tabla combo_productos
   * (SQL de la 5E, lectura pública). Devuelve null si la tabla todavía no existe o no se pudo leer:
   * en ese caso las pantallas muestran solo el nombre / la descripción del combo.
   */
  async contenidoCombos(): Promise<ContenidoCombos | null> {
    const { data, error } = await this.supabase.client
      .from('combo_productos')
      .select('combo_id, cantidad, productos(nombre), combos(nombre)');
    if (error) {
      if (!esObjetoInexistente(error)) console.error('No se pudo leer el contenido de los combos:', error);
      return null;
    }
    const partes = new Map<string, { nombre: string; items: string[] }>();
    for (const f of (data ?? []) as any[]) {
      const e = partes.get(f.combo_id) ?? { nombre: (f.combos?.nombre ?? '') as string, items: [] as string[] };
      e.items.push(`${f.cantidad}× ${f.productos?.nombre ?? 'Producto'}`);
      partes.set(f.combo_id, e);
    }
    const porId = new Map<string, string>();
    const porNombre = new Map<string, string>();
    for (const [id, e] of partes) {
      const texto = e.items.sort((a, b) => a.localeCompare(b, 'es')).join(' + ');
      porId.set(id, texto);
      if (e.nombre) porNombre.set(e.nombre.trim().toLowerCase(), texto);
    }
    return { porId, porNombre };
  }
}
