import { Component, OnInit, OnDestroy, signal, computed, inject } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MoviesService } from '../../../core/services/movies.service';
import { CarteleraService, HorarioFuncion, PuntuacionPelicula } from '../../../core/services/cartelera.service';
import { AutenticacionService } from '../../../core/services/auth.service';
import { ToastService } from '../../../core/services/toast.service';
import { mensajeAlerta } from '../../../core/utils/alertas';
import { Movie } from '../../../core/models/movie.model';
import { MovieCard } from '../components/movie-card/movie-card.component';
import { MovieSearch, FiltroPeliculas } from '../components/movie-search/movie-search.component';
import { ImgFallbackDirective } from '../../../core/directives/img-fallback.directive';
import { DuracionPipe } from '../../../core/pipes/duracion.pipe';

interface DiaPildora {
  fechaYMD: string;
  diaNombre: string;
  diaNumero: string;
  esHoy: boolean;
}

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [MovieCard, MovieSearch, ImgFallbackDirective, DuracionPipe, RouterLink],
  templateUrl: './home.component.html',
  styleUrl: './home.component.scss',
})
export class HomeComponent implements OnInit, OnDestroy {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private moviesService = inject(MoviesService);
  private carteleraService = inject(CarteleraService);
  private auth = inject(AutenticacionService);
  private toast = inject(ToastService);

  cargando = signal(true);
  tabActiva = signal<'cartelera' | 'proximamente'>('cartelera');

  // Películas
  todasLasPeliculas = signal<Movie[]>([]);
  destacadasHero = signal<Movie[]>([]);
  /** 'ventas' solo si el ranking viene de ventas reales; si no, respaldo por estreno o genérico. */
  origenHero = signal<'ventas' | 'estreno' | 'destacada'>('destacada');
  indiceHeroActual = signal(0);
  private intervaloHero: any;

  // Géneros y filtros
  generosDisponibles = signal<string[]>([]);
  filtroTexto = signal('');
  filtroGeneros = signal<string[]>([]);

  // Puntuaciones reales de la vista peliculas_puntuacion
  puntuaciones = signal<Map<string, PuntuacionPelicula>>(new Map());

  // Fechas y funciones del día
  diasPildoras = signal<DiaPildora[]>([]);
  diaSeleccionado = signal<string>('');
  horariosPorPelicula = signal<Map<string, HorarioFuncion[]>>(new Map());

  // Alertas de estreno del usuario
  alertasUsuario = signal<Set<string>>(new Set());

  // Películas filtradas según Tab y Filtros
  peliculasEnCartelera = computed(() => {
    const hoy = new Date().toISOString().slice(0, 10);
    return this.todasLasPeliculas().filter(p => !p.fecha_estreno || p.fecha_estreno <= hoy);
  });

  peliculasProximamente = computed(() => {
    const hoy = new Date().toISOString().slice(0, 10);
    return this.todasLasPeliculas().filter(p => p.fecha_estreno && p.fecha_estreno > hoy);
  });

  peliculasVisibles = computed(() => {
    const base = this.tabActiva() === 'cartelera'
      ? this.peliculasEnCartelera()
      : this.peliculasProximamente();

    const texto = this.filtroTexto().toLowerCase().trim();
    const generos = this.filtroGeneros();

    return base.filter(p => {
      // Filtro de texto por nombre o sinopsis
      const coincideTexto = !texto ||
        p.nombre.toLowerCase().includes(texto) ||
        (p.sinopsis && p.sinopsis.toLowerCase().includes(texto));

      // Filtro de géneros (selección múltiple: debe tener al menos uno)
      let coincideGenero = true;
      if (generos.length > 0) {
        const generosPeli = (p.pelicula_generos ?? []).map(pg => pg.generos.nombre);
        coincideGenero = generos.some(g => generosPeli.includes(g));
      }

      return coincideTexto && coincideGenero;
    });
  });

  heroPelicula = computed(() => {
    const lista = this.destacadasHero();
    if (lista.length === 0) return null;
    return lista[this.indiceHeroActual() % lista.length];
  });

