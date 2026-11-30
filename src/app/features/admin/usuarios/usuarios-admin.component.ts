import { Component, OnInit, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AdminService } from '../../../core/services/admin.service';
import { PerfilUsuario } from '../../../core/models/perfil-usuario.model';
import { PrecioArsPipe } from '../../../core/pipes/precio-ars.pipe';

import { ToastService } from '../../../core/services/toast.service';
import { AutenticacionService } from '../../../core/services/auth.service';
import { RolesService, RolPersonalizado } from '../../../core/services/roles.service';
import { mensajeErrorAdmin } from '../../../core/utils/mensaje-error';
@Component({
  selector: 'app-usuarios-admin',
  standalone: true,
  imports: [CommonModule, FormsModule, PrecioArsPipe],
  templateUrl: './usuarios-admin.component.html',
  styleUrl: './usuarios-admin.component.scss',
})
export class UsuariosAdminComponent implements OnInit {
  private adminService = inject(AdminService);
  private toast = inject(ToastService);
  private auth = inject(AutenticacionService);

  /** Un administrador no puede cambiar su propio rol (también lo bloquea la base: ver SQL del reporte 5B). */
  esPropio(u: PerfilUsuario): boolean {
    return u.id === this.auth.usuarioActual()?.id;
  }

  cargando = signal(true);
  cambiandoRol = signal(false);
  usuarios = signal<PerfilUsuario[]>([]);

  // Filtros
  busqueda = signal('');
  filtroRol = signal<string>('todos');

  // Métricas calculadas
  totalUsuarios = computed(() => this.usuarios().length);
  totalClientes = computed(() => this.usuarios().filter((u) => u.rol === 'cliente').length);
  totalEmpleados = computed(() => this.usuarios().filter((u) => u.rol === 'empleado').length);
  totalAdmins = computed(() => this.usuarios().filter((u) => u.rol === 'administrador').length);

  // Usuarios filtrados
  usuariosFiltrados = computed(() => {
    let list = this.usuarios();
    const rol = this.filtroRol();
    const q = this.busqueda().toLowerCase().trim();

    if (rol !== 'todos') {
      list = list.filter((u) => u.rol === rol);
    }
    if (q) {
      list = list.filter(
        (u) =>
          u.nombre.toLowerCase().includes(q) ||
          u.apellido.toLowerCase().includes(q) ||
          u.email.toLowerCase().includes(q)
      );
    }
    return list;
  });

  // Modal / Confirmación de cambio de rol
  modalRolAbierto = signal(false);
  usuarioSeleccionado = signal<PerfilUsuario | null>(null);
  nuevoRolSeleccionado: 'cliente' | 'empleado' | 'administrador' = 'cliente';

  // ---------- Roles personalizados ----------
  private rolesService = inject(RolesService);
  rolesPersonalizados = signal<RolPersonalizado[]>([]);
  /** usuario_id -> rol_id (usuario_rol_personalizado). */
  asignaciones = signal<Map<string, string>>(new Map());
  asignandoId = signal<string | null>(null);

  rolPersonalizadoDe(u: PerfilUsuario): RolPersonalizado | null {
    const id = this.asignaciones().get(u.id);
    return id ? this.rolesPersonalizados().find((r) => r.id === id) ?? null : null;
  }

  private async cargarRolesPersonalizados(): Promise<void> {
    try {
      const [roles, asig] = await Promise.all([this.rolesService.listar(), this.rolesService.asignaciones()]);
      this.rolesPersonalizados.set(roles);
      this.asignaciones.set(asig);
    } catch (e) {
      console.error('No se pudieron leer los roles personalizados:', e);
    }
  }

  async asignarRolPersonalizado(u: PerfilUsuario, rolId: string): Promise<void> {
    if (this.asignandoId()) return;
    this.asignandoId.set(u.id);
    try {
      await this.rolesService.asignar(u.id, rolId || null);
      const rol = this.rolesPersonalizados().find((r) => r.id === rolId);
      this.toast.exito(rol ? `${u.nombre} ${u.apellido} ahora tiene el rol "${rol.nombre}". Le avisamos.` : `Le quitamos el rol personalizado a ${u.nombre} ${u.apellido}.`);
    } catch (e: any) {
      this.toast.error(mensajeErrorAdmin(e, 'asignar el rol personalizado'));
    } finally {
      this.asignandoId.set(null);
      await this.cargarRolesPersonalizados();
    }
  }

  async ngOnInit(): Promise<void> {
    await Promise.all([this.cargarUsuarios(), this.cargarRolesPersonalizados()]);
  }

  async cargarUsuarios(): Promise<void> {
    this.cargando.set(true);
    try {
      const data = await this.adminService.listarUsuarios();
      this.usuarios.set(data);
    } catch (err) {
      console.error('Error al cargar usuarios:', err);
    } finally {
      this.cargando.set(false);
    }
  }

  abrirCambioRol(u: PerfilUsuario): void {
    if (this.esPropio(u)) return;
    this.usuarioSeleccionado.set(u);
    this.nuevoRolSeleccionado = u.rol;
    this.modalRolAbierto.set(true);
  }

  cerrarModalRol(): void {
    this.modalRolAbierto.set(false);
    this.usuarioSeleccionado.set(null);
  }

  async confirmarCambioRol(): Promise<void> {
    const u = this.usuarioSeleccionado();
    if (!u || this.esPropio(u) || u.rol === this.nuevoRolSeleccionado) {
      this.cerrarModalRol();
      return;
    }

    this.cambiandoRol.set(true);
    try {
      await this.adminService.asignarRolRPC(u.id, this.nuevoRolSeleccionado);
      // Actualizar localmente
      this.usuarios.update((lista) =>
        lista.map((item) =>
          item.id === u.id ? { ...item, rol: this.nuevoRolSeleccionado } : item
        )
      );
      this.cerrarModalRol();
    } catch (err) {
      console.error('Error al cambiar rol con RPC:', err);
      this.toast.error((err as any)?.message ? `No se pudo cambiar el rol: ${(err as any).message}` : 'No se pudo cambiar el rol.');
    } finally {
      this.cambiandoRol.set(false);
    }
  }
}
