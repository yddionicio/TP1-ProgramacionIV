import { Component, computed, input, output } from '@angular/core';
import { DatePipe } from '@angular/common';
import { ResenaPublica } from '../../../../core/models/review.model';
import { EstadoSinConexionComponent } from '../../../../core/componentes/estado-sin-conexion/estado-sin-conexion.component';

/** Resultado de cargar las reseñas: distinto "sin reseñas" (ok con lista vacía) de "sin conexión" y de "error". */
export type EstadoResenas = 'cargando' | 'ok' | 'sin_conexion' | 'error';

@Component({
  selector: 'app-review-list',
  standalone: true,
  imports: [DatePipe, EstadoSinConexionComponent],
  templateUrl: './review-list.component.html',
  styleUrl: './review-list.component.scss',
})
export class ReviewList {
  // Input con signal: en zoneless, un computed sobre un @Input común no se recalcula al cambiar.
  resenas = input.required<ResenaPublica[]>();
  estado = input<EstadoResenas>('ok');
  /** true si se muestran reseñas guardadas sin conexión (pueden estar desactualizadas). */
  desactualizadas = input<boolean>(false);
  reintentar = output<void>();

  promedio = computed(() => {
    const lista = this.resenas();
    if (lista.length === 0) return 0;
    return lista.reduce((acc, r) => acc + (r.puntuacion || 0), 0) / lista.length;
  });

  /** "Maria G." a partir de la vista resenas_publicas. */
  autor(r: ResenaPublica): string {
    if (!r.autor_nombre) return 'Espectador';
    return r.autor_inicial ? `${r.autor_nombre} ${r.autor_inicial}.` : r.autor_nombre;
  }
}
