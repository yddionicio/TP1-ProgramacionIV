import { Component, OnInit, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AdminService, PeliculaAdmin, Genero } from '../../../core/services/admin.service';
import { PrecioArsPipe } from '../../../core/pipes/precio-ars.pipe';

import { ToastService } from '../../../core/services/toast.service';
import { PropuestasService, PropuestaParaPelicula } from '../../../core/services/propuestas.service';
import { mensajeErrorAdmin } from '../../../core/utils/mensaje-error';
import { DIAS_PREVENTA_POR_DEFECTO, camposPreventa, tienePreventa } from '../../../core/utils/peliculas';
import { DialogoConfirmacionComponent } from '../../../core/componentes/dialogo-confirmacion/dialogo-confirmacion.component';
@Component({
  selector: 'app-peliculas',
  standalone: true,
  imports: [DialogoConfirmacionComponent, CommonModule, FormsModule, PrecioArsPipe],
  templateUrl: './peliculas.component.html',
  styleUrl: './peliculas.component.scss',
})
export class PeliculasComponent implements OnInit {
  private adminService = inject(AdminService);
  private toast = inject(ToastService);
  private propuestasService = inject(PropuestasService);

  cargando = signal(true);
  guardando = signal(false);
  peliculas = signal<PeliculaAdmin[]>([]);
  generos = signal<Genero[]>([]);
  busqueda = signal('');

  // Películas filtradas por búsqueda
  peliculasFiltradas = computed(() => {
    const q = this.busqueda().toLowerCase().trim();
    if (!q) return this.peliculas();
    return this.peliculas().filter(
      (p) =>
        p.nombre.toLowerCase().includes(q) ||
        p.sinopsis?.toLowerCase().includes(q)
    );
  });

  // Modal Estado
  modalAbierto = signal(false);
  /** Propuesta de un cliente que originó esta alta (llega en el state de la navegación desde Propuestas). */
  propuestaEnCurso = signal<PropuestaParaPelicula | null>(null);
  modalModo = signal<'crear' | 'editar'>('crear');
  peliculaEnEdicion = signal<Partial<PeliculaAdmin> | null>(null);

  // Formulario fields
  formNombre = '';
  formSinopsis = '';
  formDuracion = 120;
  formImagenUrl = '';
  formRestriccion: number | null = 13;
  formDia = 1;
  formMes = 1;
  formAnio = new Date().getFullYear();
  formFormatos: string[] = ['2D'];
  formIdiomas: string[] = ['castellano'];
  formGenerosSeleccionados: number[] = [];
  formTienePreventa = false;
  formDiasPreventa = 7;
  formPrecioPreventa = 8500;

  // Archivo de imagen subido
  archivoPosterSeleccionado: File | null = null;
  previewUrl: string | null = null;

  // Confirmación de eliminación
  peliculaAEliminar = signal<PeliculaAdmin | null>(null);

  // Opciones de selects
  dias = Array.from({ length: 31 }, (_, i) => i + 1);
  meses = [
    { num: 1, nombre: 'Enero' },
    { num: 2, nombre: 'Febrero' },
    { num: 3, nombre: 'Marzo' },
    { num: 4, nombre: 'Abril' },
    { num: 5, nombre: 'Mayo' },
    { num: 6, nombre: 'Junio' },
    { num: 7, nombre: 'Julio' },
    { num: 8, nombre: 'Agosto' },
    { num: 9, nombre: 'Septiembre' },
    { num: 10, nombre: 'Octubre' },
    { num: 11, nombre: 'Noviembre' },
    { num: 12, nombre: 'Diciembre' },
  ];
  /** Años de estreno: desde 5 atrás hasta 2 adelante del año actual (antes estaban fijos en 2024-2027). */
  private static aniosDesdeHoy(): number[] {
    const actual = new Date().getFullYear();
    return Array.from({ length: 8 }, (_, i) => actual - 5 + i);
  }
  anios = PeliculasComponent.aniosDesdeHoy();
  formatosDisponibles = ['2D', '3D', 'IMAX', '4DX'];
  idiomasDisponibles = ['castellano', 'subtitulada'];