  async ngOnInit() {
    this.generarDiasPildoras();

    // Escuchar parámetros de query para tab=?
    this.route.queryParams.subscribe(params => {
      if (params['tab'] === 'proximamente') {
        this.tabActiva.set('proximamente');
      } else {
        this.tabActiva.set('cartelera');
      }
    });

    try {
      // 1. Cargar todas las películas con sus géneros
      const pelis = await this.moviesService.listar();
      this.todasLasPeliculas.set(pelis as Movie[]);

      // 2. Cargar géneros disponibles
      const gens = await this.carteleraService.listarGeneros();
      this.generosDisponibles.set(gens);

      // 3. Cargar películas más vendidas (o recientes) para el Hero
      const resHero = await this.carteleraService.obtenerMasVendidas();
      const hayHero = resHero.peliculas.length > 0;
      this.destacadasHero.set(hayHero ? resHero.peliculas : pelis.slice(0, 3));
      this.origenHero.set(resHero.esRankingVentas ? 'ventas' : hayHero ? 'estreno' : 'destacada');
      this.iniciarRotacionHero();

      // 4. Cargar puntuaciones reales de la vista peliculas_puntuacion
      const puntos = await this.carteleraService.obtenerPuntuaciones();
      this.puntuaciones.set(puntos);

      // 5. Cargar horarios para el día seleccionado (una sola consulta global)
      if (this.diaSeleccionado()) {
        await this.cargarHorariosDelDia(this.diaSeleccionado());
      }

      // 6. Cargar alertas si el usuario está autenticado
      const user = this.auth.usuarioActual();
      if (user) {
        const alertas = await this.carteleraService.obtenerAlertasUsuario(user.id);
        this.alertasUsuario.set(alertas);
      }
    } catch (e) {
      console.error('Error inicializando la cartelera:', e);
    } finally {
      this.cargando.set(false);
    }
  }

  ngOnDestroy() {
    if (this.intervaloHero) clearInterval(this.intervaloHero);
  }

  cambiarTab(tab: 'cartelera' | 'proximamente') {
    this.tabActiva.set(tab);
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: tab === 'proximamente' ? { tab: 'proximamente' } : {},
      replaceUrl: true,
    });
  }

  aplicarFiltros(f: FiltroPeliculas) {
    this.filtroTexto.set(f.texto ?? '');
    this.filtroGeneros.set(f.generos ?? []);
  }

  async seleccionarDia(fechaYMD: string) {
    this.diaSeleccionado.set(fechaYMD);
    await this.cargarHorariosDelDia(fechaYMD);
  }

  async cargarHorariosDelDia(fechaYMD: string) {
    const horarios = await this.carteleraService.obtenerHorariosPorDia(fechaYMD);
    this.horariosPorPelicula.set(horarios);
  }

  obtenerHorariosPelicula(peliculaId: string): HorarioFuncion[] {
    return this.horariosPorPelicula().get(peliculaId) ?? [];
  }

  obtenerPuntuacionPelicula(peliculaId: string): PuntuacionPelicula | undefined {
    return this.puntuaciones().get(peliculaId);
  }

  tieneAlerta(peliculaId: string): boolean {
    return this.alertasUsuario().has(peliculaId);
  }

  async manejarAvisarme(peliculaId: string) {
    const usuario = this.auth.usuarioActual();
    if (!usuario) {
      this.router.navigate(['/auth/login'], {
        queryParams: { returnUrl: '/peliculas?tab=proximamente' },
      });
      return;
    }

    // El mismo botón activa o quita la alerta
    const quitar = this.tieneAlerta(peliculaId);
    try {
      if (quitar) await this.carteleraService.quitarAlertaEstreno(peliculaId, usuario.id);
      else await this.carteleraService.suscribirAlertaEstreno(peliculaId, usuario.id);
      this.alertasUsuario.update(set => {
        const nuevo = new Set(set);
        if (quitar) nuevo.delete(peliculaId);
        else nuevo.add(peliculaId);
        return nuevo;
      });
    } catch (e: any) {
      console.warn(quitar ? 'No se pudo quitar la alerta:' : 'Alerta ya registrada o error:', e.message);
      this.toast.error(mensajeAlerta(e, quitar));
    }
  }

  setHeroIndex(idx: number) {
    this.indiceHeroActual.set(idx);
    this.reiniciarRotacionHero();
  }

  private iniciarRotacionHero() {
    if (this.intervaloHero) clearInterval(this.intervaloHero);
    this.intervaloHero = setInterval(() => {
      if (this.destacadasHero().length > 1) {
        this.indiceHeroActual.update(i => (i + 1) % this.destacadasHero().length);
      }
    }, 6000);
  }

  private reiniciarRotacionHero() {
    this.iniciarRotacionHero();
  }

  private generarDiasPildoras() {
    const pildoras: DiaPildora[] = [];
    const nombresDias = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
    const nombresMeses = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

    for (let i = 0; i < 7; i++) {
      const fecha = new Date();
      fecha.setDate(fecha.getDate() + i);

      const ymd = fecha.toISOString().slice(0, 10);
      const diaSemana = nombresDias[fecha.getDay()];
      const diaNum = fecha.getDate().toString();
      const mes = nombresMeses[fecha.getMonth()];

      pildoras.push({
        fechaYMD: ymd,
        diaNombre: i === 0 ? 'Hoy' : diaSemana,
        diaNumero: `${diaNum} ${mes}`,
        esHoy: i === 0,
      });
    }

    this.diasPildoras.set(pildoras);
    this.diaSeleccionado.set(pildoras[0]?.fechaYMD ?? '');
  }
}
