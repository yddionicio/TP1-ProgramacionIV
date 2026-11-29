import { Pipe, PipeTransform } from '@angular/core';

@Pipe({
  name: 'precioArs',
  standalone: true,
})
export class PrecioArsPipe implements PipeTransform {
  transform(valor: number | null | undefined): string {
    if (valor === null || valor === undefined) return '';
    const hasDecimals = valor % 1 !== 0;
    return new Intl.NumberFormat('es-AR', {
      style: 'currency',
      currency: 'ARS',
      minimumFractionDigits: hasDecimals ? 2 : 0,
      maximumFractionDigits: 2,
    }).format(valor);
  }
}
