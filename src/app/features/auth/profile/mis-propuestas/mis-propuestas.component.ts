import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { PropuestasService } from '../../../../core/services/propuestas.service';
import { ToastService } from '../../../../core/services/toast.service';
import { FechaLocalPipe } from '../../../../core/pipes/fecha-local.pipe';
import { esSinConexion } from '../../../../core/utils/red';
import {
  ETIQUETA_ESTADO_PROPUESTA,
  LIMITES_PROPUESTA,
  Propuesta,
  largoRecortado,
  mensajeErrorCampo,
  mensajeErrorPropuesta,
} from '../../../../core/utils/propuestas';

/** "Mis propuestas": el cliente propone películas (una pendiente a la vez) y ve el historial. */
@Component({
  selector: 'app-mis-propuestas',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, FechaLocalPipe],
  templateUrl: './mis-propuestas.component.html',
  styleUrl: './mis-propuestas.component.scss',
})
export class MisPropuestasComponent implements OnInit {
  usuarioId = input.required<string>();

  private propuestasService = inject(PropuestasService);
  private toast = inject(ToastService);
  private fb = inject(FormBuilder);

  readonly limites = LIMITES_PROPUESTA;
  readonly etiquetaEstado = ETIQUETA_ESTADO_PROPUESTA;

  propuestas = signal<Propuesta[]>([]);
  cargando = signal(true);
  errorCarga = signal<'sin_conexion' | 'error' | null>(null);
  enviando = signal(false);
  enviado = signal(false);

  pendiente = computed(() => this.propuestas().find((p) => p.estado === 'pendiente') ?? null);

  form = this.fb.nonNullable.group({
    titulo: ['', largoRecortado(LIMITES_PROPUESTA.titulo.min, LIMITES_PROPUESTA.titulo.max)],
    descripcion: ['', largoRecortado(LIMITES_PROPUESTA.descripcion.min, LIMITES_PROPUESTA.descripcion.max)],
    motivo: ['', largoRecortado(LIMITES_PROPUESTA.motivo.min, LIMITES_PROPUESTA.motivo.max)],
  });
  /** Valores en vivo para los contadores de caracteres. */
  private valores = toSignal(this.form.valueChanges, { initialValue: this.form.getRawValue() });
  largo = computed(() => {
    const v = this.valores();
    return { titulo: (v.titulo ?? '').length, descripcion: (v.descripcion ?? '').length, motivo: (v.motivo ?? '').length };
  });

  async ngOnInit(): Promise<void> {
    await this.cargar();
  }

  async cargar(): Promise<void> {
    this.cargando.set(true);
    this.errorCarga.set(null);
    try {
      this.propuestas.set(await this.propuestasService.misPropuestas(this.usuarioId()));
    } catch (e) {
      console.error('No se pudieron cargar las propuestas:', e);
      this.errorCarga.set(esSinConexion(e) ? 'sin_conexion' : 'error');
    } finally {
      this.cargando.set(false);
      this.actualizarHabilitado();
    }
  }

  /** Con una propuesta pendiente el formulario queda deshabilitado. */
  private actualizarHabilitado(): void {
    if (this.pendiente() || this.errorCarga()) this.form.disable();
    else this.form.enable();
  }

  error(campo: 'titulo' | 'descripcion' | 'motivo', nombre: string): string | null {
    const c = this.form.controls[campo];
    return c.touched || c.dirty ? mensajeErrorCampo(c.errors, nombre) : null;
  }

  async enviar(): Promise<void> {
    if (this.pendiente() || this.enviando()) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.enviando.set(true);
    try {
      await this.propuestasService.enviar(this.form.getRawValue());
      this.form.reset();
      this.enviado.set(true);
      this.toast.exito('¡Gracias! Enviamos tu propuesta al cine.');
      await this.cargar();
    } catch (e: any) {
      console.error('No se pudo enviar la propuesta:', e);
      this.toast.error(esSinConexion(e) ? 'Sin conexión: no pudimos enviar la propuesta.' : mensajeErrorPropuesta(e));
      // Si la base dijo que ya hay una pendiente (por ejemplo, desde otra pestaña), recargar para mostrarla
      if (e?.code === '23505') await this.cargar();
    } finally {
      this.enviando.set(false);
    }
  }
}
