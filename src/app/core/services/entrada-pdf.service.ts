import { Injectable } from '@angular/core';
import * as QRCode from 'qrcode';
import pdfMake from 'pdfmake/build/pdfmake';
import pdfFonts from 'pdfmake/build/vfs_fonts';
import { Comprobante, nombreButaca } from '../utils/comprobante';
(pdfMake as any).vfs = (pdfFonts as any).vfs;

export interface DatosEntradaPdf {
  pelicula: string;
  sala: string;
  /** ISO; se imprime en hora de Buenos Aires. */
  fechaHora: string;
  /** Con su tipo, p. ej. "Fila R-5 (VIP)". */
  butacas: string[];
  qrToken: string;
  total: number;
  codigoManual?: string;
  /** Con su cantidad, p. ej. "2x Combo Pareja". */
  productos?: string[];
  /** Edad mínima de la película (13, 18...). Si es > 0 se imprime el aviso de RF-09. */
  restriccionEdad?: number | null;
}

export const TEXTO_ACOMPANADO_ADULTO = 'Debe asistir acompañado de un adulto';

/** Fecha y hora de la función en America/Argentina/Buenos_Aires, p. ej. "domingo, 30/11/2026, 10:00 hs". */
export function fechaHoraFuncion(iso: string): string {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  const fecha = d.toLocaleDateString('es-AR', {
    timeZone: 'America/Argentina/Buenos_Aires',
    weekday: 'long',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
  const hora = d.toLocaleTimeString('es-AR', {
    timeZone: 'America/Argentina/Buenos_Aires',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  return `${fecha}, ${hora} hs`;
}

@Injectable({ providedIn: 'root' })
export class EntradaPdfService {
  /** Arma la definición del PDF (separada de la descarga para poder verificar su contenido). */
  async definicion(datos: DatosEntradaPdf): Promise<any> {
    const qrDataUrl = await QRCode.toDataURL(datos.qrToken, { width: 200, margin: 1 });
    const total = datos.total.toLocaleString('es-AR', { minimumFractionDigits: 0, maximumFractionDigits: 2 });

    const contenido: any[] = [
      { text: 'CINEAPP • TICKET OFICIAL', style: 'logo' },
      { text: datos.pelicula, style: 'titulo' },
      { text: `${datos.sala} — ${fechaHoraFuncion(datos.fechaHora)}`, style: 'sub' },
      { text: `Butacas: ${datos.butacas.join(', ')}`, style: 'destacado' },
    ];

    if (datos.productos && datos.productos.length > 0) {
      contenido.push({ text: `Candy Bar: ${datos.productos.join(', ')}`, style: 'productos' });
    }

    if ((datos.restriccionEdad ?? 0) > 0) {
      contenido.push({ text: `Película +${datos.restriccionEdad}. ${TEXTO_ACOMPANADO_ADULTO}.`, style: 'edad' });
    }

    if (datos.codigoManual) {
      contenido.push({ text: `Código Manual de Retiro: ${datos.codigoManual}`, style: 'codigoManual' });
    }

    contenido.push({ text: `Total abonado: $ ${total}`, style: 'total', margin: [0, 8, 0, 12] });
    contenido.push({ image: qrDataUrl, width: 160, alignment: 'center' });
    contenido.push({ text: 'Presentá este código QR o el código manual en el control de acceso.', style: 'nota' });

    return {
      info: { title: `Entrada CineApp — ${datos.pelicula}` },
      content: contenido,
      styles: {
        logo: { fontSize: 18, bold: true, color: '#00B4D8', margin: [0, 0, 0, 8] },
        titulo: { fontSize: 16, bold: true, margin: [0, 0, 0, 4] },
        sub: { fontSize: 11, color: '#555555', margin: [0, 0, 0, 6] },
        destacado: { fontSize: 12, bold: true, margin: [0, 0, 0, 4] },
        productos: { fontSize: 10, italics: true, margin: [0, 0, 0, 4] },
        edad: { fontSize: 11, bold: true, color: '#B7791F', margin: [0, 4, 0, 4] },
        codigoManual: { fontSize: 12, bold: true, color: '#E63946', margin: [0, 4, 0, 4] },
        total: { fontSize: 12, bold: true },
        nota: { fontSize: 9, italics: true, alignment: 'center', color: '#666666', margin: [0, 10, 0, 0] },
      },
    };
  }

  /** PDF de un comprobante (confirmación y "Mis entradas" usan este mismo método). */
  async generarComprobante(c: Comprobante) {
    if (!c.qrToken) throw new Error('La compra no tiene código QR.');
    await this.generar({
      pelicula: c.pelicula || 'Función CineApp',
      sala: c.sala || 'Sala',
      fechaHora: c.fechaHora,
      butacas: c.butacas.map((b) => nombreButaca(b)),
      productos: (c.productos || []).map((p) => `${p.cantidad}x ${p.nombre}${p.contenido ? ` (${p.contenido})` : ''}`),
      qrToken: c.qrToken,
      codigoManual: c.codigoManual ?? undefined,
      total: c.total,
      restriccionEdad: c.restriccionEdad,
    });
  }

  async generar(datos: DatosEntradaPdf) {
    const docDefinition = await this.definicion(datos);
    pdfMake.createPdf(docDefinition).download(`entrada-${datos.pelicula.replace(/\s+/g, '_')}.pdf`);
  }
}
