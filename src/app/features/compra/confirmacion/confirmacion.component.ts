import { Component, OnInit, signal, inject, computed } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { CommonModule } from '@angular/common';
import { CompraService } from '../../../core/services/compra.service';
import { EntradaPdfService } from '../../../core/services/entrada-pdf.service';
import { AutenticacionService } from '../../../core/services/auth.service';
import { FechaLocalPipe } from '../../../core/pipes/fecha-local.pipe';
import { PrecioArsPipe } from '../../../core/pipes/precio-ars.pipe';

@Component({
  selector: 'app-confirmacion',
  standalone: true,
  imports: [CommonModule, RouterLink, FechaLocalPipe, PrecioArsPipe],
  templateUrl: './confirmacion.component.html',
  styleUrl: './confirmacion.component.scss',
})
export class ConfirmacionComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private compraService = inject(CompraService);
  private pdfService = inject(EntradaPdfService);
  protected auth = inject(AutenticacionService);

  cargando = signal(true);
  compra = signal<any>(null);
  generandoPdf = signal(false);

  esAnonimo = computed(() => !this.auth.usuarioActual());

  async ngOnInit(): Promise<void> {
    const compraId = this.route.snapshot.paramMap.get('compraId');
    if (!compraId) return;

    try {
      const data = await this.compraService.obtenerCompraPorId(compraId);
      this.compra.set(data);
    } catch (err) {
      console.error('Error al cargar confirmación de compra:', err);
    } finally {
      this.cargando.set(false);
    }
  }

  async descargarPdf(): Promise<void> {
    const c = this.compra();
    if (!c) return;

    this.generandoPdf.set(true);
    try {
      const butacasNombres = (c.entradas || []).map(
        (e: any) => `${e.butacas?.fila || ''}${e.butacas?.numero || ''}`
      );

      await this.pdfService.generar({
        pelicula: c.funciones?.peliculas?.nombre || 'Función CineApp',
        sala: c.funciones?.salas?.nombre || 'Sala',
        fechaHora: c.funciones?.fecha_hora || new Date().toISOString(),
        butacas: butacasNombres,
        qrToken: c.qr_token || c.id,
        total: Number(c.total) || 0,
      });
    } catch (e) {
      console.error('Error al generar PDF de entrada:', e);
      alert('Error al generar el comprobante PDF.');
    } finally {
      this.generandoPdf.set(false);
    }
  }
}
