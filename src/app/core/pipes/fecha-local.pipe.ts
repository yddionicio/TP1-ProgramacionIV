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

    // Una fecha sola ('YYYY-MM-DD', p. ej. fecha_nacimiento) se interpreta como medianoche UTC y en
    // Buenos Aires (UTC-3) caería en el día anterior. Se fija al mediodía UTC para conservar el día.
    const d =
      typeof fecha === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(fecha) ? new Date(fecha + 'T12:00:00Z') : new Date(fecha);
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
