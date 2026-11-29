import {
  Component,
  OnInit,
  OnDestroy,
  inject,
  signal,
  PLATFORM_ID,
} from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import {
  EmpleadoService,
  ModoValidacion,
  ResultadoValidacionQR,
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
})
export class EmpleadoComponent implements OnInit, OnDestroy {
  protected empleadoService = inject(EmpleadoService);
  protected auth = inject(AutenticacionService);
  private platformId = inject(PLATFORM_ID);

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

  async onQrDetectado(codigo: string): Promise<void> {
    if (this.cargandoValidacion() || this.resultadoActivo()) return;

    this.cargandoValidacion.set(true);

    // Reproducir feedback háptico si el celular lo soporta
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate([100, 50, 100]);
    }

    try {
      const res = await this.empleadoService.validarQR(codigo, this.modo());
      this.resultadoActivo.set(res);
    } finally {
      this.cargandoValidacion.set(false);
    }
  }

  async validarManual(): Promise<void> {
    const cod = this.codigoManual().trim();
    if (!cod || this.cargandoValidacion()) return;

    this.cargandoValidacion.set(true);
    try {
      const res = await this.empleadoService.validarQR(cod, this.modo());
      this.resultadoActivo.set(res);
      this.codigoManual.set('');
    } finally {
      this.cargandoValidacion.set(false);
    }
  }

  cerrarResultado(): void {
    this.resultadoActivo.set(null);
  }
}
