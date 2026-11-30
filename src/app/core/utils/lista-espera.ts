/** Lista de espera para funciones agotadas. Funciones puras: se prueban en lista-espera.spec.ts. */

export type EstadoEspera = 'esperando' | 'notificada' | 'comprada' | 'vencida' | 'cancelada';

/** Fila de mis_listas_espera(). */
export interface MiEspera {
  id: string;
  funcion_id: string;
  pelicula_id: string;
  pelicula_nombre: string;
  fecha_hora: string;
  sala_nombre: string;
  cantidad: number;
  estado: EstadoEspera;
  posicion: number | null;
  butacas_reservadas: number | null;
  vence_en: string | null;
  butaca_ids: string[] | null;
}

export const CANTIDAD_ESPERA_MIN = 1;
export const CANTIDAD_ESPERA_MAX = 6;

export function validarCantidadEspera(n: number | null | undefined): string | null {
  if (n === null || n === undefined || !Number.isInteger(Number(n))) return 'Elegí cuántas butacas querés.';
  if (Number(n) < CANTIDAD_ESPERA_MIN || Number(n) > CANTIDAD_ESPERA_MAX) return `La cantidad debe ser de ${CANTIDAD_ESPERA_MIN} a ${CANTIDAD_ESPERA_MAX} butacas.`;
  return null;
}

/** Entradas que todavía cuentan en la lista (para "En espera" del panel y "Estás en la lista"). */
export function esActiva(estado: string): boolean {
  return estado === 'esperando' || estado === 'notificada';
}

export function insigniaEspera(estado: EstadoEspera | string): { texto: string; clase: string } {
  switch (estado) {
    case 'esperando': return { texto: 'En espera', clase: 'esperando' };
    case 'notificada': return { texto: '¡Te toca comprar!', clase: 'notificada' };
    case 'comprada': return { texto: 'Comprada', clase: 'comprada' };
    case 'vencida': return { texto: 'Vencida', clase: 'vencida' };
    case 'cancelada': return { texto: 'Cancelada', clase: 'cancelada' };
    default: return { texto: String(estado), clase: '' };
  }
}

/** Milisegundos que faltan hasta `venceEn` (0 si ya venció o no hay fecha). */
export function msRestantes(venceEn: string | null | undefined, ahora: number = Date.now()): number {
  if (!venceEn) return 0;
  const t = new Date(venceEn).getTime();
  return isNaN(t) ? 0 : Math.max(0, t - ahora);
}

/** "14:05" (mm:ss) o "1:02:03" si pasa de una hora. */
export function formatoCuentaRegresiva(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600), m = Math.floor((total % 3600) / 60), s = total % 60;
  const dd = (x: number) => String(x).padStart(2, '0');
  return h > 0 ? `${h}:${dd(m)}:${dd(s)}` : `${dd(m)}:${dd(s)}`;
}

/** "HH:mm" en hora de Buenos Aires. */
export function horaBA(fecha: string | null | undefined): string {
  if (!fecha) return '';
  const d = new Date(fecha);
  if (isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('es-AR', { timeZone: 'America/Argentina/Buenos_Aires', hour: '2-digit', minute: '2-digit', hour12: false }).format(d);
}

/** Mensaje claro para los errores de unirse / salir. Los mensajes de la base ya están en castellano. */
export function mensajeErrorEspera(error: { code?: string; message?: string } | null | undefined): string {
  const m = error?.message ?? '';
  if (error?.code === '42501' || /jwt|not authenticated|sesi[oó]n/i.test(m)) return 'Iniciá sesión para anotarte en la lista de espera.';
  if (m) return m;
  return 'No pudimos completar la operación. Probá de nuevo.';
}

/** Error de confirmar_compra cuando la reserva de la lista de espera ya venció. */
export function esReservaVencida(mensaje: string | null | undefined): boolean {
  return /reservada por otra persona/i.test(mensaje ?? '');
}

/** Estado de una oferta para mostrar: null sin fecha; vencida o con el tiempo restante "mm:ss". */
export function estadoOferta(venceEn: string | null | undefined, ahora: number = Date.now()): { vencida: boolean; restante: string } | null {
  if (!venceEn || isNaN(new Date(venceEn).getTime())) return null;
  const ms = msRestantes(venceEn, ahora);
  return { vencida: ms === 0, restante: formatoCuentaRegresiva(ms) };
}

/** Desde cuántas butacas libres se avisa que quedan pocas. */
export const UMBRAL_POCAS_BUTACAS = 5;

/** "¡Quedan N butacas!" con 1 a 5 libres; null si hay más, si está agotada (0) o si no se sabe. */
export function avisoPocasButacas(libres: number | null | undefined): string | null {
  if (libres == null || !Number.isFinite(libres) || libres <= 0 || libres > UMBRAL_POCAS_BUTACAS) return null;
  return libres === 1 ? '¡Queda 1 butaca!' : `¡Quedan ${libres} butacas!`;
}
