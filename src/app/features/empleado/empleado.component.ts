import {
  Component,
  ElementRef,
  Injector,
  OnInit,
  OnDestroy,
  afterNextRender,
  inject,
  signal,
  viewChild,
  PLATFORM_ID,
} from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import {
  EmpleadoService,
  ItemEntrega,
  EstadoValidacion,
  ModoValidacion,
  ResultadoValidacionQR,
  normalizarCodigo,
} from '../../core/services/empleado.service';
import { AutenticacionService } from '../../core/services/auth.service';
import { FechaLocalPipe } from '../../core/pipes/fecha-local.pipe';
import { Html5Qrcode } from 'html5-qrcode';

@Component({
  selector: 'app-empleado',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, FechaLocalPipe],
  templateUrl: './empleado.component.html',
  styleUrl: './empleado.component.scss',
  host: { '(document:keydown.escape)': 'cerrarResultado()' },
})
export class EmpleadoComponent implements OnInit, OnDestroy {
  protected empleadoService = inject(EmpleadoService);
  protected auth = inject(AutenticacionService);
  private platformId = inject(PLATFORM_ID);
  private injector = inject(Injector);
  private botonSiguiente = viewChild<ElementRef<HTMLButtonElement>>('botonSiguiente');
  private focoPrevio: HTMLElement | null = null;

  /** Error de formato del código manual (no se consulta a la base). */
  errorFormato = signal<string | null>(null);
  /** Texto que anuncian los lectores de pantalla (región aria-live). */
  anuncio = signal('');

  readonly descripcionModo: Record<ModoValidacion, string> = {
    ingreso: 'Se valida la entrada para ingresar a la sala. Cada QR se usa una sola vez para el ingreso.',
    candy: 'Se entregan los productos del candy de la compra. El mismo QR se usa para el ingreso y, por separado, para el candy.',
  };

  modo = signal<ModoValidacion>('ingreso');
  camaraActiva = signal(false);
  cargandoValidacion = signal(false);
  errorCamara = signal<string | null>(null);

  // Input de código manual
  codigoManual = signal('');

  // Resultado activo a pantalla completa
  resultadoActivo = signal<ResultadoValidacionQR | null>(null);

  // Instancia de html5-qrcode
  private html5QrCode: Html5Qrcode | null = null;
  private escaneando = false;

  ngOnInit(): void {
    if (isPlatformBrowser(this.platformId)) {
      // Iniciar cámara automáticamente si el navegador lo permite
      setTimeout(() => {
        this.iniciarCamara();
      }, 300);
    }
  }

  ngOnDestroy(): void {
    this.detenerCamara();
  }

  cambiarModo(nuevoModo: ModoValidacion): void {
    this.modo.set(nuevoModo);
    this.resultadoActivo.set(null);
    this.errorFormato.set(null);
    this.anuncio.set(nuevoModo === 'ingreso' ? 'Modo ingreso a sala.' : 'Modo candy bar.');
  }

  /** Título del resultado según estado y modo. */
  titulo(r: ResultadoValidacionQR): string {
    const candy = r.modo === 'candy';
    const titulos: Record<EstadoValidacion, string> = {
      valido: candy ? 'Entrega autorizada' : 'Entrada válida',
      ya_usado: candy ? 'Productos ya entregados' : 'Entrada ya usada',
      invalido: 'Código inexistente',
      cancelada: 'Compra cancelada',
      fuera_de_horario: 'Fuera de horario',
      sin_productos: 'Sin productos del candy',
      error: 'Error de conexión',
    };
    return titulos[r.estado] ?? 'Código inexistente';
  }

  /** Explicación cuando validar_qr no trae un mensaje propio. */
  detalle(r: ResultadoValidacionQR): string {
    if (r.mensaje) return r.mensaje;
    const candy = r.modo === 'candy';
    switch (r.estado) {
      case 'valido': return candy ? 'Entregá los productos de la compra.' : 'Puede ingresar a la sala.';
      case 'ya_usado': return candy ? 'Los productos de esta compra ya se entregaron.' : 'Esta entrada ya se usó para ingresar.';
      case 'invalido': return 'No existe ninguna compra con ese código. Revisá que esté bien escrito.';
      case 'cancelada': return 'La compra fue cancelada: el QR ya no es válido.';
      case 'fuera_de_horario': return 'La entrada no es para una función de este horario.';
      case 'sin_productos': return 'Esta compra no incluye productos del candy.';
      case 'error': return 'No se pudo consultar la base. No es un ticket inválido: reintentá.';
    }
  }

