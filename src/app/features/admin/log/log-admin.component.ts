import { Component, OnInit, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AdminService, LogActividadItem } from '../../../core/services/admin.service';
import { FechaLocalPipe } from '../../../core/pipes/fecha-local.pipe';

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
  logs = signal<LogActividadItem[]>([]);
  totalRegistros = signal(0);

  // Paginación
  paginaActual = signal(1);
  registrosPorPagina = 15;
  totalPaginas = computed(() =>
    Math.max(1, Math.ceil(this.totalRegistros() / this.registrosPorPagina))
  );

  // Filtros
  filtroEntidad = signal<string>('');
  filtroAccion = signal<string>('');

  // Modal para ver JSON Detalle
  modalDetalleAbierto = signal(false);
  logSeleccionado = signal<LogActividadItem | null>(null);

  entidadesDisponibles = ['peliculas', 'funciones', 'compras', 'cupones', 'productos', 'usuarios', 'qr'];
  accionesDisponibles = ['CREAR', 'MODIFICAR', 'ELIMINAR', 'VALIDAR', 'LOGIN'];

  async ngOnInit(): Promise<void> {
    await this.cargarLogs();
  }

  async cargarLogs(): Promise<void> {
    this.cargando.set(true);
    try {
      const offset = (this.paginaActual() - 1) * this.registrosPorPagina;
      const res = await this.adminService.obtenerLogActividad({
        entidad: this.filtroEntidad() || undefined,
        accion: this.filtroAccion() || undefined,
        limite: this.registrosPorPagina,
        offset,
      });

      this.logs.set(res.datos);
      this.totalRegistros.set(res.total);
    } catch (err) {
      console.error('Error al cargar log de actividad:', err);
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
