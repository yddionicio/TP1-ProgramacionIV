import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormsModule, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { Router, ActivatedRoute, RouterModule } from '@angular/router';
import * as QRCode from 'qrcode';

import { AutenticacionService } from '../../../core/services/auth.service';
import { RecompensasService, Recompensa, MovimientoPuntos } from '../../../core/services/recompensas.service';
import { CompraService } from '../../../core/services/compra.service';
import { EntradaPdfService } from '../../../core/services/entrada-pdf.service';
import { ReviewsService } from '../../../core/services/reviews.service';
import { ToastService } from '../../../core/services/toast.service';
import { EstadoCompraService } from '../../../core/services/estado-compra.service';
import { FechaLocalPipe } from '../../../core/pipes/fecha-local.pipe';
import { PrecioArsPipe } from '../../../core/pipes/precio-ars.pipe';

export interface PeliculaVista {
  compraId: string;
  peliculaId: string;
  nombre: string;
  imagenUrl: string;
  duracionMin: number;
  fechaVisto: string;
  sala: string;
  calificacion?: number | null;
  comentario?: string | null;
}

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
  ],
  templateUrl: './profile.component.html',
  styleUrl: './profile.component.scss',
})
export class ProfileComponent implements OnInit {
  private auth = inject(AutenticacionService);
  private recompensasService = inject(RecompensasService);
  private compraService = inject(CompraService);
  private pdfService = inject(EntradaPdfService);
  private reviewsService = inject(ReviewsService);
  private fb = inject(FormBuilder);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private toast = inject(ToastService);
  protected estadoCompra = inject(EstadoCompraService);

  usuario = computed(() => this.auth.usuarioActual());

  cargando = signal(true);
  guardando = signal(false);
  cancelando = signal(false);
  descargandoPdfId = signal<string | null>(null);

  mensajeExito = signal<string | null>(null);
  mensajeError = signal<string | null>(null);

  // Pestañas visibles en la Fase 1. 'entradas' y 'peliculas' se habilitan en la Fase 5:
  // su markup queda en el template pero no hay forma de navegar a ellas todavía.
  readonly pestanas = [
    { id: 'datos', etiqueta: 'Mis datos', icono: 'badge' },
    { id: 'puntos', etiqueta: 'Puntos y crédito', icono: 'card_membership' },
  ] as const;
  tabActiva = signal<'datos' | 'puntos' | 'entradas' | 'peliculas'>('datos');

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
  compras = signal<any[]>([]);
  peliculasVistas = signal<PeliculaVista[]>([]);
  recompensas = signal<Recompensa[]>([]);
  movimientos = signal<MovimientoPuntos[]>([]);

  // Modal Cancelación de Compra
  compraACancelar = signal<any | null>(null);

  // Modal QR en Pantalla
  modalQrCompra = signal<any | null>(null);
  modalQrDataUrl = signal<string | null>(null);

