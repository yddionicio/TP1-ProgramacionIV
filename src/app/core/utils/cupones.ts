/**
 * Regla del cupón para mayores de 50 (RF-30). La edad se cuenta por calendario en hora de Buenos Aires:
 * se cumplen años el día del cumpleaños (antes se usaba días / 365,25, que podía fallar cerca del cumpleaños).
 */
export const EDAD_CUPON_MAYORES = 50;

/** Fecha de hoy en Buenos Aires como YYYY-MM-DD. */
export function hoyBA(ahora: Date = new Date()): string {
  return ahora.toLocaleDateString('sv-SE', { timeZone: 'America/Argentina/Buenos_Aires' });
}

/** Años cumplidos a la fecha `hoy` (YYYY-MM-DD). Acepta la fecha de nacimiento como YYYY-MM-DD (con o sin hora). Null si no es válida. */
export function edadCumplida(fechaNacimiento: string | null | undefined, hoy: string = hoyBA()): number | null {
  const n = /^(\d{4})-(\d{2})-(\d{2})/.exec(fechaNacimiento ?? '');
  const h = /^(\d{4})-(\d{2})-(\d{2})/.exec(hoy);
  if (!n || !h) return null;
  const [an, mn, dn] = [Number(n[1]), Number(n[2]), Number(n[3])];
  const [ah, mh, dh] = [Number(h[1]), Number(h[2]), Number(h[3])];
  if (mn < 1 || mn > 12 || dn < 1 || dn > 31) return null;
  let edad = ah - an;
  if (mh < mn || (mh === mn && dh < dn)) edad--;
  return edad >= 0 ? edad : null;
}

/** ¿Le corresponde el cupón de mayores de 50? */
export function aplicaCuponMayores(fechaNacimiento: string | null | undefined, hoy: string = hoyBA()): boolean {
  const edad = edadCumplida(fechaNacimiento, hoy);
  return edad !== null && edad >= EDAD_CUPON_MAYORES;
}
