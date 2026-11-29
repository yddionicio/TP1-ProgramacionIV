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

/** Datos del comprobante, iguales para el usuario registrado y para el invitado. */
export interface ComprobanteVista {
  id: string;
  estado: string;
  total: number;
  descuento: number;
  cuponAplicado: string | null;
  creditoUsado: number;
  puntosCanjeados: number;
  codigoManual: string | null;
  qrToken: string | null;
  pelicula: string;
  sala: string;
  fechaHora: string;
  restriccionEdad: number | null;
  butacas: { fila: string; numero: number; tipo: string }[];
  /** null = no se conocen (invitado que abrió la confirmación en otra pestaña). */
  productos: { nombre: string; cantidad: number }[] | null;
  esInvitado: boolean;
}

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
  protected auth = inject(AutenticacionService);

  cargando = signal(true);
  compra = signal<ComprobanteVista | null>(null);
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
      const vista = usuario
        ? await this.cargarCompraDeUsuario(compraId, usuario.id)
        : await this.cargarCompraDeInvitado(compraId);

      if (!vista) {
        this.errorCarga.set(
          usuario
            ? 'No encontramos esta compra en tu cuenta.'
            : 'No encontramos esta compra. Si la hiciste con tu cuenta, iniciá sesión para verla.'
        );
        return;
      }
      this.compra.set(vista);
      if (vista.qrToken) {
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
  private async cargarCompraDeUsuario(compraId: string, usuarioId: string): Promise<ComprobanteVista | null> {
    const c: any = await this.compraService.obtenerCompraPorId(compraId, usuarioId);
    if (!c) return null;
    return {
      ...this.datosComunes(c),
      pelicula: c.funciones?.peliculas?.nombre || '',
      sala: c.funciones?.salas?.nombre || '',
      fechaHora: c.funciones?.fecha_hora || '',
      restriccionEdad: c.funciones?.peliculas?.restriccion_edad ?? null,
      butacas: (c.entradas || []).map((e: any) => e.butacas).filter(Boolean),
      productos: (c.compra_productos || []).map((cp: any) => ({
        nombre: cp.productos?.nombre || cp.combos?.nombre || 'Producto',
        cantidad: cp.cantidad,
      })),
      esInvitado: false,
    };
  }

  /**
   * Invitado: el comprobante sale de obtener_comprobante_invitado (solo compras sin usuario).
   * Las butacas se leen de `entradas` (pública), la función de `funciones` y los productos de lo
   * que guardó el checkout en esta pestaña. Al recargar se vuelve a pedir con el id de la URL.
   */
  private async cargarCompraDeInvitado(compraId: string): Promise<ComprobanteVista | null> {
    const c = await this.compraService.obtenerComprobanteInvitado(compraId);
    if (!c) return null;
    const [funcion, entradas] = await Promise.all([
      this.funcionesService.obtenerPorId(c.funcion_id),
      this.compraService.listarButacasDeCompra(compraId),
    ]);
    const f: any = funcion;
    return {
      ...this.datosComunes(c),
      pelicula: f?.peliculas?.nombre || '',
      sala: f?.salas?.nombre || '',
      fechaHora: f?.fecha_hora || '',
      restriccionEdad: f?.peliculas?.restriccion_edad ?? null,
      butacas: entradas.map((e: any) => e.butacas).filter(Boolean),
      productos: this.estadoCompra.leerProductosInvitado(compraId),
      esInvitado: true,
    };
  }

  private datosComunes(c: any) {
    return {
      id: c.id,
      estado: c.estado,
      total: Number(c.total) || 0,
      descuento: Number(c.descuento) || 0,
      cuponAplicado: c.cupon_aplicado ?? null,
      creditoUsado: Number(c.credito_usado) || 0,
      puntosCanjeados: Number(c.puntos_canjeados) || 0,
      codigoManual: c.codigo_manual ?? null,
      qrToken: c.qr_token ?? null,
    };
  }

  nombreButaca(b: { fila: string; numero: number; tipo: string }): string {
    return `Fila ${b.fila}-${b.numero}${b.tipo === 'vip' ? ' (VIP)' : b.tipo === 'accesible' ? ' (accesible)' : ''}`;
  }

  async descargarPdf(): Promise<void> {
    const c = this.compra();
    if (!c?.qrToken) return;

    this.generandoPdf.set(true);
    try {
      await this.pdfService.generar({
        pelicula: c.pelicula || 'Función CineApp',
        sala: c.sala || 'Sala',
        fechaHora: c.fechaHora,
        butacas: c.butacas.map((b) => this.nombreButaca(b)),
        productos: (c.productos || []).map((p) => `${p.cantidad}x ${p.nombre}`),
        qrToken: c.qrToken,
        codigoManual: c.codigoManual ?? undefined,
        total: c.total,
        restriccionEdad: c.restriccionEdad,
      });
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
