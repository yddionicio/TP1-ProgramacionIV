import { Component, ElementRef, afterNextRender, computed, effect, inject, input, signal, viewChild, Injector } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ReviewsService } from '../../../../core/services/reviews.service';
import { ToastService } from '../../../../core/services/toast.service';
import { FechaLocalPipe } from '../../../../core/pipes/fecha-local.pipe';
import { ImgFallbackDirective } from '../../../../core/directives/img-fallback.directive';
import { ReviewForm } from '../../../movies/components/review-form/review-form.component';
import { Comprobante } from '../../../../core/utils/comprobante';

/** Película vista: una por película aunque haya varias compras (se toma la última función). */
export interface PeliculaVista {
  peliculaId: string;
  nombre: string;
  imagenUrl: string | null;
  fechaVista: string;
  sala: string;
  veces: number;
}

interface ResenaPropia {
  puntuacion: number;
  comentario: string;
}

/**
 * "Mis películas" (RF-35): películas de compras confirmadas cuya función ya terminó
 * (inicio + duración <= hora del servidor), con póster, fecha y calificación propia.
 */
@Component({
  selector: 'app-mis-peliculas',
  standalone: true,
  imports: [RouterLink, FechaLocalPipe, ImgFallbackDirective, ReviewForm],
  templateUrl: './mis-peliculas.component.html',
  styleUrl: './mis-peliculas.component.scss',
  host: { '(document:keydown.escape)': 'cerrarResena()' },
})
export class MisPeliculasComponent {
  private reviewsService = inject(ReviewsService);
  private toast = inject(ToastService);
  private injector = inject(Injector);

  compras = input.required<Comprobante[]>();
  ahoraServidor = input.required<number>();
  usuarioId = input.required<string>();
  cargando = input<boolean>(false);
  error = input<string | null>(null);

  resenas = signal<Map<string, ResenaPropia>>(new Map());
  cargandoResenas = signal(false);
  peliculaAResenar = signal<PeliculaVista | null>(null);
  guardandoResena = signal(false);
  private panelResena = viewChild<ElementRef<HTMLElement>>('panelResena');
  private focoPrevio: HTMLElement | null = null;

  vistas = computed<PeliculaVista[]>(() => {
    const porPelicula = new Map<string, PeliculaVista>();
    for (const c of this.compras()) {
      if (c.estado !== 'confirmada' || !c.peliculaId || !c.fechaHora) continue;
      const fin = new Date(c.fechaHora).getTime() + (c.duracionMin ?? 0) * 60_000;
      if (fin > this.ahoraServidor()) continue;
      const previa = porPelicula.get(c.peliculaId);
      if (!previa) {
        porPelicula.set(c.peliculaId, { peliculaId: c.peliculaId, nombre: c.pelicula, imagenUrl: c.imagenUrl, fechaVista: c.fechaHora, sala: c.sala, veces: 1 });
      } else {
        previa.veces++;
        if (new Date(c.fechaHora) > new Date(previa.fechaVista)) {
          previa.fechaVista = c.fechaHora;
          previa.sala = c.sala;
        }
      }
    }
    return [...porPelicula.values()].sort((a, b) => new Date(b.fechaVista).getTime() - new Date(a.fechaVista).getTime());
  });

  constructor() {
    // Calificación propia de cada película vista
    effect(() => {
      const ids = this.vistas().map((v) => v.peliculaId);
      const usuario = this.usuarioId();
      if (ids.length === 0) return;
      this.cargandoResenas.set(true);
      Promise.all(ids.map(async (id) => [id, await this.reviewsService.obtenerResenaDeUsuario(id, usuario)] as const))
        .then((pares) => {
          const m = new Map<string, ResenaPropia>();
          for (const [id, r] of pares) if (r) m.set(id, { puntuacion: r.puntuacion, comentario: r.comentario });
          this.resenas.set(m);
        })
        .catch((e) => console.warn('No se pudieron leer tus reseñas:', e))
        .finally(() => this.cargandoResenas.set(false));
    });
  }

  estrellas(n: number): boolean[] {
    return [1, 2, 3, 4, 5].map((i) => i <= n);
  }

  abrirResena(p: PeliculaVista): void {
    this.focoPrevio = document.activeElement as HTMLElement | null;
    this.peliculaAResenar.set(p);
    afterNextRender(() => this.panelResena()?.nativeElement.querySelector<HTMLElement>('button, textarea')?.focus(), {
      injector: this.injector,
    });
  }

  cerrarResena(): void {
    if (!this.peliculaAResenar() || this.guardandoResena()) return;
    this.peliculaAResenar.set(null);
    this.focoPrevio?.focus();
  }

  async guardarResena(datos: { puntuacion: number; comentario: string }): Promise<void> {
    const p = this.peliculaAResenar();
    if (!p) return;
    this.guardandoResena.set(true);
    try {
      await this.reviewsService.agregar({ pelicula_id: p.peliculaId, puntuacion: datos.puntuacion, comentario: datos.comentario.trim() });
      this.resenas.update((m) => new Map(m).set(p.peliculaId, { puntuacion: datos.puntuacion, comentario: datos.comentario.trim() }));
      this.toast.exito(`Guardamos tu reseña de ${p.nombre}.`);
      this.guardandoResena.set(false);
      this.cerrarResena();
    } catch (e: any) {
      console.error('Error al guardar la reseña desde Mis películas:', e);
      this.toast.error('No pudimos guardar tu reseña. Probá de nuevo.');
      this.guardandoResena.set(false);
    }
  }
}
