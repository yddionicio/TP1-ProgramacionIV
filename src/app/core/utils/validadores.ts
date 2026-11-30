/** Validadores de los formularios reactivos del registro. Funciones puras: se prueban en validadores.spec.ts. */
import { AbstractControl, ValidationErrors } from '@angular/forms';

// Validador de política de contraseña: 8+ caracteres con mayúscula y número
export function passwordPoliticaValidador(control: AbstractControl): ValidationErrors | null {
  const val = control.value;
  if (!val) return null;
  if (val.length < 8) {
    return { minlength: { requiredLength: 8, actualLength: val.length } };
  }
  const tieneMayuscula = /[A-Z]/.test(val);
  const tieneNumero = /\d/.test(val);
  if (!tieneMayuscula || !tieneNumero) {
    return { passwordDebil: true };
  }
  return null;
}

/** "DD/MM/AAAA" -> { dia, mes, anio } o null si no tiene ese formato. */
export function partesFecha(valor: string | null | undefined): { dia: number; mes: number; anio: number } | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec((valor ?? '').trim());
  return m ? { dia: Number(m[1]), mes: Number(m[2]), anio: Number(m[3]) } : null;
}

// Validador de fecha real, no futura y con año razonable (sin bloquear por edad: los menores
// pueden registrarse; la restricción por edad se aplica al comprar películas +13/+18)
export function fechaNacimientoValidador(group: AbstractControl): ValidationErrors | null {
  const valor = group.get('fechaNacimiento')?.value as string;
  if (!valor || !valor.trim()) return { fechaIncompleta: true };
  const p = partesFecha(valor);
  if (!p) return { fechaFormato: true };

  const fecha = new Date(p.anio, p.mes - 1, p.dia);
  if (fecha.getFullYear() !== p.anio || fecha.getMonth() !== p.mes - 1 || fecha.getDate() !== p.dia) {
    return { fechaInvalida: true };
  }

  const hoy = new Date();
  hoy.setHours(23, 59, 59, 999);
  if (fecha > hoy) return { fechaFutura: true };
  if (p.anio < 1900) return { anioInvalido: true };
  return null;
}

// Validador cruzado de confirmación de contraseña
export function contrasenasCoincidentesValidador(group: AbstractControl): ValidationErrors | null {
  const pass = group.get('password')?.value;
  const confirm = group.get('confirmarPassword')?.value;
  if (!pass || !confirm) return null;
  return pass === confirm ? null : { noCoinciden: true };
}
