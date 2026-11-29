import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import {
  AdminService,
  ConfiguracionItem,
  CuponItem,
} from '../../../core/services/admin.service';

import { ToastService } from '../../../core/services/toast.service';
import { DialogoConfirmacionComponent } from '../../../core/componentes/dialogo-confirmacion/dialogo-confirmacion.component';
@Component({
  selector: 'app-cupones-admin',
  standalone: true,
  imports: [DialogoConfirmacionComponent, CommonModule, FormsModule],
  templateUrl: './cupones-admin.component.html',
  styleUrl: './cupones-admin.component.scss',
})
export class CuponesAdminComponent implements OnInit {
  private adminService = inject(AdminService);
  private toast = inject(ToastService);

  cargando = signal(true);
  guardandoConfig = signal(false);
  guardandoCupon = signal(false);

  configuraciones = signal<ConfiguracionItem[]>([]);
  cupones = signal<CuponItem[]>([]);

  // Valor editable de recargo VIP
  recargoVipPct = 40;
  mensajeConfigExito = signal<string | null>(null);

  // Modal para Cupón General
  modalCuponAbierto = signal(false);
  cuponEnEdicion = signal<CuponItem | null>(null);
  formCodigo = '';
  formTipo: 'primera_compra' | 'mayores_50' | 'general' = 'general';
  formPorcentaje = 15;
  formActivo = true;

  // Confirmación eliminación
  cuponAEliminar = signal<CuponItem | null>(null);

  async ngOnInit(): Promise<void> {
    await this.cargarTodo();
  }

  async cargarTodo(): Promise<void> {
    this.cargando.set(true);
    try {
      const [configs, cupons] = await Promise.all([
        this.adminService.obtenerConfiguraciones(),
        this.adminService.listarCupones(),
      ]);

      this.configuraciones.set(configs);
      this.cupones.set(cupons);

      // Cargar valor de recargo_vip_pct
      const vipConfig = configs.find((c) => c.clave === 'recargo_vip_pct');
      if (vipConfig) {
        this.recargoVipPct = Number(vipConfig.valor) || 40;
      }
    } catch (err) {
      console.error('Error al cargar cupones y configuración:', err);
    } finally {
      this.cargando.set(false);
    }
  }

  async guardarRecargoVip(): Promise<void> {
    this.guardandoConfig.set(true);
    this.mensajeConfigExito.set(null);
    try {
      await this.adminService.actualizarConfiguracion('recargo_vip_pct', String(this.recargoVipPct));
      this.mensajeConfigExito.set('Recargo VIP actualizado exitosamente.');
      setTimeout(() => this.mensajeConfigExito.set(null), 3000);
    } catch (err) {
      console.error('Error al actualizar recargo VIP:', err);
      this.toast.error('Error al guardar la configuración.');
    } finally {
      this.guardandoConfig.set(false);
    }
  }

  async toggleEstadoCupon(cupon: CuponItem): Promise<void> {
    const nuevoEstado = !cupon.activo;
    try {
      await this.adminService.guardarCupon({
        id: cupon.id,
        codigo: cupon.codigo,
        tipo: cupon.tipo,
        porcentaje: cupon.porcentaje,
        activo: nuevoEstado,
      });
      cupon.activo = nuevoEstado;
    } catch (err) {
      console.error('Error al alternar estado del cupón:', err);
      this.toast.error('No se pudo modificar el estado del cupón.');
    }
  }

  async actualizarPorcentajeCupon(cupon: CuponItem, nuevoPct: number): Promise<void> {
    if (nuevoPct <= 0 || nuevoPct > 100) return;
    try {
      await this.adminService.guardarCupon({
        id: cupon.id,
        codigo: cupon.codigo,
        tipo: cupon.tipo,
        porcentaje: nuevoPct,
        activo: cupon.activo,
      });
      cupon.porcentaje = nuevoPct;
    } catch (err) {
      console.error('Error al actualizar porcentaje de cupón:', err);
      this.toast.error('Error al actualizar porcentaje.');
    }
  }

  abrirModalNuevoCupon(): void {
    this.cuponEnEdicion.set(null);
    this.formCodigo = '';
    this.formTipo = 'general';
    this.formPorcentaje = 15;
    this.formActivo = true;
    this.modalCuponAbierto.set(true);
  }

  abrirModalEditarCupon(c: CuponItem): void {
    this.cuponEnEdicion.set(c);
    this.formCodigo = c.codigo;
    this.formTipo = c.tipo;
    this.formPorcentaje = c.porcentaje;
    this.formActivo = c.activo;
    this.modalCuponAbierto.set(true);
  }

  cerrarModalCupon(): void {
    this.modalCuponAbierto.set(false);
  }

  async guardarCupon(): Promise<void> {
    if (!this.formCodigo.trim()) return;

    this.guardandoCupon.set(true);
    try {
      await this.adminService.guardarCupon({
        id: this.cuponEnEdicion()?.id,
        codigo: this.formCodigo.trim(),
        tipo: this.formTipo,
        porcentaje: Number(this.formPorcentaje),
        activo: this.formActivo,
      });
      this.cerrarModalCupon();
      const cupons = await this.adminService.listarCupones();
      this.cupones.set(cupons);
    } catch (err) {
      console.error('Error al guardar cupón:', err);
      this.toast.error('Error al guardar el cupón. Comprobá que el código sea único.');
    } finally {
      this.guardandoCupon.set(false);
    }
  }

  confirmarEliminar(c: CuponItem): void {
    this.cuponAEliminar.set(c);
  }

  async ejecutarEliminar(): Promise<void> {
    const c = this.cuponAEliminar();
    if (!c?.id) return;

    try {
      await this.adminService.eliminarCupon(c.id);
      this.cuponAEliminar.set(null);
      this.cupones.set(this.cupones().filter((item) => item.id !== c.id));
    } catch (err) {
      console.error('Error al eliminar cupón:', err);
      this.toast.error('No se pudo eliminar el cupón.');
    }
  }
}
