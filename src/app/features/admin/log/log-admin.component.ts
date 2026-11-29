import { Component, OnInit, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AdminService, LogActividadItem } from '../../../core/services/admin.service';
import { FechaLocalPipe } from '../../../core/pipes/fecha-local.pipe';

export type FiltroFecha = 'todo' | 'hoy' | '7d' | '30d';

/** Nombres legibles de las acciones que registra la base. */
const ETIQUETAS_ACCION: Record<string, string> = {
  insert: 'Alta',
  update: 'Modificación',
  delete: 'Baja',
  compra: 'Compra',
  cancelar_compra: 'Cancelación de compra',
  validar_ingreso: 'Validación de ingreso',
  validar_candy: 'Entrega de candy',
  cambio_rol: 'Cambio de rol',
};

const ETIQUETAS_ENTIDAD: Record<string, string> = {
  compras: 'Compras',
  funciones: 'Funciones',
  peliculas: 'Películas',
  cupones: 'Cupones',
  configuracion: 'Configuración',
  usuarios: 'Usuarios',
  productos: 'Productos',
  combos: 'Combos',
  recompensas: 'Recompensas',
  butacas: 'Butacas',
  salas: 'Salas',
};

@Component({
  selector: 'app-log-admin',
  standalone: true,
  imports: [CommonModule, FormsModule, FechaLocalPipe],
  templateUrl: './log-admin.component.html',
  styleUrl: './log-admin.component.scss',
})
export class LogAdminComponent implements OnInit {
  private adminService = inject(AdminService);

  cargando = signal(true);
  error = signal<string | null>(null);
  logs = signal<LogActividadItem[]>([]);
  totalRegistros = signal(0);

  // Paginación
  paginaActual = signal(1);
  registrosPorPagina = 15;
  totalPaginas = computed(() => Math.max(1, Math.ceil(this.totalRegistros() / this.registrosPorPagina)));

  // Filtros: los valores de acción y entidad salen del propio log (no de una lista fija)
  filtroEntidad = signal<string>('');
  filtroAccion = signal<string>('');
  filtroFecha = signal<FiltroFecha>('todo');
  entidadesDisponibles = signal<string[]>([]);
  accionesDisponibles = signal<string[]>([]);
  readonly opcionesFecha: { id: FiltroFecha; etiqueta: string }[] = [
    { id: 'hoy', etiqueta: 'Hoy' },
    { id: '7d', etiqueta: 'Últimos 7 días' },
    { id: '30d', etiqueta: 'Últimos 30 días' },
    { id: 'todo', etiqueta: 'Todo' },
  ];
  hayFiltros = computed(() => !!this.filtroEntidad() || !!this.filtroAccion() || this.filtroFecha() !== 'todo');

  // Modal para ver el detalle
  modalDetalleAbierto = signal(false);
  logSeleccionado = signal<LogActividadItem | null>(null);

  async ngOnInit(): Promise<void> {
    await Promise.all([this.cargarValores(), this.cargarLogs()]);
  }

  etiquetaAccion(a: string): string {
    return ETIQUETAS_ACCION[a] ?? a;
  }

  etiquetaEntidad(e: string): string {
    return ETIQUETAS_ENTIDAD[e] ?? e;
  }

  /** Inicio del período elegido en hora de Buenos Aires (UTC-3), en ISO. */
  private desde(): string | undefined {
    const f = this.filtroFecha();
    if (f === 'todo') return undefined;
    const hoyBA = new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Argentina/Buenos_Aires' });
    const inicioHoy = new Date(`${hoyBA}T00:00:00-03:00`);
    const dias = f === 'hoy' ? 0 : f === '7d' ? 6 : 29;
    return new Date(inicioHoy.getTime() - dias * 86_400_000).toISOString();
  }

  async cargarValores(): Promise<void> {
    try {
      const v = await this.adminService.listarValoresLog();
      this.accionesDisponibles.set(v.acciones);
      this.entidadesDisponibles.set(v.entidades);
    } catch (e) {
      console.warn('No se pudieron cargar los valores de los filtros del log:', e);
    }
  }

  async cargarLogs(): Promise<void> {
    this.cargando.set(true);
    this.error.set(null);
    try {
      const offset = (this.paginaActual() - 1) * this.registrosPorPagina;
      const res = await this.adminService.obtenerLogActividad({
        entidad: this.filtroEntidad() || undefined,
        accion: this.filtroAccion() || undefined,
        desde: this.desde(),
        limite: this.registrosPorPagina,
        offset,
      });
      this.logs.set(res.datos);
      this.totalRegistros.set(res.total);
    } catch (err: any) {
      console.error('Error al cargar log de actividad:', err);
      this.error.set(err?.message ? `No pudimos cargar el log: ${err.message}` : 'No pudimos cargar el log.');
    } finally {
      this.cargando.set(false);
    }
  }

  async cambiarPagina(delta: number): Promise<void> {
    const nuevaPagina = this.paginaActual() + delta;
    if (nuevaPagina >= 1 && nuevaPagina <= this.totalPaginas()) {
      this.paginaActual.set(nuevaPagina);
      await this.cargarLogs();
    }
  }

  async aplicarFiltro(): Promise<void> {
    this.paginaActual.set(1);
    await this.cargarLogs();
  }

  async elegirFecha(f: FiltroFecha): Promise<void> {
    this.filtroFecha.set(f);
    await this.aplicarFiltro();
  }

  async limpiarFiltros(): Promise<void> {
    this.filtroEntidad.set('');
    this.filtroAccion.set('');
    this.filtroFecha.set('todo');
    await this.aplicarFiltro();
  }

  verDetalleJson(log: LogActividadItem): void {
    this.logSeleccionado.set(log);
    this.modalDetalleAbierto.set(true);
  }

  cerrarModalDetalle(): void {
    this.modalDetalleAbierto.set(false);
    this.logSeleccionado.set(null);
  }

  formatearJson(obj: any): string {
    if (!obj) return '{}';
    if (typeof obj === 'string') {
      try {
        return JSON.stringify(JSON.parse(obj), null, 2);
      } catch {
        return obj;
      }
    }
    return JSON.stringify(obj, null, 2);
  }
}
