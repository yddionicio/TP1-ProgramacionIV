import { Component, OnInit, signal, inject, computed } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { CommonModule } from '@angular/common';
import * as QRCode from 'qrcode';
import { CompraService } from '../../../core/services/compra.service';
import { FuncionesService } from '../../../core/services/funciones.service';
import { EntradaPdfService } from '../../../core/services/entrada-pdf.service';
import { AutenticacionService } from '../../../core/services/auth.service';
import { EstadoCompraService } from '../../../core/services/estado-compra.service';
import { ToastService } from '../../../core/services/toast.service';
import { FechaLocalPipe } from '../../../core/pipes/fecha-local.pipe';
import { PrecioArsPipe } from '../../../core/pipes/precio-ars.pipe';
import { Comprobante, comprobanteDesdeCompra, conContenidoCombos, datosDeCompra, nombreButaca } from '../../../core/utils/comprobante';
import { CandyService } from '../../../core/services/candy.service';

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
  private funcionesService = inject(FuncionesService);
  private pdfService = inject(EntradaPdfService);
  private estadoCompra = inject(EstadoCompraService);
  private toast = inject(ToastService);
  private candyService = inject(CandyService);
  protected auth = inject(AutenticacionService);

  cargando = signal(true);
  compra = signal<Comprobante | null>(null);
  qrDataUrl = signal<string | null>(null);
  generandoPdf = signal(false);
  pdfDescargado = signal(false);
  /** Mensaje si no se pudo cargar (sin compra, de otro usuario o error de red). */
  errorCarga = signal<string | null>(null);

  tieneRestriccionEdad = computed(() => (this.compra()?.restriccionEdad ?? 0) > 0);

  async ngOnInit(): Promise<void> {
    const compraId = this.route.snapshot.paramMap.get('compraId');
    if (!compraId) {
      this.errorCarga.set('No pudimos encontrar los datos de esta compra.');
      this.cargando.set(false);
      return;
    }

    try {
      const usuario = await this.auth.esperarPerfil();
      const [leida, contenido] = await Promise.all([
        usuario ? this.cargarCompraDeUsuario(compraId, usuario.id) : this.cargarCompraDeInvitado(compraId),
        this.candyService.contenidoCombos(),
      ]);
      // Contenido de cada combo (combo_productos); si la tabla no existe queda solo el nombre
      const vista = leida ? { ...leida, productos: conContenidoCombos(leida.productos, contenido) } : null;

      if (!vista) {
        this.errorCarga.set(
          usuario
            ? 'No encontramos esta compra en tu cuenta.'
            : 'No encontramos esta compra. Si la hiciste con tu cuenta, iniciá sesión para verla.'
        );
        return;
      }
      this.compra.set(vista);
      // Una compra cancelada no tiene QR válido: no se genera
      if (vista.qrToken && vista.estado !== 'cancelada') {
        this.qrDataUrl.set(await QRCode.toDataURL(vista.qrToken, { width: 220, margin: 1 }));
      }
    } catch (err) {
      console.error('Error al cargar confirmación de compra:', err);
      this.errorCarga.set('No pudimos cargar tu comprobante. Revisá tu conexión y recargá la página.');
    } finally {
      this.cargando.set(false);
    }
  }

  /** Usuario registrado: lee su compra (filtrada por usuario_id) con todas las relaciones. */
  private async cargarCompraDeUsuario(compraId: string, usuarioId: string): Promise<Comprobante | null> {
    const c: any = await this.compraService.obtenerCompraPorId(compraId, usuarioId);
    return c ? comprobanteDesdeCompra(c) : null;
  }

  /**
   * Invitado: el comprobante sale de obtener_comprobante_invitado (solo compras sin usuario).
   * Las butacas se leen de `entradas` (pública), la función de `funciones` y los productos de lo
   * que guardó el checkout en esta pestaña. Al recargar se vuelve a pedir con el id de la URL.
   */
  private async cargarCompraDeInvitado(compraId: string): Promise<Comprobante | null> {
    const c = await this.compraService.obtenerComprobanteInvitado(compraId);
    if (!c) return null;
    const [funcion, entradas] = await Promise.all([
      this.funcionesService.obtenerPorId(c.funcion_id),
      this.compraService.listarButacasDeCompra(compraId),
    ]);
    const f: any = funcion;
    return {
      ...datosDeCompra(c),
      peliculaId: f?.pelicula_id ?? null,
      imagenUrl: f?.peliculas?.imagen_url ?? null,
      duracionMin: f?.peliculas?.duracion_min ?? null,
      usada: entradas.some((e: any) => e.usada === true),
      pelicula: f?.peliculas?.nombre || '',
      sala: f?.salas?.nombre || '',
      fechaHora: f?.fecha_hora || '',
      restriccionEdad: f?.peliculas?.restriccion_edad ?? null,
      butacas: entradas.map((e: any) => e.butacas).filter(Boolean),
      productos: this.estadoCompra.leerProductosInvitado(compraId),
      esInvitado: true,
    };
  }

  readonly nombreButaca = nombreButaca;

  async descargarPdf(): Promise<void> {
    const c = this.compra();
    if (!c?.qrToken) return;

    this.generandoPdf.set(true);
    try {
      await this.pdfService.generarComprobante(c);
      this.pdfDescargado.set(true);
      this.toast.exito('Descargamos tu entrada en PDF.');
    } catch (e) {
      console.error('Error al generar PDF de entrada:', e);
      this.toast.error('No pudimos generar el comprobante PDF. Probá de nuevo.');
    } finally {
      this.generandoPdf.set(false);
    }
  }
}
