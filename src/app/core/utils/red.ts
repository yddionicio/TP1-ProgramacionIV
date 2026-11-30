/**
 * Utilidades para distinguir "sin conexión" de un error real de la base.
 * Sin conexión, supabase-js no recibe respuesta (fetch falla) o el service worker responde 504
 * cuando no tiene una copia guardada.
 */

/** true si el navegador informa que no hay red. */
export function navegadorSinRed(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false;
}

/** true si el error se debe a la falta de conexión (y no a un rechazo de la base). */
export function esSinConexion(error: unknown, sinRed: boolean = navegadorSinRed()): boolean {
  if (sinRed) return true;
  if (!error) return false;
  const e = error as { message?: unknown; status?: unknown; code?: unknown; name?: unknown };
  const status = Number(e.status);
  if (status === 504 || status === 0) return true;
  const texto = `${e.name ?? ''} ${e.message ?? ''} ${typeof error === 'string' ? error : ''}`;
  return /failed to fetch|networkerror|network request failed|load failed|fetch failed|err_internet_disconnected/i.test(texto);
}

/**
 * Inicio del día actual en UTC, en ISO. Se usa como límite inferior de las consultas de funciones
 * para que la URL sea la misma durante todo el día y el service worker pueda encontrarla guardada
 * sin conexión (con la hora exacta, cada consulta tendría una URL distinta).
 */
export function inicioDelDiaUtc(ahora: Date = new Date()): string {
  return new Date(Date.UTC(ahora.getUTCFullYear(), ahora.getUTCMonth(), ahora.getUTCDate())).toISOString();
}

/** Fecha "AAAA-MM-DD" de un instante en la hora de Buenos Aires. */
export function ymdBuenosAires(fecha: string | Date): string {
  const d = typeof fecha === 'string' ? new Date(fecha) : fecha;
  // en-CA formatea como AAAA-MM-DD
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Argentina/Buenos_Aires',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d);
}

/** "DD/MM/AAAA HH:mm" en hora de Buenos Aires; si el valor no es una fecha válida, lo devuelve tal cual. */
export function fechaHoraBA(valor: string | null | undefined): string {
  if (!valor) return '';
  const d = new Date(valor);
  if (isNaN(d.getTime())) return valor;
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('es-AR', {
      timeZone: 'America/Argentina/Buenos_Aires',
      day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false,
    }).formatToParts(d).map((x) => [x.type, x.value])
  );
  return `${p['day']}/${p['month']}/${p['year']} ${p['hour']}:${p['minute']}`;
}