  async ngOnInit(): Promise<void> {
    await this.cargarDatos();
    this.abrirDesdePropuesta();
  }

  /** Si se llegó desde Propuestas → Aceptar / Crear película, abre Crear con nombre y sinopsis cargados. */
  private abrirDesdePropuesta(): void {
    const p = (typeof history !== 'undefined' ? history.state?.propuesta : null) as PropuestaParaPelicula | null;
    if (!p?.id) return;
    // Se quita del state para que una recarga no vuelva a abrir el modal
    history.replaceState({ ...history.state, propuesta: null }, '');
    this.abrirModalCrear();
    this.formNombre = p.titulo ?? '';
    this.formSinopsis = p.descripcion ?? '';
    this.propuestaEnCurso.set(p);
  }

  async cargarDatos(): Promise<void> {
    this.cargando.set(true);
    try {
      const [pelis, gens] = await Promise.all([
        this.adminService.listarPeliculas(),
        this.adminService.listarGeneros(),
      ]);
      this.peliculas.set(pelis);
      this.generos.set(gens);
    } catch (err) {
      console.error('Error al cargar películas o géneros:', err);
    } finally {
      this.cargando.set(false);
    }
  }

  /** La preventa la indica el precio (dias_preventa = 7 también lo tienen las películas sin preventa). */
  readonly tienePreventa = tienePreventa;

  abrirModalCrear(): void {
    this.propuestaEnCurso.set(null);
    this.modalModo.set('crear');
    this.peliculaEnEdicion.set(null);
    this.formNombre = '';
    this.formSinopsis = '';
    this.formDuracion = 120;
    this.formImagenUrl = '';
    this.formRestriccion = 13;
    const hoy = new Date();
    this.formDia = hoy.getDate();
    this.formMes = hoy.getMonth() + 1;
    this.formAnio = hoy.getFullYear();
    this.formFormatos = ['2D'];
    this.formIdiomas = ['castellano'];
    this.formGenerosSeleccionados = [];
    this.formTienePreventa = false;
    this.formDiasPreventa = 7;
    this.formPrecioPreventa = 8000;
    this.archivoPosterSeleccionado = null;
    this.previewUrl = null;
    this.modalAbierto.set(true);
  }

  abrirModalEditar(p: PeliculaAdmin): void {
    this.propuestaEnCurso.set(null);
    this.modalModo.set('editar');
    this.peliculaEnEdicion.set(p);
    this.formNombre = p.nombre;
    this.formSinopsis = p.sinopsis || '';
    this.formDuracion = p.duracion_min || 120;
    this.formImagenUrl = p.imagen_url || '';
    this.formRestriccion = p.restriccion_edad ?? null;

    if (p.fecha_estreno) {
      const f = new Date(p.fecha_estreno);
      this.formDia = f.getUTCDate();
      this.formMes = f.getUTCMonth() + 1;
      this.formAnio = f.getUTCFullYear();
      // Una película con estreno fuera del rango conserva su año en la lista
      this.anios = [...new Set([...PeliculasComponent.aniosDesdeHoy(), this.formAnio])].sort((a, b) => a - b);
    } else {
      const hoy = new Date();
      this.formDia = hoy.getDate();
      this.formMes = hoy.getMonth() + 1;
      this.formAnio = hoy.getFullYear();
    }

    this.formFormatos = p.formatos && p.formatos.length > 0 ? [...p.formatos] : ['2D'];
    this.formIdiomas = p.idiomas && p.idiomas.length > 0 ? [...p.idiomas] : ['castellano'];
    this.formGenerosSeleccionados = p.pelicula_generos
      ? p.pelicula_generos.map((pg) => pg.genero_id)
      : [];

    // La preventa la indica el precio: las películas sin preventa tienen dias_preventa = 7 (valor por defecto de la base)
    this.formTienePreventa = tienePreventa(p);
    this.formDiasPreventa = p.dias_preventa || DIAS_PREVENTA_POR_DEFECTO;
    this.formPrecioPreventa = p.precio_preventa || 8000;

    this.archivoPosterSeleccionado = null;
    this.previewUrl = p.imagen_url || null;
    this.modalAbierto.set(true);
  }

