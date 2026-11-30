import { Component, OnInit, OnDestroy, signal, computed, inject, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { CommonModule } from '@angular/common';
import { ButacasService } from '../../../core/services/butacas.service';
import { FuncionesService } from '../../../core/services/funciones.service';
import { CompraService } from '../../../core/services/compra.service';
import { EstadoCompraService } from '../../../core/services/estado-compra.service';
import { ToastService } from '../../../core/services/toast.service';
import { AutenticacionService } from '../../../core/services/auth.service';
import { Butaca } from '../../../core/models/butaca.model';
import { PrecioArsPipe } from '../../../core/pipes/precio-ars.pipe';
import { PwaService } from '../../../core/services/pwa.service';
import { ListaEsperaService } from '../../../core/services/lista-espera.service';
import { MiEspera, avisoPocasButacas, formatoCuentaRegresiva, horaBA, msRestantes } from '../../../core/utils/lista-espera';
import { EstadoSinConexionComponent } from '../../../core/componentes/estado-sin-conexion/estado-sin-conexion.component';
import { FuncionCanceladaComponent } from '../../../core/componentes/funcion-cancelada/funcion-cancelada.component';
import { esSinConexion } from '../../../core/utils/red';
import { precioConRecargoVip, precioVigenteFuncion } from '../../../core/utils/precios';

export const BLOQUES_NORMALES = [4, 20, 4] as const;
export const BLOQUES_ACCESIBLES = [2, 10, 2] as const;
export const ORDEN_FILAS = [
  'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'L', 'M', 'N', 'O', 'P', 'Q', 'R', 'S', 'T'
] as const;

/** Recargo VIP que se usa si no se puede leer configuracion.recargo_vip_pct. */
export const RECARGO_VIP_FALLBACK = 40;

export interface FilaSala {
  letra: string;
  esAccesible: boolean;
  bloqueIzq: Butaca[];
  bloqueCentro: Butaca[];
  bloqueDer: Butaca[];
}

@Component({
  selector: 'app-mapa-butacas',
  standalone: true,
  imports: [CommonModule, RouterLink, PrecioArsPipe, EstadoSinConexionComponent, FuncionCanceladaComponent],
  templateUrl: './mapa-butacas.component.html',
  styleUrl: './mapa-butacas.component.scss',
})
export class MapaButacasComponent implements OnInit, OnDestroy {
  private platformId = inject(PLATFORM_ID);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private butacasService = inject(ButacasService);
  private funcionesService = inject(FuncionesService);
  private compraService = inject(CompraService);
  protected estadoCompra = inject(EstadoCompraService);
  protected auth = inject(AutenticacionService);
  private toastService = inject(ToastService);
  protected pwa = inject(PwaService);
  private espera = inject(ListaEsperaService);

  /** Oferta activa de la lista de espera para esta función (butacas reservadas para el usuario). */
  oferta = signal<MiEspera | null>(null);
  ahoraMs = signal(Date.now());
  private intervaloOferta: ReturnType<typeof setInterval> | null = null;
  readonly horaBA = horaBA;
  restanteOferta = computed(() => formatoCuentaRegresiva(msRestantes(this.oferta()?.vence_en, this.ahoraMs())));
  ofertaVencida = computed(() => !!this.oferta() && msRestantes(this.oferta()?.vence_en, this.ahoraMs()) === 0);

  funcionId = this.route.snapshot.paramMap.get('funcionId')!;
  /** Compra cancelada por el cine desde la que se reubica (?reubicar=<compraId>); se pasa al checkout. */
  reubicar = this.route.snapshot.queryParamMap.get('reubicar');
  private get extrasNavegacion() {
    return this.reubicar ? { queryParams: { reubicar: this.reubicar } } : {};
  }

  cargando = signal<boolean>(true);
  error = signal<string | null>(null);
  /** No se pudo cargar la sala por falta de conexión (estado propio, distinto de error). */
  sinConexion = signal<boolean>(false);
  /** La función fue cancelada por el cine. */
  funcionCancelada = signal<boolean>(false);
  private observadoresIniciados = false;

  funcion = signal<any>(null);
  butacas = signal<Butaca[]>([]);
  ocupadas = signal<string[]>([]);
  recargoVipPct = signal<number>(RECARGO_VIP_FALLBACK);

  // Estado de conexión del canal Realtime
  estadoConexion = signal<'conectado' | 'reconectando'>('conectado');

  // Zoom reactivo (0.6 a 1.4)
  zoom = signal<number>(1);

  // Drawer / Resumen en móviles
  resumenMobileAbierto = signal<boolean>(false);

  // Timers y observadores de plataforma
  private intervaloRefrescoPeriodico: any = null;
  private intervaloReconexion: any = null;
  private listenerVisibilidad: any = null;
  private listenerOnline: any = null;

  readonly numerosCentro = Array.from({ length: 20 }, (_, i) => i + 5);

  filasProcesadas = computed<FilaSala[]>(() => {
    const todas = this.butacas();
    if (todas.length === 0) return [];

    return ORDEN_FILAS.map((letra) => {
      const esAccesible = letra === 'J';
      const bloques = esAccesible ? BLOQUES_ACCESIBLES : BLOQUES_NORMALES;

      const butacasFila = todas
        .filter((b) => b.fila === letra)
        .sort((a, b) => a.numero - b.numero);

      const bloqueIzq = butacasFila.slice(0, bloques[0]);
      const bloqueCentro = butacasFila.slice(bloques[0], bloques[0] + bloques[1]);
      const bloqueDer = butacasFila.slice(bloques[0] + bloques[1], bloques[0] + bloques[1] + bloques[2]);

      return {
        letra,
        esAccesible,
        bloqueIzq,
        bloqueCentro,
        bloqueDer,
      };
    });
  });

  capacidadTotal = computed<number>(() => this.butacas().length);

  // --- Precios calculados ---
  precioNormal = computed<number>(() => {
    const f = this.funcion();
    if (!f) return 0;
    // Mismo criterio que el checkout: precio de preventa mientras no venció
    return Number(f.precio_vigente ?? precioVigenteFuncion(f) ?? 0);
  });

  precioAccesible = computed<number>(() => this.precioNormal());

  precioVip = computed<number>(() => precioConRecargoVip(this.precioNormal(), this.recargoVipPct()));

  subtotalNormal = computed<number>(() => {
    return this.estadoCompra.butacasNormales().length * this.precioNormal();
  });

  subtotalAccesible = computed<number>(() => {
    return this.estadoCompra.butacasAccesibles().length * this.precioAccesible();
  });

  subtotalVip = computed<number>(() => {
    return this.estadoCompra.butacasVip().length * this.precioVip();
  });

  totalCompra = computed<number>(() => {
    return Math.round((this.subtotalNormal() + this.subtotalAccesible() + this.subtotalVip()) * 100) / 100;
  });

  totalGeneral = computed<number>(() => this.totalCompra());

  // Metadatos de la película
  pelicula = computed(() => this.funcion()?.peliculas);
  sala = computed(() => this.funcion()?.salas);

  clasificacionEdad = computed<number | null>(() => {
    const p = this.pelicula();
    return p?.restriccion_edad ?? null;
  });

  tieneRestriccionEdad = computed<boolean>(() => {
    const edad = this.clasificacionEdad();
    return edad !== null && edad > 0;
  });

  esAnonimo = computed<boolean>(() => !this.auth.usuarioActual());

  ngOnInit() {
    this.estadoCompra.establecerFuncion(this.funcionId);
    return this.cargarSala();
  }

  /** Carga la función, la sala y las butacas ocupadas. Sin conexión deja el estado "sin_conexion" (reintentable). */
  async cargarSala() {
    this.error.set(null);
    this.sinConexion.set(false);
    try {
      this.cargando.set(true);

      const f = await this.funcionesService.obtenerPorId(this.funcionId);
      if (!f) throw new Error('Función no encontrada');
      this.funcion.set(f);
      // Función cancelada por el cine (enlace directo): no se cargan butacas ni se permite avanzar
      this.funcionCancelada.set(!!f.cancelada);
      if (f.cancelada) return;

      // Lista de espera: respaldo de la tarea periódica (reparte butacas liberadas y vence ofertas)
      if (this.auth.usuarioActual()) await this.espera.procesar(this.funcionId);

      const [butacas, ocupadasIds] = await Promise.all([
        this.butacasService.listarPorSala(f.sala_id),
        this.butacasService.listarButacasOcupadas(this.funcionId),
      ]);

      this.butacas.set(butacas);
      this.ocupadas.set(ocupadasIds);

      try {
        const recargo = await this.compraService.obtenerRecargoVipPct();
        this.recargoVipPct.set(recargo);
      } catch {
        console.warn('Se utilizó RECARGO_VIP_FALLBACK (40%) porque falló la consulta a configuracion.');
        this.recargoVipPct.set(RECARGO_VIP_FALLBACK);
      }

      // Rehidratar selección desde sessionStorage descartando las que ya estén ocupadas
      const { descartadas } = await this.estadoCompra.rehidratar(this.funcionId, butacas, ocupadasIds);
      if (descartadas.length > 0) {
        const nombres = descartadas.map(b => `${b.fila}${b.numero}`).join(', ');
        this.toastService.aviso(`Las butacas ${nombres} ya fueron compradas y se quitaron de tu selección.`);
      }

      await this.cargarOferta(butacas, ocupadasIds);

      this.iniciarTiempoReal();
      if (!this.observadoresIniciados) {
        this.observadoresIniciados = true;
        this.iniciarObservadoresPlataforma();
      }
    } catch (e: any) {
      if (esSinConexion(e)) {
        this.sinConexion.set(true);
      } else {
        console.error('Error al inicializar mapa de butacas:', e);
        this.error.set(e.message || 'Error al cargar la sala');
      }
    } finally {
      this.cargando.set(false);
    }
  }

  /** Si el usuario tiene butacas reservadas por la lista de espera en esta función, se preseleccionan. */
  private async cargarOferta(butacas: Butaca[], ocupadasIds: string[]): Promise<void> {
    if (!this.auth.usuarioActual()) return;
    try {
      const of = (await this.espera.misListas()).find((e) => e.funcion_id === this.funcionId && e.estado === 'notificada') ?? null;
      this.oferta.set(of);
      if (!of) return;
      const ocupadas = new Set(ocupadasIds);
      for (const id of of.butaca_ids ?? []) {
        const b = butacas.find((x) => x.id === id);
        if (b && !ocupadas.has(id) && !this.estaSeleccionada(id)) this.estadoCompra.agregarButaca(b);
      }
      if (!this.intervaloOferta) this.intervaloOferta = setInterval(() => this.ahoraMs.set(Date.now()), 1000);
    } catch (e) {
      console.warn('No se pudo leer la lista de espera:', e);
    }
  }

  ngOnDestroy() {
    this.butacasService.desuscribirCanal();
    if (this.intervaloOferta) clearInterval(this.intervaloOferta);

    if (isPlatformBrowser(this.platformId)) {
      if (this.intervaloRefrescoPeriodico) {
        clearInterval(this.intervaloRefrescoPeriodico);
        this.intervaloRefrescoPeriodico = null;
      }
      if (this.intervaloReconexion) {
        clearInterval(this.intervaloReconexion);
        this.intervaloReconexion = null;
      }
      if (this.listenerVisibilidad) {
        document.removeEventListener('visibilitychange', this.listenerVisibilidad);
      }
      if (this.listenerOnline) {
        window.removeEventListener('online', this.listenerOnline);
      }
    }
  }

  // --- Zoom Controls ---
  aumentarZoom() {
    this.zoom.update((z) => Math.min(1.4, Math.round((z + 0.1) * 10) / 10));
  }

  reducirZoom() {
    this.zoom.update((z) => Math.max(0.6, Math.round((z - 0.1) * 10) / 10));
  }

  centrarSala() {
    this.zoom.set(1);
  }

  toggleResumenMobile() {
    this.resumenMobileAbierto.update((v) => !v);
  }

  private iniciarTiempoReal() {
    if (!isPlatformBrowser(this.platformId)) return;

    this.butacasService.suscribirEntradas(this.funcionId, {
      onNuevaEntrada: () => this.refrescarOcupadas(),
      onEstadoCanal: (estado) => {
        this.estadoConexion.set(estado);
      },
    });
  }

  private iniciarObservadoresPlataforma() {
    if (!isPlatformBrowser(this.platformId)) return;

    // Respaldo: refrescar cada 30 segundos mientras la pestaña esté visible
    this.iniciarIntervaloRefrescoPeriodico();

    // Reconexión si el canal se cae
    this.intervaloReconexion = setInterval(() => {
      if (this.estadoConexion() !== 'conectado') {
        this.refrescarOcupadas();
        this.iniciarTiempoReal();
      }
    }, 15000);

    // Respaldo: refrescar al volver a enfocar la pestaña
    this.listenerVisibilidad = () => {
      if (document.visibilityState === 'visible') {
        this.refrescarOcupadas();
        this.iniciarIntervaloRefrescoPeriodico();
      } else {
        this.detenerIntervaloRefrescoPeriodico();
      }
    };
    document.addEventListener('visibilitychange', this.listenerVisibilidad);

    // Al recuperar conexión de red
    this.listenerOnline = () => {
      this.refrescarOcupadas();
      this.iniciarTiempoReal();
    };
    window.addEventListener('online', this.listenerOnline);
  }

  private iniciarIntervaloRefrescoPeriodico() {
    this.detenerIntervaloRefrescoPeriodico();
    this.intervaloRefrescoPeriodico = setInterval(() => {
      if (document.visibilityState === 'visible') {
        this.refrescarOcupadas();
      }
    }, 30000);
  }

  private detenerIntervaloRefrescoPeriodico() {
    if (this.intervaloRefrescoPeriodico) {
      clearInterval(this.intervaloRefrescoPeriodico);
      this.intervaloRefrescoPeriodico = null;
    }
  }

  async refrescarOcupadas() {
    try {
      const nuevasOcupadas = await this.butacasService.listarButacasOcupadas(this.funcionId);
      this.ocupadas.set(nuevasOcupadas);

      // Si una butaca que yo tenía elegida pasa a estar ocupada por otra compra:
      // quitarla automáticamente de mi selección y avisar con un toast
      const nuevasOcupadasSet = new Set(nuevasOcupadas);
      const tomadas = this.estadoCompra.butacasSeleccionadas().filter((b) => nuevasOcupadasSet.has(b.id));
      if (tomadas.length > 0) {
        tomadas.forEach((b) => this.estadoCompra.quitarButaca(b.id));
        const nombres = tomadas.map((b) => `${b.fila}${b.numero}`).join(', ');
        this.toastService.error(
          tomadas.length === 1
            ? `Otra persona acaba de comprar la butaca ${nombres} y la quitamos de tu selección.`
            : `Otra persona acaba de comprar las butacas ${nombres} y las quitamos de tu selección.`
        );
      }
    } catch (e) {
      console.warn('Error al refrescar butacas ocupadas:', e);
    }
  }

  /** Butacas sin vender ni reservar, según el mapa en vivo. */
  libresMapa = computed(() => {
    const ocupadas = new Set(this.ocupadas());
    return this.butacas().filter((b) => !ocupadas.has(b.id)).length;
  });
  /** "¡Quedan N butacas!" con 1 a 5 libres. */
  avisoPocas = computed(() => (this.butacas().length ? avisoPocasButacas(this.libresMapa()) : null));
  /** Sin butacas libres (y sin oferta propia de la lista de espera): se ofrece anotarse. */
  agotadaMapa = computed(() => this.butacas().length > 0 && this.libresMapa() === 0 && !this.oferta());

  estaOcupada(id: string): boolean {
    return this.ocupadas().includes(id);
  }

  estaSeleccionada(id: string): boolean {
    return this.estadoCompra.butacaIds().includes(id);
  }

  estaDisponible(id: string): boolean {
    return !this.estaOcupada(id);
  }

  obtenerPrecioButaca(tipo: string): number {
    if (tipo === 'vip') return this.precioVip();
    if (tipo === 'accesible') return this.precioAccesible();
    return this.precioNormal();
  }

  obtenerAriaLabel(letraFila: string, b: Butaca): string {
    const estado = this.estaSeleccionada(b.id)
      ? 'seleccionada por vos'
      : this.estaOcupada(b.id)
      ? 'ocupada por otra compra'
      : 'libre';
    return `Fila ${letraFila}, butaca ${b.numero}, ${b.tipo}, ${estado}`;
  }

  toggleButaca(butaca: Butaca) {
    if (this.estaOcupada(butaca.id)) {
      return;
    }

    if (this.estaSeleccionada(butaca.id)) {
      this.quitarButaca(butaca.id);
    } else {
      this.estadoCompra.agregarButaca(butaca);
    }
  }

  quitarButaca(butacaId: string) {
    this.estadoCompra.quitarButaca(butacaId);
  }

  /** Sin butacas elegidas o sin conexión no se puede seguir con la compra. */
  puedeContinuar = computed(() => this.estadoCompra.cantidadButacas() > 0 && this.pwa.estaConectado());

  continuarADulceria() {
    if (!this.puedeContinuar() || this.funcionCancelada()) return;
    this.router.navigate(['/compra', this.funcionId, 'candy'], this.extrasNavegacion);
  }

  omitirDulceria() {
    if (!this.puedeContinuar() || this.funcionCancelada()) return;
    this.router.navigate(['/compra', this.funcionId, 'checkout'], this.extrasNavegacion);
  }

  // --- Formateadores visuales ---
  formatearFechaHora(fechaIso?: string): string {
    if (!fechaIso) return '';
    try {
      const fecha = new Date(fechaIso);
      const opciones: Intl.DateTimeFormatOptions = {
        timeZone: 'America/Argentina/Buenos_Aires',
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      };
      const formateado = new Intl.DateTimeFormat('es-AR', opciones).format(fecha);
      return formateado.charAt(0).toUpperCase() + formateado.slice(1);
    } catch {
      return fechaIso;
    }
  }

  formatearDuracion(minutos?: number): string {
    if (!minutos || minutos <= 0) return '';
    const h = Math.floor(minutos / 60);
    const m = minutos % 60;
    if (h > 0 && m > 0) return `${h}h ${m}m`;
    if (h > 0) return `${h}h`;
    return `${m} min`;
  }

  onPosterError(event: Event) {
    const target = event.target as HTMLImageElement;
    if (target) {
      target.src = 'data:image/svg+xml;charset=UTF-8,<svg xmlns="http://www.w3.org/2000/svg" width="160" height="240" viewBox="0 0 160 240"><rect width="100%" height="100%" fill="%23151A23"/><text x="50%" y="50%" fill="%2394A3B8" font-size="14" text-anchor="middle" dominant-baseline="middle">Sin imagen</text></svg>';
    }
  }
}
