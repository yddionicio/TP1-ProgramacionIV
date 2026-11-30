import { Component, OnInit, signal, computed, inject } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { CommonModule } from '@angular/common';
import { FuncionesService } from '../../../core/services/funciones.service';
import { MoviesService } from '../../../core/services/movies.service';
import { PwaService } from '../../../core/services/pwa.service';
import { AutenticacionService } from '../../../core/services/auth.service';
import { ListaEsperaService } from '../../../core/services/lista-espera.service';
import { ToastService } from '../../../core/services/toast.service';
import { FormsModule } from '@angular/forms';
import { CANTIDAD_ESPERA_MAX, MiEspera, esActiva, mensajeErrorEspera, validarCantidadEspera } from '../../../core/utils/lista-espera';
import { Funcion } from '../../../core/models/funcion.model';
import { Movie } from '../../../core/models/movie.model';
import { FechaLocalPipe } from '../../../core/pipes/fecha-local.pipe';
import { PrecioArsPipe } from '../../../core/pipes/precio-ars.pipe';
import { ImgFallbackDirective } from '../../../core/directives/img-fallback.directive';
import { EstadoSinConexionComponent } from '../../../core/componentes/estado-sin-conexion/estado-sin-conexion.component';
import { esSinConexion, ymdBuenosAires } from '../../../core/utils/red';

/** Días con funciones, en hora de Buenos Aires: [{ ymd: '2026-11-29', diaSemana: 'Dom', diaMes: '29/11' }]. */
export function diasConFunciones(fechas: string[]): { ymd: string; diaSemana: string; diaMes: string }[] {
  const nombresDias = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
  const unicos = [...new Set(fechas.map((f) => ymdBuenosAires(f)))].sort();
  return unicos.map((ymd) => {
    const [a, m, d] = ymd.split('-').map(Number);
    const fecha = new Date(Date.UTC(a, m - 1, d, 12));
    return { ymd, diaSemana: nombresDias[fecha.getUTCDay()], diaMes: `${d}/${m}` };
  });
}

