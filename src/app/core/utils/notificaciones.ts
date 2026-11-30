/** Fila de la tabla `notificaciones` (la crea solo la base; el usuario lee las suyas y marca `leida`). */
export interface Notificacion {
  id: string;
  usuario_id: string;
  tipo: string;
  titulo: string;
  mensaje: string;
  url: string | null;
  datos: Record<string, unknown> | null;
  leida: boolean;
  creada_en: string;
}

/** Cantidad máxima de notificaciones que se muestran (las más nuevas). */
export const MAX_NOTIFICACIONES = 50;

export function contarNoLeidas(lista: readonly Pick<Notificacion, 'leida'>[]): number {
  return lista.reduce((n, x) => n + (x.leida ? 0 : 1), 0);
}

/**
 * Agrega una notificación recibida por Realtime: arriba de todo, sin duplicar (el INSERT puede llegar
 * después de una recarga que ya la trajo) y recortando a las `max` más nuevas.
 */
export function agregarNotificacion(lista: readonly Notificacion[], nueva: Notificacion, max = MAX_NOTIFICACIONES): Notificacion[] {
  const sinDuplicado = lista.filter((n) => n.id !== nueva.id);
  return [nueva, ...sinDuplicado]
    .sort((a, b) => new Date(b.creada_en).getTime() - new Date(a.creada_en).getTime())
    .slice(0, max);
}

/**
 * "recién", "hace 5 min", "hace 3 h", "ayer", "hace 4 días" o la fecha "DD/MM/AAAA" (hora de Buenos Aires)
 * si pasó más de una semana. Una fecha futura (reloj del dispositivo atrasado) cuenta como "recién".
 */
export function horaRelativa(fecha: string | Date, ahora: Date = new Date()): string {
  const d = typeof fecha === 'string' ? new Date(fecha) : fecha;
  if (isNaN(d.getTime())) return '';
  const seg = Math.floor((ahora.getTime() - d.getTime()) / 1000);
  if (seg < 60) return 'recién';
  const min = Math.floor(seg / 60);
  if (min < 60) return `hace ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `hace ${h} h`;
  const dias = Math.floor(h / 24);
  if (dias === 1) return 'ayer';
  if (dias < 7) return `hace ${dias} días`;
  return d.toLocaleDateString('es-AR', { timeZone: 'America/Argentina/Buenos_Aires', day: '2-digit', month: '2-digit', year: 'numeric' });
}

/** Solo rutas internas ("/perfil?tab=propuestas"); cualquier otra cosa no navega. */
export function urlInterna(url: string | null | undefined): string | null {
  return url && url.startsWith('/') && !url.startsWith('//') ? url : null;
}

/**
 * Adónde lleva tocar una notificación. "Función cancelada" con la compra en `datos.compra_id` va directo a la
 * oferta de reubicación; el resto, a su `url` interna.
 */
export function destinoNotificacion(n: Pick<Notificacion, 'tipo' | 'url' | 'datos'>): string | null {
  const compraId = n.datos?.['compra_id'];
  if (n.tipo === 'funcion_cancelada' && typeof compraId === 'string' && /^[0-9a-f-]{36}$/i.test(compraId)) {
    return `/compra/reubicar/${compraId}`;
  }
  return urlInterna(n.url);
}

/** Ícono (Material Symbols) según el tipo de notificación; uno genérico para tipos nuevos. */
export function iconoNotificacion(tipo: string | null | undefined): string {
  switch (tipo) {
    case 'funcion_cancelada':
      return 'event_busy';
    case 'rol_asignado':
      return 'admin_panel_settings';
    case 'lista_espera_disponible':
    case 'lista_espera_vencida':
    case 'lista_espera_cerrada':
      return 'hourglass_top';
    case 'propuesta_aceptada':
    case 'propuesta_rechazada':
    case 'propuesta':
      return 'lightbulb';
    default:
      return 'notifications';
  }
}
