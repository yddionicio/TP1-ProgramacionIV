/** Mensaje para el usuario cuando no se puede activar o quitar una alerta de estreno (RF-07). */
export function mensajeAlerta(err: any, quitar: boolean): string {
  const accion = quitar ? 'quitar la alerta' : 'activar la alerta';
  const code = err?.code as string | undefined;
  const msg = String(err?.message ?? '');
  if (code === '42501' || /row-level security/i.test(msg)) return `No pudimos ${accion}: tu cuenta no tiene permiso. Avisale al cine.`;
  if (code === '23505') return 'Ya tenías la alerta activada.';
  return `No pudimos ${accion}. Probá de nuevo en un rato.`;
}
