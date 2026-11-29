import { Component, Input, Output, EventEmitter, computed } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Movie } from '../../../../core/models/movie.model';
import { HorarioFuncion, PuntuacionPelicula } from '../../../../core/services/cartelera.service';
import { calcularInfoPreventa } from '../../../../core/services/alertas-estreno.service';
import { ImgFallbackDirective } from '../../../../core/directives/img-fallback.directive';
import { DuracionPipe } from '../../../../core/pipes/duracion.pipe';
import { PrecioArsPipe } from '../../../../core/pipes/precio-ars.pipe';

@Component({
  selector: 'app-movie-card',
  standalone: true,
  imports: [RouterLink, ImgFallbackDirective, DuracionPipe, PrecioArsPipe],
  templateUrl: './movie-card.component.html',
  styleUrl: './movie-card.component.scss',
})
export class MovieCard {
  @Input({ required: true }) pelicula!: Movie;
  @Input() puntuacion?: PuntuacionPelicula;
  @Input() horarios: HorarioFuncion[] = [];
  @Input() esModoProximamente: boolean = false;
  @Input() alertaActivada: boolean = false;

  @Output() avisarme = new EventEmitter<string>();

  infoPreventa = computed(() => calcularInfoPreventa(this.pelicula));

  esEstreno = computed(() => {
    if (!this.pelicula?.fecha_estreno) return false;
    const dias = (Date.now() - new Date(this.pelicula.fecha_estreno).getTime()) / 86_400_000;
    return dias >= 0 && dias <= 14;
  });

  generosTexto = computed(() =>
    (this.pelicula?.pelicula_generos ?? []).map(pg => pg.generos.nombre).join(' · ')
  );

  edadTexto = computed(() => {
    const edad = this.pelicula?.restriccion_edad;
    if (!edad) return 'ATP';
    if (edad >= 18) return '+18';
    if (edad >= 13) return '+13';
    return `+${edad}`;
  });

  formatosValidos = computed(() => {
    const permitidos = ['2D', '3D', '4D', '5D'];
    const formatos = this.pelicula?.formatos ?? [];
    const filtrados = formatos.filter(f => permitidos.includes(f.toUpperCase()));
    return filtrados.length > 0 ? filtrados : ['2D'];
  });

  solicitarAlerta(event: Event) {
    event.preventDefault();
    event.stopPropagation();
    this.avisarme.emit(this.pelicula.id);
  }
}
