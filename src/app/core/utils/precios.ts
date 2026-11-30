/**
 * Cálculos de precios que muestra el front (mapa de butacas y checkout). Son informativos:
 * el total que se cobra lo calcula la base en confirmar_compra.
 */

/** Redondeo a centavos. */
export function redondearCentavos(valor: number): number {
  return Math.round(valor * 100) / 100;
}

/** Precio de una butaca VIP: precio de la entrada + recargo (%) de configuracion.recargo_vip_pct. */
export function precioConRecargoVip(unitario: number, recargoPct: number): number {
  return redondearCentavos(unitario * (1 + recargoPct / 100));
}

/** Precio vigente de una función: el de preventa mientras no venció, si no el base. */
export function precioVigenteFuncion(
  funcion: { precio_base: number; precio_preventa: number | null; fin_preventa: string | null },
  ahora: Date = new Date()
): number {
  const enPreventa =
    funcion.precio_preventa != null && !!funcion.fin_preventa && new Date(funcion.fin_preventa) > ahora;
  return enPreventa ? funcion.precio_preventa! : funcion.precio_base;
}

export interface DatosTotales {
  /** Precio vigente de una entrada (normal o accesible). */
  unitario: number;
  recargoVipPct: number;
  cantidadNormales: number;
  cantidadVip: number;
  /** Productos y combos del candy. */
  items: { precio: number; cantidad: number }[];
  /** Descuento de la recompensa de puntos (ya en pesos). */
  descuentoRecompensa: number;
  /** Porcentaje del cupón aplicado, o null si no hay cupón. */
  porcentajeCupon: number | null;
  /** Crédito de la cuenta que se quiere usar (0 si no se usa). */
  creditoDisponible: number;
}

export interface Totales {
  subtotalEntradas: number;
  subtotalCandy: number;
  subtotalBruto: number;
  descuentoCupon: number;
  saldoAntesDeCredito: number;
  creditoAplicado: number;
  totalPagar: number;
  totalDescuentos: number;
}

/**
 * Totales del checkout, en este orden: entradas (+ recargo VIP) + candy, menos la recompensa,
 * menos el cupón (sobre lo que queda, redondeado a pesos) y por último el crédito (hasta cubrir el saldo).
 */
export function calcularTotales(d: DatosTotales): Totales {
  const subtotalEntradas = redondearCentavos(
    d.cantidadNormales * d.unitario + d.cantidadVip * precioConRecargoVip(d.unitario, d.recargoVipPct)
  );
  const subtotalCandy = d.items.reduce((acc, i) => acc + i.precio * i.cantidad, 0);
  const subtotalBruto = subtotalEntradas + subtotalCandy;
  const descuentoCupon =
    d.porcentajeCupon == null
      ? 0
      : Math.round(Math.max(0, subtotalBruto - d.descuentoRecompensa) * (d.porcentajeCupon / 100));
  const saldoAntesDeCredito = Math.max(0, subtotalBruto - d.descuentoRecompensa - descuentoCupon);
  const creditoAplicado = Math.min(saldoAntesDeCredito, Math.max(0, d.creditoDisponible));
  const totalPagar = Math.max(0, saldoAntesDeCredito - creditoAplicado);
  return {
    subtotalEntradas,
    subtotalCandy,
    subtotalBruto,
    descuentoCupon,
    saldoAntesDeCredito,
    creditoAplicado,
    totalPagar,
    totalDescuentos: d.descuentoRecompensa + descuentoCupon + creditoAplicado,
  };
}
