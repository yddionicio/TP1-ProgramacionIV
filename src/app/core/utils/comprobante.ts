/**
 * Comprobante de una compra, con la misma forma para la confirmación, "Mis entradas" y el PDF.
 * Se arma desde la compra leída de la base (compras + funciones + entradas + compra_productos).
 */
export interface ButacaComprobante {
  fila: string;
  numero: number;
  tipo: string;
}

export interface Comprobante {
  id: string;
  estado: string;
  creadoEn: string | null;
  total: number;
  descuento: number;
  cuponAplicado: string | null;
  creditoUsado: number;
  puntosCanjeados: number;
  codigoManual: string | null;
  qrToken: string | null;
  peliculaId: string | null;
  pelicula: string;
  imagenUrl: string | null;
  duracionMin: number | null;
  sala: string;
  fechaHora: string;
  restriccionEdad: number | null;
  butacas: ButacaComprobante[];
  /** null = no se conocen (invitado que abrió la confirmación en otra pestaña). */
  productos: { nombre: string; cantidad: number }[] | null;
  /** true si alguna entrada ya se validó en el ingreso. */
  usada: boolean;
  esInvitado: boolean;
}

/** "Fila R-5 (VIP)", "Fila J-3 (accesible)" o "Fila A-1". */
export function nombreButaca(b: ButacaComprobante): string {
  const tipo = b.tipo === 'vip' ? ' (VIP)' : b.tipo === 'accesible' ? ' (accesible)' : '';
  return `Fila ${b.fila}-${b.numero}${tipo}`;
}

/** Campos que salen directo de la fila de `compras` (o del jsonb de obtener_comprobante_invitado). */
export function datosDeCompra(c: any) {
  return {
    id: c.id as string,
    estado: (c.estado as string) || 'confirmada',
    creadoEn: (c.creado_en as string) ?? null,
    total: Number(c.total) || 0,
    descuento: Number(c.descuento) || 0,
    cuponAplicado: c.cupon_aplicado ?? null,
    creditoUsado: Number(c.credito_usado) || 0,
    puntosCanjeados: Number(c.puntos_canjeados) || 0,
    codigoManual: c.codigo_manual ?? null,
    qrToken: c.qr_token ?? null,
  };
}

/** Comprobante desde una compra leída con sus relaciones (funciones, entradas, compra_productos). */
export function comprobanteDesdeCompra(c: any): Comprobante {
  const peli = c.funciones?.peliculas;
  return {
    ...datosDeCompra(c),
    peliculaId: peli?.id ?? c.funciones?.pelicula_id ?? null,
    pelicula: peli?.nombre || '',
    imagenUrl: peli?.imagen_url ?? null,
    duracionMin: peli?.duracion_min ?? null,
    sala: c.funciones?.salas?.nombre || '',
    fechaHora: c.funciones?.fecha_hora || '',
    restriccionEdad: peli?.restriccion_edad ?? null,
    butacas: (c.entradas || []).map((e: any) => e.butacas).filter(Boolean),
    productos: (c.compra_productos || []).map((cp: any) => ({
      nombre: cp.productos?.nombre || cp.combos?.nombre || 'Producto',
      cantidad: cp.cantidad,
    })),
    usada: (c.entradas || []).some((e: any) => e.usada === true),
    esInvitado: false,
  };
}
