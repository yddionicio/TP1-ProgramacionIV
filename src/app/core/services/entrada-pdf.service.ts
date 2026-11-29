import { Injectable } from '@angular/core';
import * as QRCode from 'qrcode';
import pdfMake from 'pdfmake/build/pdfmake';
import pdfFonts from 'pdfmake/build/vfs_fonts';
(pdfMake as any).vfs = (pdfFonts as any).vfs;

export interface DatosEntradaPdf {
  pelicula: string;
  sala: string;
  fechaHora: string;
  butacas: string[];
  qrToken: string;
  total: number;
  codigoManual?: string;
  productos?: string[];
}

@Injectable({ providedIn: 'root' })
export class EntradaPdfService {
  async generar(datos: DatosEntradaPdf) {
    const qrDataUrl = await QRCode.toDataURL(datos.qrToken, { width: 200, margin: 1 });

    const contenido: any[] = [
      { text: 'CINEAPP • TICKET OFICIAL', style: 'logo' },
      { text: datos.pelicula, style: 'titulo' },
      { text: `${datos.sala} — ${new Date(datos.fechaHora).toLocaleString('es-AR')}`, style: 'sub' },
      { text: `Butacas: ${datos.butacas.join(', ')}`, style: 'destacado' },
    ];

    if (datos.productos && datos.productos.length > 0) {
      contenido.push({ text: `Candy Bar: ${datos.productos.join(', ')}`, style: 'productos' });
    }

    if (datos.codigoManual) {
      contenido.push({ text: `Código Manual de Retiro: ${datos.codigoManual}`, style: 'codigoManual' });
    }

    contenido.push({ text: `Total abonado: $${datos.total.toLocaleString('es-AR')}`, style: 'total', margin: [0, 8, 0, 12] });
    contenido.push({ image: qrDataUrl, width: 160, alignment: 'center' });
    contenido.push({ text: 'Presentá este código QR o el código manual en el control de acceso.', style: 'nota' });

    const docDefinition = {
      content: contenido,
      styles: {
        logo: { fontSize: 18, bold: true, color: '#00B4D8', margin: [0, 0, 0, 8] },
        titulo: { fontSize: 16, bold: true, margin: [0, 0, 0, 4] },
        sub: { fontSize: 11, color: '#555555', margin: [0, 0, 0, 6] },
        destacado: { fontSize: 12, bold: true, margin: [0, 0, 0, 4] },
        productos: { fontSize: 10, italics: true, margin: [0, 0, 0, 4] },
        codigoManual: { fontSize: 12, bold: true, color: '#E63946', margin: [0, 4, 0, 4] },
        total: { fontSize: 12, bold: true },
        nota: { fontSize: 9, italics: true, alignment: 'center', color: '#666666', margin: [0, 10, 0, 0] },
      },
    };

    pdfMake.createPdf(docDefinition as any).download(`entrada-${datos.pelicula.replace(/\s+/g, '_')}.pdf`);
  }
}
