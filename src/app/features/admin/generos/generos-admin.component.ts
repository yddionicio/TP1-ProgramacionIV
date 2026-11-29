import { Component, OnInit, inject, signal, computed } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AdminService, Genero } from '../../../core/services/admin.service';
import { ToastService } from '../../../core/services/toast.service';
import { mensajeErrorAdmin } from '../../../core/utils/mensaje-error';
import { DialogoConfirmacionComponent } from '../../../core/componentes/dialogo-confirmacion/dialogo-confirmacion.component';

@Component({
  selector: 'app-generos-admin',
  standalone: true,
  imports: [FormsModule, DialogoConfirmacionComponent],
  templateUrl: './generos-admin.component.html',
  styleUrl: './generos-admin.component.scss',
})
export class GenerosAdminComponent implements OnInit {
  private adminService = inject(AdminService);
  private toast = inject(ToastService);

  cargando = signal(true);
  error = signal<string | null>(null);
  guardando = signal(false);
  generos = signal<Genero[]>([]);
  /** Películas por género (genero_id → cantidad). */
  usos = signal<Map<number, number>>(new Map());

  busqueda = signal('');
  generosFiltrados = computed(() => {
    const q = this.busqueda().trim().toLowerCase();
    return q ? this.generos().filter((g) => g.nombre.toLowerCase().includes(q)) : this.generos();
  });

  modalAbierto = signal(false);
  enEdicion = signal<Genero | null>(null);
  formNombre = '';

  aEliminar = signal<Genero | null>(null);

  async ngOnInit(): Promise<void> {
    await this.cargar();
  }

  async cargar(): Promise<void> {
    this.cargando.set(true);
    this.error.set(null);
    try {
      const [generos, peliculas] = await Promise.all([this.adminService.listarGeneros(), this.adminService.listarPeliculas()]);
      const m = new Map<number, number>();
      for (const p of peliculas) for (const pg of p.pelicula_generos ?? []) m.set(pg.genero_id, (m.get(pg.genero_id) ?? 0) + 1);
      this.generos.set(generos);
      this.usos.set(m);
    } catch (err: any) {
      console.error('Error al cargar géneros:', err);
      this.error.set(err?.message ? `No pudimos cargar los géneros: ${err.message}` : 'No pudimos cargar los géneros.');
    } finally {
      this.cargando.set(false);
    }
  }

  cantidadUsos(id: number): number {
    return this.usos().get(id) ?? 0;
  }

  abrirModal(g?: Genero): void {
    this.enEdicion.set(g ?? null);
    this.formNombre = g?.nombre ?? '';
    this.modalAbierto.set(true);
  }

  cerrarModal(): void {
    if (this.guardando()) return;
    this.modalAbierto.set(false);
  }

  async guardar(): Promise<void> {
    const nombre = this.formNombre.trim();
    if (!nombre) {
      this.toast.aviso('Escribí el nombre del género.');
      return;
    }
    const actual = this.enEdicion();
    if (this.generos().some((g) => g.id !== actual?.id && g.nombre.trim().toLowerCase() === nombre.toLowerCase())) {
      this.toast.aviso(`Ya existe el género "${nombre}".`);
      return;
    }
    this.guardando.set(true);
    try {
      await this.adminService.guardarGenero({ id: actual?.id, nombre });
      this.modalAbierto.set(false);
      this.generos.set(await this.adminService.listarGeneros());
      this.toast.exito(actual ? 'Género actualizado.' : 'Género creado.');
    } catch (err: any) {
      console.error('Error al guardar género:', err);
      this.toast.error(mensajeErrorAdmin(err, 'guardar el género'));
    } finally {
      this.guardando.set(false);
    }
  }

  async pedirEliminar(g: Genero): Promise<void> {
    try {
      const n = await this.adminService.contarPeliculasDeGenero(g.id);
      if (n > 0) {
        this.toast.aviso(`No se puede borrar "${g.nombre}": lo ${n === 1 ? 'usa 1 película' : `usan ${n} películas`}. Quitáselo a esas películas desde Películas.`);
        return;
      }
      this.aEliminar.set(g);
    } catch (err: any) {
      this.toast.error(mensajeErrorAdmin(err, 'revisar el género'));
    }
  }

  async confirmarEliminar(): Promise<void> {
    const g = this.aEliminar();
    if (!g) return;
    this.guardando.set(true);
    try {
      await this.adminService.eliminarGenero(g.id);
      this.generos.update((l) => l.filter((x) => x.id !== g.id));
      this.toast.exito(`"${g.nombre}" se eliminó.`);
      this.aEliminar.set(null);
    } catch (err: any) {
      console.error('Error al eliminar género:', err);
      this.toast.error(mensajeErrorAdmin(err, `eliminar "${g.nombre}"`));
    } finally {
      this.guardando.set(false);
    }
  }
}
