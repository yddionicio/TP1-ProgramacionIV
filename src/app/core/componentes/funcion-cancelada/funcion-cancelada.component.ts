import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';

/**
 * Estado "Función cancelada" para quien entra por enlace directo al mapa o al checkout de una función que el
 * cine canceló: explica el motivo y lleva a las demás funciones de la misma película. No deja avanzar.
 */
@Component({
  selector: 'app-funcion-cancelada',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './funcion-cancelada.component.html',
  styleUrl: './funcion-cancelada.component.scss',
})
export class FuncionCanceladaComponent {
  peliculaId = input<string | null>(null);
  pelicula = input<string | null>(null);
  motivo = input<string | null>(null);
}
