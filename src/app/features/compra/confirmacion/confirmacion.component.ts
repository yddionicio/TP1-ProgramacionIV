import { Component, OnInit, signal, inject, computed } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { CommonModule } from '@angular/common';
import { CompraService } from '../../../core/services/compra.service';
import { EntradaPdfService } from '../../../core/services/entrada-pdf.service';
import { AutenticacionService } from '../../../core/services/auth.service';
import { EstadoCompraService } from '../../../core/services/estado-compra.service';
import { ToastService } from '../../../core/services/toast.service';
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
  private estadoCompra = inject(EstadoCompraService);
  private toast = inject(ToastService);
  protected auth = inject(AutenticacionService);

  cargando = signal(true);
  compra = signal<any>(null);
  generandoPdf = signal(false);

  esAnonimo = computed(() => !this.auth.usuarioActual());
  /** true si el comprobante se armó en el navegador (compra de invitado, sin lectura de la base). */
  esComprobanteLocal = computed(() => !!this.compra()?.esLocal);

  async ngOnInit(): Promise<void> {
    const compraId = this.route.snapshot.paramMap.get('compraId');
    if (!compraId) {
      this.cargando.set(false);
      return;
    }

    try {
      const usuario = await this.auth.esperarPerfil();
      if (usuario) {
        // Solo las compras del usuario autenticado.
        this.compra.set(await this.compraService.obtenerCompraPorId(compraId, usuario.id));
      } else {
        // Invitado: no puede leer `compras`; se usa lo que guardó el checkout.
        this.compra.set(this.estadoCompra.leerComprobanteInvitado(compraId));
      }
    } catch (err) {
      console.error('Error al cargar confirmación de compra:', err);
    } finally {
      this.cargando.set(false);
    }
  }

  async descargarPdf(): Promise<void> {
    const c = this.compra();
    if (!c?.qr_token) return;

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
        qrToken: c.qr_token,
        total: Number(c.total) || 0,
      });
    } catch (e) {
      console.error('Error al generar PDF de entrada:', e);
      this.toast.error('No pudimos generar el comprobante PDF. Probá de nuevo.');
    } finally {
      this.generandoPdf.set(false);
    }
  }
}
