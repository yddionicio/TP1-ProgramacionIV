import { Pipe, PipeTransform } from '@angular/core';

@Pipe({
  name: 'fuerzaPassword',
  standalone: true,
  pure: true,
})
export class FuerzaPasswordPipe implements PipeTransform {
  /**
   * Evalúa la fuerza de una contraseña y devuelve un valor numérico de 0 a 4:
   * 0: Vacía o menor a 8 caracteres
   * 1: Débil (8+ caracteres pero un solo tipo de carácter)
   * 2: Regular (combina letras mayúsculas/minúsculas y números)
   * 3: Buena (combina mayúsculas, minúsculas, números y símbolos)
   * 4: Excelente (10+ caracteres con todos los requisitos)
   */
  transform(password: string | null | undefined): number {
    if (!password || password.length < 8) {
      return 0;
    }

    let puntaje = 1; // Ya cumple con tener 8 caracteres o más

    const tieneMinuscula = /[a-z]/.test(password);
    const tieneMayuscula = /[A-Z]/.test(password);
    const tieneNumero = /[0-9]/.test(password);
    const tieneSimbolo = /[^a-zA-Z0-9]/.test(password);

    const tipos = [tieneMinuscula, tieneMayuscula, tieneNumero, tieneSimbolo].filter(Boolean).length;

    if (tipos >= 2) puntaje = 2;
    if (tipos >= 3) puntaje = 3;
    if (tipos >= 4 && password.length >= 10) puntaje = 4;

    return puntaje;
  }
}
