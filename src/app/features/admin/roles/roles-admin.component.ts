import { Component, OnInit, inject, signal } from '@angular/core';
import { FormArray, FormBuilder, FormControl, ReactiveFormsModule } from '@angular/forms';
import { RolesService, RolPersonalizado } from '../../../core/services/roles.service';
import { ToastService } from '../../../core/services/toast.service';
import { mensajeErrorAdmin } from '../../../core/utils/mensaje-error';
import { DialogoConfirmacionComponent } from '../../../core/componentes/dialogo-confirmacion/dialogo-confirmacion.component';
import { NOMBRE_ROL_MAX, PERMISOS_ASIGNABLES, nombrePermiso, validarRol } from '../../../core/utils/permisos';

/** Panel → Roles (solo administrador): roles personalizados con permisos por sección. */
@Component({
  selector: 'app-roles-admin',
  standalone: true,
  imports: [ReactiveFormsModule, DialogoConfirmacionComponent],
  templateUrl: './roles-admin.component.html',
  styleUrl: './roles-admin.component.scss',
})
export class RolesAdminComponent implements OnInit {
  private rolesService = inject(RolesService);
  private toast = inject(ToastService);
  private fb = inject(FormBuilder);

  readonly permisosAsignables = PERMISOS_ASIGNABLES;
  readonly nombrePermiso = nombrePermiso;
  readonly nombreMax = NOMBRE_ROL_MAX;

  cargando = signal(true);
  error = signal<string | null>(null);
  roles = signal<RolPersonalizado[]>([]);
  guardando = signal(false);

  modalAbierto = signal(false);
  enEdicion = signal<RolPersonalizado | null>(null);
  intento = signal(false);
  errorGuardar = signal<string | null>(null);
  aEliminar = signal<RolPersonalizado | null>(null);

  form = this.fb.nonNullable.group({
    nombre: [''],
    descripcion: [''],
    permisos: this.fb.array(PERMISOS_ASIGNABLES.map(() => new FormControl(false, { nonNullable: true }))),
  });

  get permisosArray(): FormArray<FormControl<boolean>> {
    return this.form.controls.permisos;
  }

  private permisosElegidos(): string[] {
    return PERMISOS_ASIGNABLES.filter((_, i) => this.permisosArray.at(i).value).map((p) => p.clave);
  }

  errores() {
    return validarRol(this.form.controls.nombre.value, this.permisosElegidos());
  }

  async ngOnInit(): Promise<void> {
    await this.cargar();
  }

  async cargar(): Promise<void> {
    this.cargando.set(true);
    this.error.set(null);
    try {
      this.roles.set(await this.rolesService.listar());
    } catch (e: any) {
      console.error('Error al cargar roles:', e);
      this.error.set(mensajeErrorAdmin(e, 'cargar los roles'));
    } finally {
      this.cargando.set(false);
    }
  }

  abrir(r: RolPersonalizado | null): void {
    this.enEdicion.set(r);
    this.intento.set(false);
    this.errorGuardar.set(null);
    this.form.reset({
      nombre: r?.nombre ?? '',
      descripcion: r?.descripcion ?? '',
      permisos: PERMISOS_ASIGNABLES.map((p) => !!r?.permisos.includes(p.clave)),
    });
    this.modalAbierto.set(true);
  }

  cerrar(): void {
    if (!this.guardando()) this.modalAbierto.set(false);
  }

  async guardar(): Promise<void> {
    this.intento.set(true);
    const e = this.errores();
    if (e.nombre || e.permisos || this.guardando()) return;
    this.guardando.set(true);
    this.errorGuardar.set(null);
    try {
      const v = this.form.getRawValue();
      await this.rolesService.guardar(this.enEdicion()?.id ?? null, v.nombre, v.descripcion, this.permisosElegidos());
      this.toast.exito(this.enEdicion() ? `Guardamos los cambios de "${v.nombre.trim()}".` : `Creamos el rol "${v.nombre.trim()}".`);
      this.modalAbierto.set(false);
      await this.cargar();
    } catch (err: any) {
      console.error('Error al guardar el rol:', err);
      this.errorGuardar.set(mensajeErrorAdmin(err, 'guardar el rol'));
    } finally {
      this.guardando.set(false);
    }
  }

  async confirmarEliminar(): Promise<void> {
    const r = this.aEliminar();
    if (!r || this.guardando()) return;
    this.guardando.set(true);
    try {
      const n = await this.rolesService.eliminar(r.id);
      this.aEliminar.set(null);
      this.toast.exito(`Eliminamos "${r.nombre}". ${n === 1 ? '1 usuario perdió' : n + ' usuarios perdieron'} el acceso de ese rol.`);
      await this.cargar();
    } catch (err: any) {
      this.toast.error(mensajeErrorAdmin(err, 'eliminar el rol'));
    } finally {
      this.guardando.set(false);
    }
  }
}
