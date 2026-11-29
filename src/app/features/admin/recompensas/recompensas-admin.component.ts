import { Component, OnInit, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RecompensasService, Recompensa } from '../../../core/services/recompensas.service';
import { CandyService } from '../../../core/services/candy.service';

import { DialogoConfirmacionComponent } from '../../../core/componentes/dialogo-confirmacion/dialogo-confirmacion.component';
@Component({
  selector: 'app-recompensas-admin',
  standalone: true,
  imports: [DialogoConfirmacionComponent, CommonModule, FormsModule],
  templateUrl: './recompensas-admin.component.html',
  styleUrl: './recompensas-admin.component.scss',
})
export class RecompensasAdminComponent implements OnInit {
  private recompensasService = inject(RecompensasService);
  private candyService = inject(CandyService);

  cargando = signal(true);
  guardando = signal(false);
  eliminando = signal(false);
  errorMsg = signal<string | null>(null);
  exitoMsg = signal<string | null>(null);

  recompensas = signal<Recompensa[]>([]);
  productosCandy = signal<any[]>([]);

  // Filtro
  filtroTipo = signal<'todos' | 'entrada' | 'producto' | 'activas'>('todos');

  recompensasFiltradas = computed(() => {
    const list = this.recompensas();
    const f = this.filtroTipo();
    if (f === 'entrada') return list.filter(r => r.tipo === 'entrada');
    if (f === 'producto') return list.filter(r => r.tipo === 'producto');
    if (f === 'activas') return list.filter(r => r.activo);
    return list;
  });

  // Modal Crear/Editar
  modalAbierto = signal(false);
  recompensaEnEdicion = signal<Recompensa | null>(null);
  formNombre = '';
  formTipo: 'entrada' | 'producto' = 'entrada';
  formProductoId: string | null = null;
  formPuntosCosto = 200;
  formActivo = true;

  // Confirmación eliminación
  recompensaAEliminar = signal<Recompensa | null>(null);

  async ngOnInit(): Promise<void> {
    await this.cargarDatos();
  }

  async cargarDatos(): Promise<void> {
    this.cargando.set(true);
    this.errorMsg.set(null);
    try {
      const [recs, prods] = await Promise.all([
        this.recompensasService.listarTodasRecompensas(),
        this.candyService.listarProductos(),
      ]);
      this.recompensas.set(recs);
      this.productosCandy.set(prods || []);
    } catch (err: any) {
      this.errorMsg.set(err.message || 'Error al cargar recompensas');
    } finally {
      this.cargando.set(false);
    }
  }

  abrirModalNueva(): void {
    this.recompensaEnEdicion.set(null);
    this.formNombre = '';
    this.formTipo = 'entrada';
    this.formProductoId = null;
    this.formPuntosCosto = 200;
    this.formActivo = true;
    this.errorMsg.set(null);
    this.modalAbierto.set(true);
  }

  abrirModalEditar(rec: Recompensa): void {
    this.recompensaEnEdicion.set(rec);
    this.formNombre = rec.nombre;
    this.formTipo = rec.tipo;
    this.formProductoId = rec.producto_id || null;
    this.formPuntosCosto = rec.puntos_costo;
    this.formActivo = rec.activo;
    this.errorMsg.set(null);
    this.modalAbierto.set(true);
  }

  cerrarModal(): void {
    this.modalAbierto.set(false);
    this.recompensaEnEdicion.set(null);
  }

  async guardar(): Promise<void> {
    if (!this.formNombre.trim()) {
      this.errorMsg.set('El nombre de la recompensa es obligatorio.');
      return;
    }
    if (this.formPuntosCosto <= 0) {
      this.errorMsg.set('El costo en puntos debe ser mayor a 0.');
      return;
    }
    if (this.formTipo === 'producto' && !this.formProductoId) {
      this.errorMsg.set('Debés seleccionar un producto del Candy Bar.');
      return;
    }

    this.guardando.set(true);
    this.errorMsg.set(null);
    try {
      const edicion = this.recompensaEnEdicion();
      await this.recompensasService.guardarRecompensa({
        id: edicion ? edicion.id : undefined,
        nombre: this.formNombre.trim(),
        tipo: this.formTipo,
        producto_id: this.formTipo === 'producto' ? this.formProductoId : null,
        puntos_costo: Number(this.formPuntosCosto),
        activo: this.formActivo,
      });

      this.mostrarExito(edicion ? 'Recompensa actualizada correctamente.' : 'Recompensa creada con éxito.');
      this.cerrarModal();
      await this.cargarDatos();
    } catch (err: any) {
      this.errorMsg.set(err.message || 'Error al guardar recompensa');
    } finally {
      this.guardando.set(false);
    }
  }

  async toggleActivo(rec: Recompensa): Promise<void> {
    try {
      await this.recompensasService.guardarRecompensa({
        id: rec.id,
        nombre: rec.nombre,
        tipo: rec.tipo,
        producto_id: rec.producto_id,
        puntos_costo: rec.puntos_costo,
        activo: !rec.activo,
      });
      await this.cargarDatos();
      this.mostrarExito(`Recompensa "${rec.nombre}" ${!rec.activo ? 'activada' : 'desactivada'}.`);
    } catch (err: any) {
      this.errorMsg.set(err.message || 'Error al cambiar estado.');
    }
  }

  confirmarEliminacion(rec: Recompensa): void {
    this.recompensaAEliminar.set(rec);
  }

  cancelarEliminacion(): void {
    this.recompensaAEliminar.set(null);
  }

  async eliminar(): Promise<void> {
    const rec = this.recompensaAEliminar();
    if (!rec) return;

    this.eliminando.set(true);
    try {
      await this.recompensasService.eliminarRecompensa(rec.id);
      this.mostrarExito(`Recompensa "${rec.nombre}" eliminada.`);
      this.cancelarEliminacion();
      await this.cargarDatos();
    } catch (err: any) {
      this.errorMsg.set(err.message || 'Error al eliminar recompensa.');
    } finally {
      this.eliminando.set(false);
    }
  }

  private mostrarExito(msg: string): void {
    this.exitoMsg.set(msg);
    setTimeout(() => {
      this.exitoMsg.set(null);
    }, 4000);
  }
}