  /** "1× Pochoclo grande + 2× Gaseosa chica" (contenido del combo, ya multiplicado por validar_qr). */
  contenidoTexto(p: ItemEntrega): string {
    return (p.contenido ?? []).map((c) => `${c.cantidad}× ${c.nombre}`).join(' + ');
  }

  /** Aviso de edad de la película. */
  avisoEdad(edad: number | null | undefined): string | null {
    if (!edad || edad <= 0) return null;
    return edad >= 18
      ? `Película +${edad}: solo para mayores de ${edad} años.`
      : `Película +${edad}: debe asistir acompañado de un adulto.`;
  }

  private mostrarResultado(res: ResultadoValidacionQR): void {
    this.focoPrevio = document.activeElement as HTMLElement | null;
    this.resultadoActivo.set(res);
    const entrega = res.productos?.length
      ? 'Productos: ' + res.productos.map((p) => EmpleadoService.textoItemHablado(p)).join('; ')
      : res.productosTexto ? 'Productos: ' + res.productosTexto : '';
    const partes = [this.titulo(res), this.detalle(res), res.pelicula, res.sala ? (/^sala\b/i.test(res.sala) ? res.sala : 'Sala ' + res.sala) : '', res.butacas?.length ? 'Butacas ' + res.butacas.join(', ') : '', this.avisoEdad(res.restriccion_edad) ?? '', entrega];
    // Sin punto final en cada parte: el separador ya lo agrega (evita "..")
    this.anuncio.set(partes.filter(Boolean).map((p) => String(p).replace(/\.$/, '')).join('. ') + '.');
    afterNextRender(() => this.botonSiguiente()?.nativeElement.focus(), { injector: this.injector });
  }

  async iniciarCamara(): Promise<void> {
    if (!isPlatformBrowser(this.platformId)) return;

    this.errorCamara.set(null);

    try {
      if (!this.html5QrCode) {
        this.html5QrCode = new Html5Qrcode('qr-reader');
      }

      this.escaneando = true;
      this.camaraActiva.set(true);

      const config = {
        fps: 10,
        qrbox: { width: 240, height: 240 },
        aspectRatio: 1.0,
      };

      await this.html5QrCode.start(
        { facingMode: 'environment' },
        config,
        (decodedText) => {
          this.onQrDetectado(decodedText);
        },
        () => {
          // Frame sin QR (normal en cada ciclo)
        }
      );
    } catch (err: any) {
      console.warn('No se pudo acceder a la cámara:', err);
      this.camaraActiva.set(false);
      this.escaneando = false;
      this.errorCamara.set(
        'No se detectó cámara o se denegó el permiso. Podés ingresar el código manualmente abajo.'
      );
    }
  }

  async detenerCamara(): Promise<void> {
    if (this.html5QrCode && this.escaneando) {
      try {
        await this.html5QrCode.stop();
        this.escaneando = false;
        this.camaraActiva.set(false);
      } catch (err) {
        console.warn('Error al detener cámara:', err);
      }
    }
  }

  async onQrDetectado(contenido: string): Promise<void> {
    if (this.cargandoValidacion() || this.resultadoActivo()) return;
    const codigo = normalizarCodigo(contenido);
    if (!codigo) {
      this.errorFormato.set('El QR escaneado no es de CineApp.');
      this.anuncio.set('El QR escaneado no es de CineApp.');
      return;
    }
    this.errorFormato.set(null);

    this.cargandoValidacion.set(true);

    // Reproducir feedback háptico si el celular lo soporta
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate([100, 50, 100]);
    }

    try {
      this.mostrarResultado(await this.empleadoService.validarQR(codigo, this.modo()));
    } finally {
      this.cargandoValidacion.set(false);
    }
  }

  async validarManual(): Promise<void> {
    if (!this.codigoManual().trim() || this.cargandoValidacion()) return;
    const cod = normalizarCodigo(this.codigoManual());
    if (!cod) {
      // Formato incorrecto: se avisa sin consultar a la base
      const msg = 'Formato incorrecto: ingresá los 8 caracteres del código (números y letras de la A a la F, por ejemplo 0EC5458B) o el contenido completo del QR.';
      this.errorFormato.set(msg);
      this.anuncio.set(msg);
      return;
    }
    this.errorFormato.set(null);

    this.cargandoValidacion.set(true);
    try {
      this.mostrarResultado(await this.empleadoService.validarQR(cod, this.modo()));
      this.codigoManual.set('');
    } finally {
      this.cargandoValidacion.set(false);
    }
  }

  cerrarResultado(): void {
    if (!this.resultadoActivo()) return;
    this.resultadoActivo.set(null);
    this.focoPrevio?.focus();
  }

  /** Etiqueta corta para el historial. */
  etiquetaEstado(r: ResultadoValidacionQR): string {
    return this.titulo(r);
  }
}
