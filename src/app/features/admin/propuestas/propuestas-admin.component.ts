import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { PropuestasService, PropuestaAdmin, PropuestaParaPelicula } from '../../../core/services/propuestas.service';
import { ToastService } from '../../../core/services/toast.service';
import { mensajeErrorAdmin } from '../../../core/utils/mensaje-error';
import { FechaLocalPipe } from '../../../core/pipes/fecha-local.pipe';
import { DialogoConfirmacionComponent } from '../../../core/componentes/dialogo-confirmacion/dialogo-confirmacion.component';
import { ETIQUETA_ESTADO_PROPUESTA, EstadoPropuesta, ordenarPropuestas } from '../../../core/utils/propuestas';

type Filtro = 'todas' | EstadoPropuesta;

/** Panel → Propuestas: los clientes proponen películas; el admin acepta (y crea la película) o rechaza. */
@Component({
  selector: 'app-propuestas-admin',
  standalone: true,
  imports: [FormsModule, FechaLocalPipe, DialogoConfirmacionComponent],
  templateUrl: './propuestas-admin.component.html',
  styleUrl: './propuestas-admin.component.scss',
})
export class PropuestasAdminComponent implements OnInit {
  private propuestasService = inject(PropuestasService);
  private toast = inject(ToastService);
  private router = inject(Router);

  readonly etiquetaEstado = ETIQUETA_ESTADO_PROPUESTA;

  cargando = signal(true);
  error = signal<string | null>(null);
  procesandoId = signal<string | null>(null);
  propuestas = signal<PropuestaAdmin[]>([]);
  filtro = signal<Filtro>('todas');

  visibles = computed(() => {
    const f = this.filtro();
    const lista = ordenarPropuestas(this.propuestas());
    return f === 'todas' ? lista : lista.filter((p) => p.estado === f);
  });
  cantidad = computed(() => {
    const l = this.propuestas();
    return {
      todas: l.length,
      pendiente: l.filter((p) => p.estado === 'pendiente').length,
      aceptada: l.filter((p) => p.estado === 'aceptada').length,
      rechazada: l.filter((p) => p.estado === 'rechazada').length,
    };
  });
  readonly filtros: { id: Filtro; etiqueta: string }[] = [
    { id: 'todas', etiqueta: 'Todas' },
    { id: 'pendiente', etiqueta: 'Pendientes' },
    { id: 'aceptada', etiqueta: 'Aceptadas' },
    { id: 'rechazada', etiqueta: 'Rechazadas' },
  ];

  aRechazar = signal<PropuestaAdmin | null>(null);
  motivoRechazo = '';

  async ngOnInit(): Promise<void> {
    await this.cargar();
  }

  async cargar(): Promise<void> {
    this.cargando.set(true);
    this.error.set(null);
    try {
      this.propuestas.set(await this.propuestasService.listarTodas());
    } catch (e: any) {
      console.error('Error al cargar propuestas:', e);
      this.error.set(mensajeErrorAdmin(e, 'cargar las propuestas'));
    } finally {
      this.cargando.set(false);
    }
  }

  autor(p: PropuestaAdmin): string {
    const nombre = [p.autor?.nombre, p.autor?.apellido].filter(Boolean).join(' ');
    return nombre || 'Cliente';
  }

  /** Acepta (resolver_propuesta) y abre Crear película con los datos precargados. */
  async aceptar(p: PropuestaAdmin): Promise<void> {
    if (this.procesandoId()) return;
    this.procesandoId.set(p.id);
    try {
      await this.propuestasService.resolver(p.id, 'aceptada');
      this.toast.exito(`Aceptaste "${p.titulo}". Le avisamos al cliente. Completá los datos de la película.`);
      this.irACrearPelicula(p);
    } catch (e: any) {
      console.error('Error al aceptar la propuesta:', e);
      this.toast.error(mensajeErrorAdmin(e, 'aceptar la propuesta'));
      await this.cargar();
    } finally {
      this.procesandoId.set(null);
    }
  }

  /** Para aceptadas sin película: vuelve a abrir Crear película sin resolver de nuevo. */
  irACrearPelicula(p: PropuestaAdmin): void {
    const propuesta: PropuestaParaPelicula = { id: p.id, titulo: p.titulo, descripcion: p.descripcion };
    this.router.navigate(['/admin/peliculas'], { state: { propuesta } });
  }

  pedirRechazo(p: PropuestaAdmin): void {
    this.motivoRechazo = '';
    this.aRechazar.set(p);
  }

  async confirmarRechazo(): Promise<void> {
    const p = this.aRechazar();
    if (!p || this.procesandoId()) return;
    this.procesandoId.set(p.id);
    try {
      await this.propuestasService.resolver(p.id, 'rechazada', this.motivoRechazo);
      this.aRechazar.set(null);
      this.toast.exito(`Rechazaste "${p.titulo}". Le avisamos al cliente.`);
      await this.cargar();
    } catch (e: any) {
      console.error('Error al rechazar la propuesta:', e);
      this.toast.error(mensajeErrorAdmin(e, 'rechazar la propuesta'));
    } finally {
      this.procesandoId.set(null);
    }
  }
}
