import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormsModule, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { Router, ActivatedRoute, RouterModule } from '@angular/router';

import { AutenticacionService } from '../../../core/services/auth.service';
import { RecompensasService, Recompensa, MovimientoPuntos } from '../../../core/services/recompensas.service';
import { CompraService } from '../../../core/services/compra.service';
import { ToastService } from '../../../core/services/toast.service';
import { EstadoCompraService } from '../../../core/services/estado-compra.service';
import { FechaLocalPipe } from '../../../core/pipes/fecha-local.pipe';
import { PrecioArsPipe } from '../../../core/pipes/precio-ars.pipe';
import { Comprobante, comprobanteDesdeCompra, conContenidoCombos } from '../../../core/utils/comprobante';
import { CandyService } from '../../../core/services/candy.service';
import { MisEntradasComponent } from './mis-entradas/mis-entradas.component';
import { MisPeliculasComponent } from './mis-peliculas/mis-peliculas.component';
import { MisPropuestasComponent } from './mis-propuestas/mis-propuestas.component';
import { MisEsperasComponent } from './mis-esperas/mis-esperas.component';

type Pestana = 'datos' | 'entradas' | 'peliculas' | 'esperas' | 'puntos' | 'propuestas';
const PESTANAS_VALIDAS: Pestana[] = ['datos', 'entradas', 'peliculas', 'esperas', 'puntos', 'propuestas'];

@Component({
  selector: 'app-profile',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    FormsModule,
    RouterModule,
    FechaLocalPipe,
    PrecioArsPipe,
    MisEntradasComponent,
    MisPeliculasComponent,
    MisPropuestasComponent,
    MisEsperasComponent,
  ],
  templateUrl: './profile.component.html',
  styleUrl: './profile.component.scss',
})
export class ProfileComponent implements OnInit {
  private auth = inject(AutenticacionService);
  private recompensasService = inject(RecompensasService);
  private compraService = inject(CompraService);
  private candyService = inject(CandyService);
  private fb = inject(FormBuilder);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private toast = inject(ToastService);
  protected estadoCompra = inject(EstadoCompraService);

  usuario = computed(() => this.auth.usuarioActual());

  cargando = signal(true);
  guardando = signal(false);

  mensajeExito = signal<string | null>(null);
  mensajeError = signal<string | null>(null);

  readonly pestanas = [
    { id: 'datos', etiqueta: 'Mis datos', icono: 'badge' },
    { id: 'entradas', etiqueta: 'Mis entradas', icono: 'confirmation_number' },
    { id: 'peliculas', etiqueta: 'Mis películas', icono: 'theaters' },
    { id: 'esperas', etiqueta: 'Mis esperas', icono: 'hourglass_top' },
    { id: 'puntos', etiqueta: 'Puntos y crédito', icono: 'card_membership' },
    { id: 'propuestas', etiqueta: 'Mis propuestas', icono: 'lightbulb' },
  ] as const;
  tabActiva = signal<Pestana>('datos');

  // Compras del usuario (Mis entradas y Mis películas) y hora del servidor para los plazos
  comprobantes = signal<Comprobante[]>([]);
  ahoraServidor = signal<number>(Date.now());
  cargandoCompras = signal(true);
  errorCompras = signal<string | null>(null);

  // Catálogos compartidos con el registro (mismos valores que guarda la base)
  readonly gruposSanguineos = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
  readonly coloresOjos = [
    { valor: 'marrones', label: 'Marrones' },
    { valor: 'negros', label: 'Negros' },
    { valor: 'azules', label: 'Azules' },
    { valor: 'verdes', label: 'Verdes' },
    { valor: 'grises', label: 'Grises' },
    { valor: 'avellana', label: 'Avellana' },
  ];

  /** Etiqueta legible del color de ojos guardado (o el valor tal cual si no está en el catálogo). */
  etiquetaColorOjos(valor?: string | null): string {
    if (!valor) return 'Sin especificar';
    return this.coloresOjos.find((c) => c.valor === valor)?.label ?? valor;
  }

  // Filtro de movimientos en Puntos y Crédito
  filtroSoloCanjes = signal<boolean>(false);

  // Estados de carga y soporte de base
  tablaRecompensasExiste = signal<boolean>(true);
  tablaMovimientosExiste = signal<boolean>(true);
  detalleRecompensas = signal<string | null>(null);
  detalleMovimientos = signal<string | null>(null);
  errorPuntos = signal<string | null>(null);

  /** Nombre de cada recompensa por id, para mostrar el detalle de los canjes. */
  nombresRecompensas = computed(() => new Map(this.recompensas().map((r) => [r.id, r.nombre])));

