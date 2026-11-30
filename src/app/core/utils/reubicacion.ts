/**
 * Reubicación tras la cancelación de una función por el cine (solo front).
 * El crédito ya lo acreditó cancelar_funcion; acá se eligen las funciones a ofrecer.
 * Funciones puras: se prueban en reubicacion.spec.ts.
 */

export interface FuncionCandidata {
  id: string;
  fecha_hora: string;
  cancelada?: boolean | null;
}

/**
 * Otras funciones a ofrecer: futuras, no canceladas, distintas de la cancelada y con
 * butacas libres >= `cantidad` (las que no tienen dato de cupo no se ofrecen), ordenadas
 * por cercanía a la función cancelada (a igual distancia, primero la más temprana).
 */
export function funcionesParaReubicar<T extends FuncionCandidata>(
  funciones: readonly T[],
  cupo: ReadonlyMap<string, number>,
  cancelada: { id: string; fecha_hora: string },
  cantidad: number,
  ahora: number = Date.now()
): (T & { libres: number })[] {
  const ref = new Date(cancelada.fecha_hora).getTime();
  const necesarias = Math.max(1, Math.floor(Number(cantidad) || 1));
  return funciones
    .filter((f) => f.id !== cancelada.id && !f.cancelada)
    .filter((f) => new Date(f.fecha_hora).getTime() > ahora)
    .map((f) => ({ ...f, libres: cupo.get(f.id) ?? -1 }))
    .filter((f) => f.libres >= necesarias)
    .sort((a, b) => {
      const ta = new Date(a.fecha_hora).getTime();
      const tb = new Date(b.fecha_hora).getTime();
      return Math.abs(ta - ref) - Math.abs(tb - ref) || ta - tb;
    });
}

export const SIN_FUNCIONES_REUBICACION = 'No hay otras funciones: tu crédito queda en tu cuenta.';
