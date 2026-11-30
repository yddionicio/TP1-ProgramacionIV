import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';

export type EstadoPropuesta = 'pendiente' | 'aceptada' | 'rechazada';

/** Fila de `propuestas_peliculas`. */
export interface Propuesta {
  id: string;
  usuario_id: string;
  titulo: string;
  descripcion: string;
  motivo: string;
  estado: EstadoPropuesta;
  motivo_resolucion: string | null;
  pelicula_id: string | null;
  resuelta_por: string | null;
  resuelta_en: string | null;
  creada_en: string;
}

/** Límites del formulario del cliente (los mismos que valida la base). */
export const LIMITES_PROPUESTA = {
  titulo: { min: 2, max: 150 },
  descripcion: { min: 10, max: 1000 },
  motivo: { min: 10, max: 1000 },
} as const;

/**
 * Largo entre `min` y `max` contando el texto sin espacios al principio ni al final
 * (para que "          " no pase como 10 caracteres). Vacío -> { requerido }.
 */
export function largoRecortado(min: number, max: number): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const largo = String(control.value ?? '').trim().length;
    if (largo === 0) return { requerido: true };
    if (largo < min) return { muyCorto: { min, actual: largo } };
    if (largo > max) return { muyLargo: { max, actual: largo } };
    return null;
  };
}

/** Mensaje claro para los errores de un campo (o null si no hay). */
export function mensajeErrorCampo(errores: ValidationErrors | null | undefined, nombre: string): string | null {
  if (!errores) return null;
  if (errores['requerido']) return `Completá ${nombre}.`;
  if (errores['muyCorto']) return `${capitalizar(nombre)} tiene que tener al menos ${errores['muyCorto'].min} caracteres.`;
  if (errores['muyLargo']) return `${capitalizar(nombre)} puede tener hasta ${errores['muyLargo'].max} caracteres (tiene ${errores['muyLargo'].actual}).`;
  return null;
}

function capitalizar(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Traduce el error de la base al enviar una propuesta. */
export function mensajeErrorPropuesta(error: { code?: string; message?: string } | null | undefined): string {
  if (error?.code === '23505') return 'Ya tenés una propuesta pendiente. Cuando el cine la revise vas a poder enviar otra.';
  if (error?.code === '42501') return 'Tu usuario no tiene permiso para enviar propuestas. Iniciá sesión de nuevo.';
  if (error?.code === '23514') return 'Algún dato no cumple los límites. Revisá el largo de cada campo.';
  return error?.message ? `No pudimos enviar la propuesta: ${error.message}` : 'No pudimos enviar la propuesta. Probá de nuevo.';
}

/** Pendientes primero; dentro de cada grupo, las más nuevas primero. */
export function ordenarPropuestas<T extends Pick<Propuesta, 'estado' | 'creada_en'>>(lista: readonly T[]): T[] {
  return [...lista].sort((a, b) => {
    const pa = a.estado === 'pendiente' ? 0 : 1;
    const pb = b.estado === 'pendiente' ? 0 : 1;
    if (pa !== pb) return pa - pb;
    return new Date(b.creada_en).getTime() - new Date(a.creada_en).getTime();
  });
}

export const ETIQUETA_ESTADO_PROPUESTA: Record<EstadoPropuesta, string> = {
  pendiente: 'Pendiente',
  aceptada: 'Aceptada',
  rechazada: 'Rechazada',
};