  // Datos
  recompensas = signal<Recompensa[]>([]);
  movimientos = signal<MovimientoPuntos[]>([]);

  // Formulario de edición de datos personales
  editando = signal(false);
  form: FormGroup;

  // Selectores para fecha de nacimiento (sin date picker nativo)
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
  anios: number[] = [];

  diaNac = signal<number>(1);
  mesNac = signal<number>(1);
  anioNac = signal<number>(2000);

  movimientosFiltrados = computed(() => {
    const todos = this.movimientos();
    if (this.filtroSoloCanjes()) {
      return todos.filter((m) => m.tipo === 'canje');
    }
    return todos;
  });

  constructor() {
    const anioActual = new Date().getFullYear();
    for (let a = anioActual; a >= anioActual - 100; a--) {
      this.anios.push(a);
    }

    this.form = this.fb.group({
      nombre: ['', [Validators.required, Validators.minLength(2)]],
      apellido: ['', [Validators.required, Validators.minLength(2)]],
      grupo_sanguineo: [''],
      color_ojos: [''],
      dias_vacaciones: [0, [Validators.required, Validators.min(0), Validators.max(365), Validators.pattern(/^\d+$/)]],
    });
  }

  async ngOnInit(): Promise<void> {
    // Escuchar parámetros de query para activar pestañas específicas
    this.route.queryParams.subscribe((params) => {
      const t = params['tab'] === 'fidelizacion' ? 'puntos' : params['tab'];
      this.tabActiva.set(PESTANAS_VALIDAS.includes(t) ? t : 'datos');
    });

    const user = await this.auth.esperarPerfil();
    if (!user) {
      this.cargando.set(false);
      return;
    }

    this.poblarFormulario();
    await Promise.all([this.cargarTodo(user.id), this.cargarCompras()]);
  }

  async cargarTodo(usuarioId: string): Promise<void> {
    this.cargando.set(true);
    this.errorPuntos.set(null);
    try {
      const [catalogo, movimientos] = await Promise.all([
        this.recompensasService.consultarCatalogo(),
        this.recompensasService.consultarMovimientos(usuarioId),
      ]);

      this.tablaRecompensasExiste.set(catalogo.existe);
      this.detalleRecompensas.set(catalogo.detalle ?? null);
      this.recompensas.set(catalogo.datos);

      this.tablaMovimientosExiste.set(movimientos.existe);
      this.detalleMovimientos.set(movimientos.detalle ?? null);
      this.movimientos.set(movimientos.datos);

    } catch (err: any) {
      console.error('Error al cargar puntos y recompensas:', err);
      this.errorPuntos.set(err?.message || 'No pudimos cargar tus puntos. Intentá de nuevo.');
    } finally {
      this.cargando.set(false);
    }
  }

  /**
   * Compras del usuario autenticado (filtradas por usuario_id) y hora del servidor (hora_servidor),
   * que se usa para separar próximas/pasadas y para el plazo de cancelación.
   */
  async cargarCompras(): Promise<void> {
    const u = this.auth.usuarioActual();
    if (!u) return;
    this.cargandoCompras.set(true);
    this.errorCompras.set(null);
    try {
      const [compras, hora, contenido] = await Promise.all([
        this.compraService.listarComprasUsuario(u.id),
        this.compraService.obtenerHoraServidor(),
        this.candyService.contenidoCombos(),
      ]);
      this.ahoraServidor.set(hora.getTime());
      this.comprobantes.set(
        compras.map((c: any) => {
          const comp = comprobanteDesdeCompra(c);
          return { ...comp, productos: conContenidoCombos(comp.productos, contenido) };
        })
      );
    } catch (e) {
      console.error('Error al cargar las compras del perfil:', e);
      this.errorCompras.set('No pudimos cargar tus compras. Revisá tu conexión y probá de nuevo.');
    } finally {
      this.cargandoCompras.set(false);
    }
  }

