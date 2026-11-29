import { Pipe, PipeTransform } from '@angular/core';

@Pipe({
  name: 'fechaLocal',
  standalone: true,
})
export class FechaLocalPipe implements PipeTransform {
  transform(
    fecha: string | Date | null | undefined,
    formato: 'corta' | 'larga' | 'hora' | 'completa' = 'completa'
  ): string {
    if (!fecha) return '';

    const d = new Date(fecha);
    if (isNaN(d.getTime())) return '';

    const opcionesComunes: Intl.DateTimeFormatOptions = {
      timeZone: 'America/Argentina/Buenos_Aires',
    };

    switch (formato) {
      case 'corta':
        return d.toLocaleDateString('es-AR', {
          ...opcionesComunes,
          day: '2-digit',
          month: '2-digit',
          year: 'numeric',
        });
      case 'hora':
        return d.toLocaleTimeString('es-AR', {
          ...opcionesComunes,
          hour: '2-digit',
          minute: '2-digit',
          hour12: false,
        });
      case 'larga':
        return d.toLocaleDateString('es-AR', {
          ...opcionesComunes,
          weekday: 'long',
          day: 'numeric',
          month: 'long',
          year: 'numeric',
        });
      case 'completa':
      default:
        return d.toLocaleString('es-AR', {
          ...opcionesComunes,
          day: '2-digit',
          month: '2-digit',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
          hour12: false,
        });
    }
  }
}
