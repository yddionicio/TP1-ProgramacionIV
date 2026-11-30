import { Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import * as QRCode from 'qrcode';
import { CompraService } from '../../../../core/services/compra.service';
import { EntradaPdfService } from '../../../../core/services/entrada-pdf.service';
import { AutenticacionService } from '../../../../core/services/auth.service';
import { ToastService } from '../../../../core/services/toast.service';
import { FechaLocalPipe } from '../../../../core/pipes/fecha-local.pipe';
import { PrecioArsPipe } from '../../../../core/pipes/precio-ars.pipe';
import { DialogoConfirmacionComponent } from '../../../../core/componentes/dialogo-confirmacion/dialogo-confirmacion.component';
import { Comprobante, nombreButaca } from '../../../../core/utils/comprobante';
import { canceladaPorCine, creditoDeCancelacion, insigniaCompra } from '../../../../core/utils/cancelacion';

export type FiltroEntradas = 'proximas' | 'pasadas' | 'canceladas';

/** Plazo mínimo para cancelar (RF-25). La base lo vuelve a validar en cancelar_compra. */
const HORAS_MINIMAS_CANCELACION = 2;

/**
 * "Mis entradas": compras del usuario autenticado con QR, código manual, PDF y cancelación.
 * Los plazos se calculan con la hora del servidor (hora_servidor), no con el reloj del navegador.
 */
@Component({
  selector: 'app-mis-entradas',
  standalone: true,
  imports: [RouterLink, FechaLocalPipe, PrecioArsPipe, DialogoConfirmacionComponent],
  templateUrl: './mis-entradas.component.html',
  styleUrl: './mis-entradas.component.scss',
})
export class MisEntradasComponent {
  private compraService = inject(CompraService);
  private pdfService = inject(EntradaPdfService);
  private auth = inject(AutenticacionService);
  private toast = inject(ToastService);

  compras = input.required<Comprobante[]>();
  /** Hora del servidor (ms) al momento de cargar las compras. */
  ahoraServidor = input.required<number>();
  cargando = input<boolean>(false);
  error = input<string | null>(null);
  /** Pide al perfil que vuelva a cargar las compras (después de cancelar o al reintentar). */
  recargar = output<void>();

  readonly nombreButaca = nombreButaca;
  readonly canceladaPorCine = canceladaPorCine;
  /** Lo que acreditó cancelar_funcion: total + crédito usado en esa compra. */
  creditoAcreditado(c: Comprobante): number {
    return creditoDeCancelacion({ total: c.total, credito_usado: c.creditoUsado });
  }

  /** Insignia según estado y quién canceló ("Cancelada por el cine" vs "Cancelada"). */
  insignia(c: Comprobante) {
    return insigniaCompra({ estado: c.estado, canceladaPor: c.canceladaPor, usada: c.usada, pasada: this.filtro() === 'pasadas' });
  }
  filtro = signal<FiltroEntradas>('proximas');
  qrs = signal<Map<string, string>>(new Map());
  descargandoPdfId = signal<string | null>(null);
  compraACancelar = signal<Comprobante | null>(null);
  cancelando = signal(false);

  private inicio = (c: Comprobante) => new Date(c.fechaHora).getTime();

  proximas = computed(() =>
    this.compras()
      .filter((c) => c.estado === 'confirmada' && this.inicio(c) > this.ahoraServidor())
      .sort((a, b) => this.inicio(a) - this.inicio(b))
  );
  pasadas = computed(() =>
    this.compras()
      .filter((c) => c.estado === 'confirmada' && this.inicio(c) <= this.ahoraServidor())
      .sort((a, b) => this.inicio(b) - this.inicio(a))
  );
  canceladas = computed(() =>
    this.compras()
      .filter((c) => c.estado === 'cancelada')
      .sort((a, b) => this.inicio(b) - this.inicio(a))
  );
  visibles = computed(() =>
    this.filtro() === 'proximas' ? this.proximas() : this.filtro() === 'pasadas' ? this.pasadas() : this.canceladas()
  );

  readonly filtros: { id: FiltroEntradas; etiqueta: string }[] = [
    { id: 'proximas', etiqueta: 'Próximas' },
    { id: 'pasadas', etiqueta: 'Pasadas' },
    { id: 'canceladas', etiqueta: 'Canceladas' },
  ];

  cantidad(f: FiltroEntradas): number {
    return f === 'proximas' ? this.proximas().length : f === 'pasadas' ? this.pasadas().length : this.canceladas().length;
  }

  constructor() {
    // QR de las compras confirmadas (las canceladas ya no tienen un QR válido)
    effect(() => {
      const pendientes = this.compras().filter((c) => c.estado === 'confirmada' && c.qrToken && !this.qrs().has(c.id));
      if (pendientes.length === 0) return;
      Promise.all(
        pendientes.map(async (c) => [c.id, await QRCode.toDataURL(c.qrToken!, { width: 160, margin: 1 })] as const)
      )
        .then((pares) => this.qrs.update((m) => new Map([...m, ...pares])))
        .catch((e) => console.warn('No se pudo generar un QR:', e));
    });
  }

  /** Motivo por el que no se puede cancelar, o null si se puede (según la hora del servidor). */
  motivoNoCancelable(c: Comprobante): string | null {
    if (c.estado !== 'confirmada') return null;
    if (c.usada) return 'Ya no se puede cancelar: la entrada ya se usó en el ingreso.';
    const faltanMs = this.inicio(c) - this.ahoraServidor();
    if (faltanMs <= 0) return null;
    if (faltanMs < HORAS_MINIMAS_CANCELACION * 3600_000)
      return `Ya no se puede cancelar: faltan menos de ${HORAS_MINIMAS_CANCELACION} horas para la función.`;
    return null;
  }

  puedeCancelar(c: Comprobante): boolean {
    return (
      c.estado === 'confirmada' &&
      !c.usada &&
      this.inicio(c) - this.ahoraServidor() >= HORAS_MINIMAS_CANCELACION * 3600_000
    );
  }

  async descargarPdf(c: Comprobante): Promise<void> {
    this.descargandoPdfId.set(c.id);
    try {
      await this.pdfService.generarComprobante(c);
      this.toast.exito('Descargamos tu entrada en PDF.');
    } catch (e) {
      console.error('Error al generar el PDF desde Mis entradas:', e);
      this.toast.error('No pudimos generar el comprobante PDF. Probá de nuevo.');
    } finally {
      this.descargandoPdfId.set(null);
    }
  }

  async confirmarCancelacion(): Promise<void> {
    const c = this.compraACancelar();
    if (!c) return;
    this.cancelando.set(true);
    try {
      const credito = await this.compraService.cancelarCompra(c.id);
      this.compraACancelar.set(null);
      const monto = new Intl.NumberFormat('es-AR', {
        style: 'currency',
        currency: 'ARS',
        minimumFractionDigits: 0,
        maximumFractionDigits: 2,
      }).format(credito);
      this.toast.exito(`Cancelamos tu compra (${c.pelicula}). Te acreditamos ${monto} de crédito para tu próxima compra.`);
      await this.auth.refrescarPerfil(); // saldo de crédito y puntos en el navbar y el perfil
      this.filtro.set('canceladas');
      this.recargar.emit();
    } catch (e: any) {
      console.error('cancelar_compra rechazó la cancelación:', e);
      this.compraACancelar.set(null);
      this.toast.error(e?.message ? `No pudimos cancelar la compra: ${e.message}` : 'No pudimos cancelar la compra. Probá de nuevo.');
      this.recargar.emit();
    } finally {
      this.cancelando.set(false);
    }
  }
}
