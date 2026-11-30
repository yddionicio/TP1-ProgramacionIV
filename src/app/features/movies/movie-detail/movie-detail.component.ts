import { Component, OnInit, signal, computed, inject } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MoviesService } from '../../../core/services/movies.service';
import { CarteleraService, PuntuacionPelicula } from '../../../core/services/cartelera.service';
import { AlertasEstrenoService, calcularInfoPreventa } from '../../../core/services/alertas-estreno.service';
import { ReviewsService } from '../../../core/services/reviews.service';
import { AutenticacionService } from '../../../core/services/auth.service';
import { Movie } from '../../../core/models/movie.model';
import { EstadoResenas, ReviewList } from '../components/review-list/review-list.component';
import { PwaService } from '../../../core/services/pwa.service';
import { esSinConexion } from '../../../core/utils/red';
import { ReviewForm } from '../components/review-form/review-form.component';
import { ImgFallbackDirective } from '../../../core/directives/img-fallback.directive';
import { DuracionPipe } from '../../../core/pipes/duracion.pipe';
import { PrecioArsPipe } from '../../../core/pipes/precio-ars.pipe';

import { ToastService } from '../../../core/services/toast.service';
import { mensajeAlerta } from '../../../core/utils/alertas';
import { CompraService } from '../../../core/services/compra.service';
import { ResenaPublica } from '../../../core/models/review.model';
@Component({
  selector: 'app-movie-detail',
  standalone: true,
  imports: [RouterLink, ReviewList, ReviewForm, ImgFallbackDirective, DuracionPipe, PrecioArsPipe],
  templateUrl: './movie-detail.component.html',
  styleUrl: './movie-detail.component.scss',
})
export class MovieDetailComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private toast = inject(ToastService);
  private router = inject(Router);
  private moviesService = inject(MoviesService);
  private carteleraService = inject(CarteleraService);
  private alertasService = inject(AlertasEstrenoService);
  private reviewsService = inject(ReviewsService);
  private compraService = inject(CompraService);
  auth = inject(AutenticacionService);
  private pwa = inject(PwaService);

  cargando = signal(true);
  pelicula = signal<Movie | null>(null);
  resenas = signal<ResenaPublica[]>([]);
  estadoResenas = signal<EstadoResenas>('cargando');
  /** Reseñas guardadas por el service worker mostradas sin conexión. */
  resenasDesactualizadas = computed(() => this.estadoResenas() === 'ok' && !this.pwa.estaConectado());
  /** null mientras se calcula; true si tiene una compra confirmada de una función ya comenzada. */
  puedeResenar = signal<boolean | null>(null);
  hayUsuario = signal(false);
  puntuacion = signal<PuntuacionPelicula | null>(null);
  enviandoResena = signal(false);
  alertaSuscrita = signal(false);
  notificacionExito = signal('');

  infoPreventa = computed(() => calcularInfoPreventa(this.pelicula()));

  esFutura = computed(() => this.infoPreventa().esEstrenoFuturo);

  debeAsistirAdulto = computed(() => {
    const r = this.pelicula()?.restriccion_edad;
    return r === 13 || r === 18;
  });

  edadBadge = computed(() => {
    const r = this.pelicula()?.restriccion_edad;
    if (!r) return 'ATP';
    if (r >= 18) return '+18';
    if (r >= 13) return '+13';
    return `+${r}`;
  });

  formatosValidos = computed(() => {
    const permitidos = ['2D', '3D', '4D', '5D'];
    const formatos = this.pelicula()?.formatos ?? [];
    const filtrados = formatos.filter(f => permitidos.includes(f.toUpperCase()));
    return filtrados.length > 0 ? filtrados : ['2D'];
  });

  generosTexto = computed(() =>
    (this.pelicula()?.pelicula_generos ?? []).map(pg => pg.generos.nombre).join(', ')
  );

  async ngOnInit() {
    const id = this.route.snapshot.paramMap.get('id');
    if (!id) {
      this.router.navigate(['/peliculas']);
      return;
    }

    try {
      const data = await this.moviesService.obtenerPorId(id);
      this.pelicula.set(data as Movie);

      await this.cargarResenas(id);

      // Puntuaciones
      const puntosMap = await this.carteleraService.obtenerPuntuaciones();
      if (puntosMap.has(id)) {
        this.puntuacion.set(puntosMap.get(id)!);
      }

      // ¿Puede reseñar? (misma condición que la política de resenas; la base valida al publicar)
      const user = await this.auth.esperarPerfil();
      this.hayUsuario.set(!!user);
      if (user) {
        try {
          this.puedeResenar.set(await this.compraService.puedeResenar(id, user.id));
        } catch (e) {
          console.warn('No se pudo comprobar si podés reseñar:', e);
          this.puedeResenar.set(false);
        }
      }

      // Alertas
      if (user) {
        const suscrito = await this.alertasService.consultarSuscripcion(id, user.id);
        this.alertaSuscrita.set(suscrito);
      }
    } catch (e) {
      console.error('Error cargando detalle de película:', e);
    } finally {
      this.cargando.set(false);
    }
  }

  async cargarResenas(peliculaId: string) {
    this.estadoResenas.set('cargando');
    try {
      this.resenas.set(await this.reviewsService.listarPorPelicula(peliculaId));
      this.estadoResenas.set('ok');
    } catch (e) {
      this.resenas.set([]);
      if (esSinConexion(e)) {
        this.estadoResenas.set('sin_conexion');
      } else {
        console.error('No se pudieron cargar las reseñas:', e);
        this.estadoResenas.set('error');
      }
    }
  }

  reintentarResenas() {
    const id = this.pelicula()?.id;
    if (id) this.cargarResenas(id);
  }

  async publicarResena(datos: { puntuacion: number; comentario: string }) {
    const peli = this.pelicula();
    if (!peli) return;

    this.enviandoResena.set(true);
    try {
      await this.reviewsService.agregar({
        pelicula_id: peli.id,
        puntuacion: datos.puntuacion,
        comentario: datos.comentario,
      });

      this.notificacionExito.set('¡Tu reseña fue publicada con éxito!');
      this.toast.exito('Publicamos tu reseña.');
      await this.cargarResenas(peli.id);

      const puntosMap = await this.carteleraService.obtenerPuntuaciones();
      if (puntosMap.has(peli.id)) {
        this.puntuacion.set(puntosMap.get(peli.id)!);
      }

      setTimeout(() => this.notificacionExito.set(''), 5000);
    } catch (e: any) {
      // 42501 llega ya traducido ("Solo pueden reseñar quienes ya vieron la película."); el resto, con su mensaje real
      this.toast.error(e?.message || 'No pudimos guardar tu reseña.');
    } finally {
      this.enviandoResena.set(false);
    }
  }

  async solicitarAlerta() {
    const peli = this.pelicula();
    if (!peli) return;

    const user = this.auth.usuarioActual();
    if (!user) {
      this.router.navigate(['/auth/login'], {
        queryParams: { returnUrl: `/peliculas/${peli.id}` },
      });
      return;
    }

    // El mismo botón activa o quita la alerta
    const quitar = this.alertaSuscrita();
    try {
      if (quitar) {
        await this.carteleraService.quitarAlertaEstreno(peli.id, user.id);
        this.alertaSuscrita.set(false);
        this.notificacionExito.set('Quitamos la alerta de estreno.');
      } else {
        await this.alertasService.suscribirAlerta(peli.id, user.id);
        this.alertaSuscrita.set(true);
        this.notificacionExito.set('¡Alerta activada! Te avisaremos apenas abra la preventa.');
      }
      setTimeout(() => this.notificacionExito.set(''), 5000);
    } catch (e: any) {
      console.warn(quitar ? 'No se pudo quitar la alerta:' : 'Error al activar alerta:', e.message);
      this.toast.error(mensajeAlerta(e, quitar));
    }
  }
}