  /** Si se cierra sin guardar, la propuesta queda aceptada sin película (se retoma desde Propuestas). */
  cerrarModal(): void {
    this.modalAbierto.set(false);
    this.propuestaEnCurso.set(null);
  }

  toggleFormato(f: string): void {
    const idx = this.formFormatos.indexOf(f);
    if (idx > -1) {
      if (this.formFormatos.length > 1) this.formFormatos.splice(idx, 1);
    } else {
      this.formFormatos.push(f);
    }
  }

  toggleIdioma(idm: string): void {
    const idx = this.formIdiomas.indexOf(idm);
    if (idx > -1) {
      if (this.formIdiomas.length > 1) this.formIdiomas.splice(idx, 1);
    } else {
      this.formIdiomas.push(idm);
    }
  }

  toggleGenero(id: number): void {
    const idx = this.formGenerosSeleccionados.indexOf(id);
    if (idx > -1) {
      this.formGenerosSeleccionados.splice(idx, 1);
    } else {
      this.formGenerosSeleccionados.push(id);
    }
  }

  onArchivoSeleccionado(e: Event): void {
    const input = e.target as HTMLInputElement;
    if (input.files && input.files[0]) {
      this.archivoPosterSeleccionado = input.files[0];
      const reader = new FileReader();
      reader.onload = (ev) => {
        this.previewUrl = ev.target?.result as string;
      };
      reader.readAsDataURL(this.archivoPosterSeleccionado);
    }
  }

  async guardar(): Promise<void> {
    if (!this.formNombre.trim()) return;

    this.guardando.set(true);
    try {
      const fechaEstrenoStr = `${this.formAnio}-${String(this.formMes).padStart(2, '0')}-${String(this.formDia).padStart(2, '0')}`;

      const payload: Partial<PeliculaAdmin> = {
        id: this.peliculaEnEdicion()?.id,
        nombre: this.formNombre.trim(),
        sinopsis: this.formSinopsis.trim(),
        duracion_min: Number(this.formDuracion) || 120,
        imagen_url: this.formImagenUrl.trim(),
        restriccion_edad: this.formRestriccion,
        fecha_estreno: fechaEstrenoStr,
        formatos: this.formFormatos,
        idiomas: this.formIdiomas,
        // dias_preventa es NOT NULL en la base: nunca va null (antes el alta sin preventa fallaba con 23502)
        ...camposPreventa(this.formTienePreventa, this.formDiasPreventa, this.formPrecioPreventa),
      };

      const guardada = await this.adminService.guardarPelicula(
        payload,
        this.formGenerosSeleccionados,
        this.archivoPosterSeleccionado
      );

      const propuesta = this.propuestaEnCurso();
      if (propuesta && !payload.id && guardada?.id) {
        try {
          await this.propuestasService.vincularPelicula(propuesta.id, guardada.id);
          this.toast.exito(`Película creada y vinculada a la propuesta "${propuesta.titulo}".`);
        } catch (e: any) {
          console.error('No se pudo vincular la propuesta con la película:', e);
          this.toast.error(mensajeErrorAdmin(e, 'vincular la propuesta con la película (la película sí se creó)'));
        }
      }

      this.cerrarModal();
      await this.cargarDatos();
    } catch (err) {
      console.error('Error al guardar película:', err);
      this.toast.error(mensajeErrorAdmin(err, 'guardar la película'));
    } finally {
      this.guardando.set(false);
    }
  }

  confirmarEliminar(p: PeliculaAdmin): void {
    this.peliculaAEliminar.set(p);
  }

  async ejecutarEliminar(): Promise<void> {
    const p = this.peliculaAEliminar();
    if (!p?.id) return;

    try {
      await this.adminService.eliminarPelicula(p.id);
      this.peliculaAEliminar.set(null);
      await this.cargarDatos();
    } catch (err) {
      console.error('Error al eliminar película:', err);
      this.toast.error('No se pudo eliminar la película. Puede que tenga funciones o compras activas asociadas.');
    }
  }
}
