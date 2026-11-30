import { Component, ElementRef, afterNextRender, computed, inject, Injector, signal, viewChild } from '@angular/core';
import { Router } from '@angular/router';
import { NotificacionesService } from '../../services/notificaciones.service';
import { AlertasEstrenoService } from '../../services/alertas-estreno.service';
import { PwaService } from '../../services/pwa.service';
import { EstadoSinConexionComponent } from '../estado-sin-conexion/estado-sin-conexion.component';
import { Notificacion, horaRelativa, iconoNotificacion, destinoNotificacion } from '../../utils/notificaciones';

let contador = 0;

/**
 * Campana única del navbar: notificaciones de la tabla `notificaciones` (en vivo por Realtime) y las
 * alertas de preventa abierta (alertas_estreno), que antes tenían su propia campana.
 * Solo se muestra con sesión (la incluye app.html dentro del bloque del usuario).
 */
@Component({
  selector: 'app-campana-notificaciones',
  standalone: true,
  imports: [EstadoSinConexionComponent],
  templateUrl: './campana-notificaciones.component.html',
  styleUrl: './campana-notificaciones.component.scss',
  host: {
    '(document:click)': 'clickAfuera($event)',
    '(document:keydown.escape)': 'cerrar(true)',
  },
})
export class CampanaNotificacionesComponent {
  protected notif = inject(NotificacionesService);
  protected alertas = inject(AlertasEstrenoService);
  protected pwa = inject(PwaService);
  private router = inject(Router);
  private host = inject(ElementRef<HTMLElement>);
  private injector = inject(Injector);
  private boton = viewChild<ElementRef<HTMLButtonElement>>('boton');
  private panel = viewChild<ElementRef<HTMLElement>>('panel');

  readonly idPanel = `panel-notificaciones-${++contador}`;
  abierto = signal(false);
  /** Se recalcula al abrir el panel para que "hace X min" no quede viejo. */
  ahora = signal(new Date());

  /** No leídas + alertas de preventa abierta detectadas en esta sesión. */
  total = computed(() => this.notif.noLeidas() + this.alertas.alertasAbiertas().length);
  etiqueta = computed(() => {
    const n = this.total();
    return n === 0 ? 'Notificaciones' : `Notificaciones, ${n} sin leer`;
  });

  readonly horaRelativa = horaRelativa;
  readonly iconoNotificacion = iconoNotificacion;

  alternar(): void {
    if (this.abierto()) {
      this.cerrar(true);
      return;
    }
    this.ahora.set(new Date());
    this.abierto.set(true);
    // Sin conexión o con error, al abrir se reintenta la carga
    if (['sin_conexion', 'error'].includes(this.notif.estado()) && this.pwa.estaConectado()) this.notif.cargar();
    afterNextRender(() => this.panel()?.nativeElement.focus(), { injector: this.injector });
  }

  cerrar(devolverFoco = false): void {
    if (!this.abierto()) return;
    this.abierto.set(false);
    if (devolverFoco) this.boton()?.nativeElement.focus();
  }

  clickAfuera(ev: MouseEvent): void {
    if (this.abierto() && !this.host.nativeElement.contains(ev.target as Node)) this.cerrar();
  }

  async abrirNotificacion(n: Notificacion): Promise<void> {
    this.cerrar();
    await this.notif.marcarLeida(n);
    const url = destinoNotificacion(n);
    if (url) this.router.navigateByUrl(url);
  }

  verPreventa(): void {
    this.cerrar();
    this.alertas.modalAlertaAbierto.set(true);
  }
}
