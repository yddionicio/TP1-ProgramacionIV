/**
 * Cancelación de una función completa por el cine (RPC cancelar_funcion) y cómo se ven las compras
 * canceladas. Funciones puras: se prueban en cancelacion.spec.ts.
 */

export const MOTIVO_CANCELACION_MIN = 5;
export const MOTIVO_CANCELACION_MAX = 500;

/** Mensaje de error del motivo (obligatorio, 5 a 500 caracteres sin contar espacios de los extremos) o null. */
export function validarMotivoCancelacion(texto: string | null | undefined): string | null {
  const largo = (texto ?? '').trim().length;
  if (largo === 0) return 'Escribí el motivo: lo van a leer los compradores.';
  if (largo < MOTIVO_CANCELACION_MIN) return `El motivo tiene que tener al menos ${MOTIVO_CANCELACION_MIN} caracteres.`;
  if (largo > MOTIVO_CANCELACION_MAX) return `El motivo puede tener hasta ${MOTIVO_CANCELACION_MAX} caracteres.`;
  return null;
}

/** Respuesta de cancelar_funcion (jsonb). */
export interface ResultadoCancelacion {
  compras_canceladas: number;
  credito_total: number;
  usuarios_notificados: number;
  /** Compras sin cuenta: `total` ya es el monto a reintegrar (total + crédito usado). */
  invitados: { compra_id: string; codigo_manual: string | null; total: number }[];
}

/** Convierte el jsonb de la RPC (numeric puede llegar como texto) a números y listas seguras. */
export function normalizarResultadoCancelacion(data: any): ResultadoCancelacion {
  const invitados = Array.isArray(data?.invitados) ? data.invitados : [];
  return {
    compras_canceladas: Number(data?.compras_canceladas) || 0,
    credito_total: Number(data?.credito_total) || 0,
    usuarios_notificados: Number(data?.usuarios_notificados) || 0,
    invitados: invitados
      .filter((i: any) => i && typeof i.compra_id === 'string')
      .map((i: any) => ({ compra_id: i.compra_id as string, codigo_manual: (i.codigo_manual as string) ?? null, total: Number(i.total) || 0 })),
  };
}

export interface FilaReintegro {
  compraId: string;
  /** Primeros 8 caracteres del id, en mayúsculas. */
  idCorto: string;
  /** Código que el invitado ve en su comprobante (compras.codigo_manual), si se pudo leer. */
  codigoComprobante: string | null;
  total: number;
}

/** Filas de la tabla "Compras de invitados a reintegrar en boletería", ordenadas por código. */
export function filasReintegro(
  invitados: readonly { compra_id: string; codigo_manual?: string | null; total: number }[],
  codigos: ReadonlyMap<string, string | null> = new Map()
): { filas: FilaReintegro[]; total: number } {
  const filas = invitados
    .map((i) => ({
      compraId: i.compra_id,
      idCorto: i.compra_id.slice(0, 8).toUpperCase(),
      codigoComprobante: i.codigo_manual ?? codigos.get(i.compra_id) ?? null,
      total: Number(i.total) || 0,
    }))
    .sort((a, b) => (a.codigoComprobante ?? a.idCorto).localeCompare(b.codigoComprobante ?? b.idCorto));
  const total = Math.round(filas.reduce((acc, f) => acc + f.total, 0) * 100) / 100;
  return { filas, total };
}

/** Lo que se va a cancelar, calculado con lecturas del panel antes de llamar a la RPC (informativo). */
export interface ResumenACancelar {
  compras: number;
  conCuenta: number;
  invitados: number;
  /** Suma de total + crédito usado de las compras con cuenta: lo que se acreditaría como crédito. */
  creditoEstimado: number;
  /** Suma de total + crédito usado de las compras de invitados: reintegro manual en boletería. */
  reintegroInvitados: number;
}

/** Crédito que devuelve la cancelación del cine: total pagado + crédito de cuenta usado en esa compra. */
export function creditoDeCancelacion(c: { total: number | string | null; credito_usado?: number | string | null }): number {
  return Math.round(((Number(c.total) || 0) + (Number(c.credito_usado) || 0)) * 100) / 100;
}

export function resumirComprasACancelar(
  compras: readonly { total: number | string | null; credito_usado?: number | string | null; usuario_id: string | null }[]
): ResumenACancelar {
  const r = { compras: compras.length, conCuenta: 0, invitados: 0, creditoEstimado: 0, reintegroInvitados: 0 };
  for (const c of compras) {
    const total = creditoDeCancelacion(c);
    if (c.usuario_id) {
      r.conCuenta++;
      r.creditoEstimado += total;
    } else {
      r.invitados++;
      r.reintegroInvitados += total;
    }
  }
  r.creditoEstimado = Math.round(r.creditoEstimado * 100) / 100;
  r.reintegroInvitados = Math.round(r.reintegroInvitados * 100) / 100;
  return r;
}

export type ClaseInsignia = 'confirmada' | 'cancelada' | 'cancelada-cine' | 'usada' | 'pasada';

/** Insignia de una compra en Mis entradas según estado y quién la canceló. */
export function insigniaCompra(c: {
  estado: string;
  canceladaPor?: string | null;
  usada?: boolean;
  pasada?: boolean;
}): { texto: string; clase: ClaseInsignia } {
  if (c.estado === 'cancelada') {
    return c.canceladaPor === 'cine'
      ? { texto: 'Cancelada por el cine', clase: 'cancelada-cine' }
      : { texto: 'Cancelada', clase: 'cancelada' };
  }
  if (c.usada) return { texto: 'Utilizada', clase: 'usada' };
  if (c.pasada) return { texto: 'Función pasada', clase: 'pasada' };
  return { texto: 'Confirmada', clase: 'confirmada' };
}

/** true si la compra la canceló el cine (función cancelada). */
export function canceladaPorCine(c: { estado: string; canceladaPor?: string | null }): boolean {
  return c.estado === 'cancelada' && c.canceladaPor === 'cine';
}

/** credito_total de cancelar_funcion suma también lo de los invitados: lo acreditado a cuentas es la diferencia. */
export function creditoACuentas(creditoTotal: number, totalReintegroInvitados: number): number {
  return Math.max(0, Math.round((creditoTotal - totalReintegroInvitados) * 100) / 100);
}
