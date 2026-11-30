import { Component, input, output } from '@angular/core';

/**
 * Estado "Sin conexión" (distinto de "vacío" y de "error"): explica que no hay red y ofrece reintentar.
 * Lo usan las pantallas que dependen de la base cuando el navegador está sin conexión.
 */
@Component({
  selector: 'app-estado-sin-conexion',
  standalone: true,
  templateUrl: './estado-sin-conexion.component.html',
  styleUrl: './estado-sin-conexion.component.scss',
})
export class EstadoSinConexionComponent {
  titulo = input<string>('Sin conexión');
  mensaje = input.required<string>();
  /** true mientras se vuelve a consultar (deshabilita el botón). */
  reintentando = input<boolean>(false);
  reintentar = output<void>();
}
