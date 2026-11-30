import { Component, OnDestroy, OnInit, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ListaEsperaService } from '../../../../core/services/lista-espera.service';
import { ToastService } from '../../../../core/services/toast.service';
import { FechaLocalPipe } from '../../../../core/pipes/fecha-local.pipe';
import { esSinConexion } from '../../../../core/utils/red';
import { MiEspera, formatoCuentaRegresiva, horaBA, insigniaEspera, mensajeErrorEspera, msRestantes } from '../../../../core/utils/lista-espera';

/** "Mis esperas": listas de espera del usuario, con cuenta regresiva cuando le toca comprar. */
@Component({
  selector: 'app-mis-esperas',
  standalone: true,
  imports: [RouterLink, FechaLocalPipe],
  templateUrl: './mis-esperas.component.html',
  styleUrl: './mis-esperas.component.scss',
})
export class MisEsperasComponent implements OnInit, OnDestroy {
  usuarioId = input.required<string>();

  private espera = inject(ListaEsperaService);
  private toast = inject(ToastService);

  esperas = signal<MiEspera[]>([]);
  cargando = signal(true);
  error = signal<'sin_conexion' | 'error' | null>(null);
  procesandoId = signal<string | null>(null);
  ahora = signal(Date.now());

  readonly insignia = insigniaEspera;
  readonly horaBA = horaBA;

  private intervalo: ReturnType<typeof setInterval> | null = null;
  private cortarRealtime: (() => void) | null = null;
  private recargando = false;

  /** Hay alguna oferta en curso (para mantener el temporizador). */
  hayOferta = computed(() => this.esperas().some((e) => e.estado === 'notificada'));

  async ngOnInit(): Promise<void> {
    await this.cargar();
    this.cortarRealtime = this.espera.suscribirPropias(this.usuarioId(), () => this.cargar(true));
    this.intervalo = setInterval(() => this.tic(), 1000);
  }

  ngOnDestroy(): void {
    if (this.intervalo) clearInterval(this.intervalo);
    this.intervalo = null;
    this.cortarRealtime?.();
  }

  /** Cada segundo: actualiza la cuenta regresiva y, si una oferta llegó a cero, recarga (la RPC la vence). */
  private tic(): void {
    this.ahora.set(Date.now());
    const vencida = this.esperas().some((e) => e.estado === 'notificada' && e.vence_en && msRestantes(e.vence_en, this.ahora()) === 0);
    if (vencida && !this.recargando) this.cargar(true);
  }

  restante(e: MiEspera): string {
    return formatoCuentaRegresiva(msRestantes(e.vence_en, this.ahora()));
  }

  async cargar(silencioso = false): Promise<void> {
    if (this.recargando) return;
    this.recargando = true;
    if (!silencioso) this.cargando.set(true);
    try {
      this.esperas.set(await this.espera.misListas());
      this.error.set(null);
    } catch (e) {
      console.error('No se pudieron cargar tus listas de espera:', e);
      if (!silencioso) this.error.set(esSinConexion(e) ? 'sin_conexion' : 'error');
    } finally {
      this.cargando.set(false);
      this.recargando = false;
    }
  }

  async salir(e: MiEspera, rechazar = false): Promise<void> {
    if (this.procesandoId()) return;
    this.procesandoId.set(e.id);
    try {
      await this.espera.salir(e.funcion_id);
      this.toast.info(rechazar ? 'Rechazaste la oferta: las butacas pasan a la siguiente persona.' : 'Saliste de la lista de espera.');
    } catch (err: any) {
      this.toast.error(mensajeErrorEspera(err));
    } finally {
      this.procesandoId.set(null);
      await this.cargar(true);
    }
  }
}
