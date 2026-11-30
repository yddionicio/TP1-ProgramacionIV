/**
 * Preventa de una película en el panel. En la base, `dias_preventa` es obligatorio (NOT NULL; las películas sin
 * preventa tienen 7, el valor por defecto) y lo que indica si hay preventa es `precio_preventa` (null = sin preventa).
 */
export const DIAS_PREVENTA_POR_DEFECTO = 7;

/** Una película tiene preventa si tiene precio de preventa (no alcanza con dias_preventa > 0). */
export function tienePreventa(p: { precio_preventa?: number | null } | null | undefined): boolean {
  return p?.precio_preventa != null;
}

/** Campos de preventa a guardar: dias_preventa nunca va null. */
export function camposPreventa(tiene: boolean, dias: number | string | null, precio: number | string | null): { dias_preventa: number; precio_preventa: number | null } {
  const d = Math.trunc(Number(dias));
  return {
    dias_preventa: Number.isFinite(d) && d > 0 ? d : DIAS_PREVENTA_POR_DEFECTO,
    precio_preventa: tiene ? Number(precio) : null,
  };
}
