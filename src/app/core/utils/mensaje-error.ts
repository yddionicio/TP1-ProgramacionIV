/** Mensaje legible para el panel a partir de un error de Supabase/PostgREST. */
export function mensajeErrorAdmin(err: any, accion: string): string {
  const code = err?.code as string | undefined;
  if (code === '23503') return `No se pudo ${accion}: tiene registros asociados (ventas, combos, productos o películas).`;
  if (code === '23505') return `No se pudo ${accion}: ya existe uno con ese nombre.`;
  if (code === '42501') return `No se pudo ${accion}: tu usuario no tiene permiso para esta operación.`;
  if (code === '23502') {
    const col = /column "([^"]+)"/.exec(err?.message ?? '')?.[1];
    return `No se pudo ${accion}: falta completar un dato obligatorio${col ? ` (${col})` : ''}.`;
  }
  if (code === '23514') return `No se pudo ${accion}: algún valor no es válido (${err.message}).`;
  return err?.message ? `No se pudo ${accion}: ${err.message}` : `No se pudo ${accion}.`;
}