@Component({
  selector: 'app-seleccion-funcion',
  standalone: true,
  imports: [CommonModule, RouterLink, FormsModule, FechaLocalPipe, PrecioArsPipe, ImgFallbackDirective, EstadoSinConexionComponent],
  templateUrl: './seleccion-funcion.component.html',
  styleUrl: './seleccion-funcion.component.scss',
})
export class SeleccionFuncionComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private funcionesService = inject(FuncionesService);
  private moviesService = inject(MoviesService);
  protected pwa = inject(PwaService);
  protected auth = inject(AutenticacionService);
  private espera = inject(ListaEsperaService);
  private toast = inject(ToastService);

  // ---------- Lista de espera ----------
  /** Butacas libres por función (cupo_funciones); sin dato = no se sabe (se deja comprar). */
  cupo = signal<Map<string, number>>(new Map());
  /** Mis entradas activas en listas de espera, por función. */
  misEsperas = signal<Map<string, MiEspera>>(new Map());
  modalEspera = signal<Funcion | null>(null);
  cantidadEspera = 1;
  readonly cantidades = Array.from({ length: CANTIDAD_ESPERA_MAX }, (_, i) => i + 1);
  procesandoEspera = signal(false);
  errorEspera = signal<string | null>(null);

  agotada(f: Funcion): boolean {
    return this.cupo().get(f.id) === 0;
  }

  miEspera(f: Funcion): MiEspera | null {
    return this.misEsperas().get(f.id) ?? null;
  }

  private async cargarEspera(ids: string[]): Promise<void> {
    try {
      this.cupo.set(await this.espera.cupo(ids));
    } catch (e) {
      console.warn('No se pudo leer el cupo de las funciones:', e);
    }
    if (!this.auth.usuarioActual()) { this.misEsperas.set(new Map()); return; }
    try {
      const mias = (await this.espera.misListas()).filter((e) => esActiva(e.estado));
      this.misEsperas.set(new Map(mias.map((e) => [e.funcion_id, e])));
    } catch (e) {
      console.warn('No se pudieron leer tus listas de espera:', e);
    }
  }

  abrirEspera(f: Funcion, ev?: Event): void {
    ev?.stopPropagation();
    this.cantidadEspera = 1;
    this.errorEspera.set(null);
    this.modalEspera.set(f);
  }

  async confirmarEspera(): Promise<void> {
    const f = this.modalEspera();
    if (!f || this.procesandoEspera()) return;
    const err = validarCantidadEspera(Number(this.cantidadEspera));
    if (err) { this.errorEspera.set(err); return; }
    this.procesandoEspera.set(true);
    this.errorEspera.set(null);
    try {
      const r = await this.espera.unirse(f.id, Number(this.cantidadEspera));
      this.modalEspera.set(null);
      this.toast.exito(`Te anotamos en la lista de espera: posición ${r.posicion}. Te avisamos si se liberan butacas.`);
    } catch (e: any) {
      this.errorEspera.set(mensajeErrorEspera(e));
    } finally {
      this.procesandoEspera.set(false);
      await this.cargarEspera(this.funciones().map((x) => x.id));
    }
  }

  async salirEspera(f: Funcion, ev?: Event): Promise<void> {
    ev?.stopPropagation();
    if (this.procesandoEspera()) return;
    this.procesandoEspera.set(true);
    try {
      await this.espera.salir(f.id);
      this.toast.info('Saliste de la lista de espera.');
    } catch (e: any) {
      this.toast.error(mensajeErrorEspera(e));
    } finally {
      this.procesandoEspera.set(false);
      await this.cargarEspera(this.funciones().map((x) => x.id));
    }
  }

  /** Llegó desde Mis entradas → Reubicarme (función cancelada por el cine). */
  private reubicar = this.route.snapshot.queryParamMap.get('reubicar') === '1';
  /** Crédito para mostrar en el aviso de reubicación (0 si no corresponde). */
  creditoReubicacion = computed(() => (this.reubicar ? Number(this.auth.usuarioActual()?.credito_cuenta || 0) : 0));

  private peliculaId = this.route.snapshot.paramMap.get('peliculaId')!;

  cargando = signal(true);
  /** 'sin_conexion': no hay red ni datos guardados; 'error': la base respondió con un error. */
  estadoCarga = signal<'ok' | 'sin_conexion' | 'error'>('ok');
  pelicula = signal<Movie | null>(null);
  funciones = signal<Funcion[]>([]);
  diaSeleccionado = signal<string | null>(null);
  dias = signal<{ ymd: string; diaSemana: string; diaMes: string }[]>([]);

  /** Sin conexión pero con horarios guardados por el service worker: pueden estar desactualizados. */
  datosGuardados = computed(() => !this.pwa.estaConectado() && this.estadoCarga() === 'ok' && !!this.pelicula());

  funcionesDelDia = computed(() => {
    const sel = this.diaSeleccionado();
    if (!sel) return [];
    return this.funciones().filter((f) => ymdBuenosAires(f.fecha_hora) === sel);
  });

  ngOnInit() {
    return this.cargar();
  }

  async cargar() {
    this.cargando.set(true);
    this.estadoCarga.set('ok');
    try {
      const [peliData, funcionesData] = await Promise.all([
        this.moviesService.obtenerPorId(this.peliculaId),
        this.funcionesService.listarPorPelicula(this.peliculaId),
      ]);

      this.pelicula.set(peliData as Movie);
      this.funciones.set(funcionesData as Funcion[]);
      await this.auth.esperarPerfil();
      await this.cargarEspera((funcionesData as Funcion[]).map((f) => f.id));

      const listaDias = diasConFunciones(funcionesData.map((f: any) => f.fecha_hora));
      this.dias.set(listaDias);
      const actual = this.diaSeleccionado();
      this.diaSeleccionado.set(listaDias.some((d) => d.ymd === actual) ? actual : (listaDias[0]?.ymd ?? null));
    } catch (e) {
      if (esSinConexion(e)) {
        this.estadoCarga.set('sin_conexion');
      } else {
        console.error('Error al cargar funciones:', e);
        this.estadoCarga.set('error');
      }
    } finally {
      this.cargando.set(false);
    }
  }

  elegir(funcionId: string) {
    // Sin conexión no se puede elegir butacas ni comprar (el mapa necesita las ocupadas en vivo)
    if (!this.pwa.estaConectado()) return;
    if (this.cupo().get(funcionId) === 0) return; // agotada: solo lista de espera
    this.router.navigate(['/compra', funcionId, 'butacas']);
  }

  esPreventa(f: Funcion): boolean {
    if (!f.precio_preventa) return false;
    if (!f.fin_preventa) return true;
    return new Date(f.fin_preventa).getTime() > Date.now();
  }

  precioVigente(f: Funcion): number {
    return this.funcionesService.precioVigente(f as any);
  }
}