  // Modal Calificar Película
  peliculaACalificar = signal<PeliculaVista | null>(null);
  estrellasPuntuacion = signal<number>(5);
  comentarioResena = signal<string>('');
  guardandoResena = signal<boolean>(false);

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
      const t = params['tab'];
      if (t === 'puntos' || t === 'fidelizacion') this.tabActiva.set('puntos');
      else this.tabActiva.set('datos');
    });

    const user = await this.auth.esperarPerfil();
    if (!user) {
      this.cargando.set(false);
      return;
    }

    await this.cargarTodo(user.id);
    this.poblarFormulario();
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

      // "Mis entradas" y "Mis películas" (compras, reseñas) se cargan recién en la Fase 5.
    } catch (err: any) {
      console.error('Error al cargar puntos y recompensas:', err);
      this.errorPuntos.set(err?.message || 'No pudimos cargar tus puntos. Intentá de nuevo.');
    } finally {
      this.cargando.set(false);
    }
  }

  /** Cambia de pestaña y lo refleja en la URL (?tab=) sin agregar entradas al historial. */
  cambiarTab(id: 'datos' | 'puntos'): void {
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
    const actual = ids.indexOf(this.tabActiva() as 'datos' | 'puntos');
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

  async procesarPeliculasVistas(userCompras: any[], usuarioId: string): Promise<void> {
    const ahora = Date.now();
    const vistasMap = new Map<string, PeliculaVista>();

    for (const c of userCompras) {
      if (c.estado !== 'confirmada' || !c.funciones) continue;

      const duracion = c.funciones.peliculas?.duracion_min || 120;
      const inicio = new Date(c.funciones.fecha_hora).getTime();
      const finFuncion = inicio + duracion * 60 * 1000;

      // Si la función ya terminó
      if (finFuncion <= ahora && c.funciones.peliculas) {
        const peli = c.funciones.peliculas;
        if (!vistasMap.has(peli.id)) {
          vistasMap.set(peli.id, {
            compraId: c.id,
            peliculaId: peli.id,
            nombre: peli.nombre,
            imagenUrl: peli.imagen_url || 'https://placehold.co/400x600/14141C/2FD6E8?text=Pelicula',
            duracionMin: duracion,
            fechaVisto: c.funciones.fecha_hora,
            sala: c.funciones.salas?.nombre || 'Sala 1',
            calificacion: null,
            comentario: null,
          });
        }
      }
    }

    const listaVistas = Array.from(vistasMap.values());

    // Cargar calificaciones de cada película vista
    await Promise.all(
      listaVistas.map(async (item) => {
        const resena = await this.reviewsService.obtenerResenaDeUsuario(item.peliculaId, usuarioId);
        if (resena) {
          item.calificacion = resena.puntuacion;
          item.comentario = resena.comentario;
        }
      })
    );

    this.peliculasVistas.set(listaVistas);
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

  // Comprobación de regla de negocio para cancelación
  puedeCancelar(compra: any): { permitido: boolean; motivo?: string } {
    if (compra.estado === 'cancelada') {
      return { permitido: false, motivo: 'Esta compra ya fue cancelada.' };
    }
    if (compra.estado === 'utilizada') {
      return { permitido: false, motivo: 'Esta entrada ya fue validada en el ingreso.' };
    }
    const fechaHora = new Date(compra.funciones?.fecha_hora);
    if (isNaN(fechaHora.getTime())) {
      return { permitido: false, motivo: 'Fecha no disponible.' };
    }
    const diffMs = fechaHora.getTime() - Date.now();
    if (diffMs <= 0) {
      return { permitido: false, motivo: 'La función ya se llevó a cabo.' };
    }
    const diffHoras = diffMs / (1000 * 60 * 60);
    if (diffHoras < 2) {
      return { permitido: false, motivo: 'Solo se puede cancelar con más de 2 horas de anticipación.' };
    }
    return { permitido: true };
  }

  // Modal Cancelar Compra
  abrirModalCancelar(compra: any): void {
    const check = this.puedeCancelar(compra);
    if (!check.permitido) return;
    this.compraACancelar.set(compra);
    this.mensajeError.set(null);
  }

  cerrarModalCancelar(): void {
    this.compraACancelar.set(null);
  }

  async confirmarCancelacion(): Promise<void> {
    const c = this.compraACancelar();
    if (!c) return;

    this.cancelando.set(true);
    this.mensajeError.set(null);
    try {
      const montoAcreditado = await this.compraService.cancelarCompra(c.id);

      // Refrescar perfil del usuario para actualizar crédito
      const u = this.usuario();
      if (u) {
        await this.auth.cargarPerfil(u.id);
        await this.cargarTodo(u.id);
      }

      this.cerrarModalCancelar();
      this.mostrarExito(
        `¡Compra cancelada con éxito! Se acreditaron $${montoAcreditado.toLocaleString('es-AR')} en tu crédito de cuenta.`
      );
    } catch (err: any) {
      this.mensajeError.set(err.message || 'Error al procesar la cancelación.');
    } finally {
      this.cancelando.set(false);
    }
  }

  // Modal Ver QR en Pantalla
  async verQrEnPantalla(compra: any): Promise<void> {
    this.modalQrCompra.set(compra);
    const token = compra.qr_token || compra.id;
    try {
      const url = await QRCode.toDataURL(token, { width: 260, margin: 1 });
      this.modalQrDataUrl.set(url);
    } catch (e) {
      console.warn('Error al generar QR:', e);
    }
  }

  cerrarModalQr(): void {
    this.modalQrCompra.set(null);
    this.modalQrDataUrl.set(null);
  }

  // Descarga de PDF
  async descargarPdfEntrada(compra: any): Promise<void> {
    this.descargandoPdfId.set(compra.id);
    try {
      const butacasLista = (compra.entradas || []).map(
        (e: any) => `Fila ${e.butacas?.fila}-${e.butacas?.numero} ${e.butacas?.tipo === 'vip' ? '(VIP)' : ''}`
      );
      const productosLista = (compra.compra_productos || []).map(
        (cp: any) => `${cp.cantidad}x ${cp.productos?.nombre || cp.combos?.nombre}`
      );

      await this.pdfService.generar({
        pelicula: compra.funciones?.peliculas?.nombre || 'Entrada CineApp',
        sala: compra.funciones?.salas?.nombre || 'Sala 1',
        fechaHora: compra.funciones?.fecha_hora || new Date().toISOString(),
        butacas: butacasLista,
        productos: productosLista,
        qrToken: compra.qr_token || compra.id,
        codigoManual: compra.codigo_manual,
        total: compra.total,
      });
    } catch (err: any) {
      this.mensajeError.set('Error al descargar el PDF de la entrada.');
    } finally {
      this.descargandoPdfId.set(null);
    }
  }

  // Calificar Película
  abrirModalCalificar(peli: PeliculaVista): void {
    this.peliculaACalificar.set(peli);
    this.estrellasPuntuacion.set(peli.calificacion || 5);
    this.comentarioResena.set(peli.comentario || '');
  }

  cerrarModalCalificar(): void {
    this.peliculaACalificar.set(null);
  }

  seleccionarEstrellas(puntos: number): void {
    this.estrellasPuntuacion.set(puntos);
  }

  async guardarCalificacion(): Promise<void> {
    const peli = this.peliculaACalificar();
    if (!peli) return;

    this.guardandoResena.set(true);
    try {
      await this.reviewsService.agregar({
        pelicula_id: peli.peliculaId,
        puntuacion: this.estrellasPuntuacion(),
        comentario: this.comentarioResena().trim(),
      });

      // Actualizar estado local
      peli.calificacion = this.estrellasPuntuacion();
      peli.comentario = this.comentarioResena().trim();

      this.cerrarModalCalificar();
      this.mostrarExito(`¡Tu calificación para "${peli.nombre}" fue guardada!`);
    } catch (err: any) {
      this.mensajeError.set(err.message || 'Error al guardar la calificación.');
    } finally {
      this.guardandoResena.set(false);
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
