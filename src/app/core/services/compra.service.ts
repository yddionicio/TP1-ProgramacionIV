import { Injectable, inject } from '@angular/core';
import { SupabaseService } from './supabase.service';

export interface ItemCompraRpc {
  tipo: 'producto' | 'combo';
  id: string;
  cantidad: number;
}

export interface ConfirmarCompraParams {
  funcionId: string;
  butacaIds: string[];
  sesionId: string;
  items: ItemCompraRpc[];
  cuponCodigo: string | null;
  usarCredito: boolean;
  recompensaId: string | null;
}

@Injectable({ providedIn: 'root' })
export class CompraService {
  private supabase = inject(SupabaseService);

  /**
   * Invoca la función RPC atómica de PostgreSQL confirmar_compra.
   * Valida edad, disponibilidad de butacas, holds, precios VIP, preventa, cupones, crédito y puntos.
   * Devuelve el ID de la compra (UUID).
   */
  async confirmarCompra(params: ConfirmarCompraParams): Promise<string> {
    const { data, error } = await this.supabase.client.rpc('confirmar_compra', {
      p_funcion_id: params.funcionId,
      p_butaca_ids: params.butacaIds,
      p_sesion_id: params.sesionId,
      p_items: params.items,
      p_cupon_codigo: params.cuponCodigo,
      p_usar_credito: params.usarCredito,
      p_recompensa_id: params.recompensaId,
    });

    if (error) {
      // Lanzar el error con el mensaje devuelto por Postgres
      throw new Error(error.message);
    }

    return data as string;
  }

  /**
   * Hora actual del servidor (public.hora_servidor()). Se usa para los plazos (p. ej. cancelar hasta
   * 2 horas antes) en lugar del reloj del navegador, que puede estar mal configurado.
   */
  async obtenerHoraServidor(): Promise<Date> {
    const { data, error } = await this.supabase.client.rpc('hora_servidor');
    if (error) throw error;
    const fecha = new Date(data as string);
    if (isNaN(fecha.getTime())) throw new Error('La hora del servidor no es válida.');
    return fecha;
  }

  /**
   * true si el usuario autenticado tiene una compra confirmada de una función de esa película que
   * ya comenzó (según hora_servidor). Es la misma condición que exige la política de `resenas`;
   * acá solo decide si se muestra el formulario: la base sigue siendo la que valida al publicar.
   */
  async puedeResenar(peliculaId: string, usuarioId: string): Promise<boolean> {
    const ahora = await this.obtenerHoraServidor();
    const { data, error } = await this.supabase.client
      .from('compras')
      .select('id, funciones!inner(pelicula_id, fecha_hora)')
      .eq('usuario_id', usuarioId)
      .eq('estado', 'confirmada')
      .eq('funciones.pelicula_id', peliculaId)
      .lte('funciones.fecha_hora', ahora.toISOString())
      .limit(1);
    if (error) throw error;
    return (data ?? []).length > 0;
  }

  /**
   * Invoca la función RPC cancelar_compra.
   * Solo hasta 2 horas antes de la función. Devuelve el monto acreditado en la cuenta.
   */
  async cancelarCompra(compraId: string): Promise<number> {
    const { data, error } = await this.supabase.client.rpc('cancelar_compra', {
      p_compra_id: compraId,
    });

    if (error) {
      throw new Error(error.message);
    }

    return Number(data) || 0;
  }

  /**
   * Obtiene el porcentaje de recargo VIP desde la tabla configuracion.
   */
  async obtenerRecargoVipPct(): Promise<number> {
    try {
      const { data } = await this.supabase.client
        .from('configuracion')
        .select('valor')
        .eq('clave', 'recargo_vip_pct')
        .maybeSingle();

      if (data && data.valor) {
        return Number(data.valor) || 40;
      }
    } catch (e) {
      console.warn('Error al obtener recargo_vip_pct:', e);
    }
    return 40; // Default seguro
  }

  /**
   * Obtiene una compra del usuario autenticado por ID, con sus relaciones, para la confirmación.
   * Se filtra por usuario_id aunque RLS ya lo limite: el staff puede leer todas las compras.
   * Devuelve null si no existe o no es del usuario.
   */
  async obtenerCompraPorId(compraId: string, usuarioId: string) {
    const { data, error } = await this.supabase.client
      .from('compras')
      .select(`
        *,
        funciones(
          fecha_hora,
          precio_base,
          peliculas(id, nombre, duracion_min, imagen_url, restriccion_edad),
          salas(nombre)
        ),
        entradas(
          butaca_id,
          usada,
          butacas(fila, numero, tipo)
        ),
        compra_productos(
          cantidad,
          precio_unitario,
          producto_id,
          combo_id,
          productos(nombre),
          combos(nombre)
        )
      `)
      .eq('id', compraId)
      .eq('usuario_id', usuarioId)
      .maybeSingle();

    if (error) throw error;
    return data;
  }

  /**
   * Comprobante de una compra hecha SIN sesión, vía public.obtener_comprobante_invitado(p_compra_id).
   * Devuelve el jsonb de la compra (id, total, estado, qr_token, creado_en, descuento, funcion_id,
   * usuario_id, codigo_manual, credito_usado, cupon_aplicado, puntos_canjeados) o null si la compra
   * no existe o tiene usuario. Es la única vía del invitado: no lee `compras`.
   */
  async obtenerComprobanteInvitado(compraId: string): Promise<any | null> {
    const { data, error } = await this.supabase.client.rpc('obtener_comprobante_invitado', {
      p_compra_id: compraId,
    });
    if (error) throw error;
    return data ?? null;
  }

  /** Butacas de una compra (entradas se puede leer sin sesión y no tiene datos sensibles). */
  async listarButacasDeCompra(compraId: string) {
    const { data, error } = await this.supabase.client
      .from('entradas')
      .select('butaca_id, usada, butacas(fila, numero, tipo)')
      .eq('compra_id', compraId);
    if (error) throw error;
    return data ?? [];
  }

  /**
   * Obtiene todas las compras del usuario autenticado (confirmadas y canceladas)
   * ordenadas cronológicamente descendente.
   */
  async listarComprasUsuario(usuarioId: string) {
    // Siempre filtrado por el usuario autenticado (el staff puede leer todas por RLS).
    const { data, error } = await this.supabase.client
      .from('compras')
      .select(`
        *,
        funciones(
          id,
          fecha_hora,
          precio_base,
          pelicula_id,
          peliculas(id, nombre, duracion_min, imagen_url, restriccion_edad),
          salas(nombre)
        ),
        entradas(
          butaca_id,
          usada,
          butacas(fila, numero, tipo)
        ),
        compra_productos(
          cantidad,
          precio_unitario,
          producto_id,
          combo_id,
          productos(nombre),
          combos(nombre)
        )
      `)
      .eq('usuario_id', usuarioId)
      .order('creado_en', { ascending: false });

    if (error) throw error;
    return data || [];
  }
}