  /** Cambia de pestaña y lo refleja en la URL (?tab=) sin agregar entradas al historial. */
  cambiarTab(id: Pestana): void {
    this.tabActiva.set(id);
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { tab: id === 'datos' ? null : id },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  /** Flechas izquierda/derecha, Home y End entre pestañas (patrón tablist de WAI-ARIA). */
  navegarTabs(evento: KeyboardEvent): void {
    const ids = this.pestanas.map((p) => p.id);
    const actual = ids.indexOf(this.tabActiva());
    let sig = -1;
    if (evento.key === 'ArrowRight') sig = (actual + 1) % ids.length;
    else if (evento.key === 'ArrowLeft') sig = (actual - 1 + ids.length) % ids.length;
    else if (evento.key === 'Home') sig = 0;
    else if (evento.key === 'End') sig = ids.length - 1;
    if (sig < 0) return;
    evento.preventDefault();
    this.cambiarTab(ids[sig]);
    (document.getElementById('tab-' + ids[sig]) as HTMLElement | null)?.focus();
  }

  /** Marca la recompensa para canjear: el descuento se aplica en el checkout de la próxima compra. */
  canjearRecompensa(rec: Recompensa): void {
    const puntos = this.usuario()?.puntos_fidelizacion || 0;
    if (puntos < rec.puntos_costo) return;
    this.estadoCompra.elegirRecompensa(rec.id);
    this.toast.exito(`Elegiste "${rec.nombre}". El canje se aplica al pagar tu próxima compra.`);
    this.router.navigate(['/peliculas']);
  }

  quitarRecompensaElegida(): void {
    this.estadoCompra.limpiarRecompensaElegida();
    this.toast.info('Quitaste la recompensa elegida.');
  }

  poblarFormulario(): void {
    const u = this.usuario();
    if (!u) return;

    this.form.patchValue({
      nombre: u.nombre || '',
      apellido: u.apellido || '',
      grupo_sanguineo: u.grupo_sanguineo || '',
      color_ojos: u.color_ojos || '',
      dias_vacaciones: u.dias_vacaciones ?? 0,
    });

    if (u.fecha_nacimiento) {
      const partes = u.fecha_nacimiento.split('-');
      if (partes.length === 3) {
        this.anioNac.set(Number(partes[0]));
        this.mesNac.set(Number(partes[1]));
        this.diaNac.set(Number(partes[2]));
      }
    }
  }

  // Modificar Datos Personales
  activarEdicion(): void {
    this.poblarFormulario();
    this.editando.set(true);
    this.mensajeError.set(null);
    this.mensajeExito.set(null);
  }

  cancelarEdicion(): void {
    this.editando.set(false);
    this.poblarFormulario();
  }

  actualizarDia(evento: Event): void {
    const val = (evento.target as HTMLSelectElement).value;
    this.diaNac.set(Number(val));
  }

  actualizarMes(evento: Event): void {
    const val = (evento.target as HTMLSelectElement).value;
    this.mesNac.set(Number(val));
  }

  actualizarAnio(evento: Event): void {
    const val = (evento.target as HTMLSelectElement).value;
    this.anioNac.set(Number(val));
  }

  async guardarPerfil(): Promise<void> {
    if (this.form.invalid) {
      this.mensajeError.set('Completá los campos obligatorios.');
      return;
    }

    this.guardando.set(true);
    this.mensajeError.set(null);

    try {
      // Solo enviamos las columnas permitidas para UPDATE en `usuarios`:
      // nombre, apellido, grupo_sanguineo, color_ojos, dias_vacaciones.
      // email y fecha_nacimiento son de solo lectura y no se modifican.
      const cambios = {
        nombre: this.form.value.nombre?.trim(),
        apellido: this.form.value.apellido?.trim(),
        grupo_sanguineo: this.form.value.grupo_sanguineo || undefined,
        color_ojos: this.form.value.color_ojos || undefined,
        dias_vacaciones: Number(this.form.value.dias_vacaciones) || 0,
      };

      await this.auth.actualizarPerfil(cambios);
      this.editando.set(false);
      this.mostrarExito('Guardamos tus datos.');
      this.toast.exito('Guardamos tus datos.');
    } catch (err: any) {
      const msg = err?.message || 'Error desconocido.';
      this.mensajeError.set(`No pudimos guardar tus datos: ${msg}`);
      this.toast.error('No pudimos guardar tus datos.');
    } finally {
      this.guardando.set(false);
    }
  }

  calcularProgreso(puntosCosto: number): number {
    const pts = this.usuario()?.puntos_fidelizacion || 0;
    if (puntosCosto <= 0) return 100;
    const pct = Math.round((pts / puntosCosto) * 100);
    return Math.min(100, Math.max(0, pct));
  }

  puntosFaltantes(puntosCosto: number): number {
    const pts = this.usuario()?.puntos_fidelizacion || 0;
    return Math.max(0, puntosCosto - pts);
  }

  async cerrarSesion(): Promise<void> {
    await this.auth.cerrarSesion();
    this.estadoCompra.limpiarTodo();
    this.estadoCompra.limpiarRecompensaElegida();
    await this.router.navigate(['/peliculas']);
    this.toast.exito('Cerraste sesión. ¡Hasta la próxima!');
  }

  private mostrarExito(msg: string): void {
    this.mensajeExito.set(msg);
    setTimeout(() => this.mensajeExito.set(null), 4500);
  }
}
