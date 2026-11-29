import { Component, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';

/** Página 404: reemplaza la redirección silenciosa a /peliculas para rutas inexistentes. */
@Component({
  selector: 'app-no-encontrada',
  standalone: true,
  imports: [RouterLink],
  template: `
    <section class="no-encontrada" aria-labelledby="titulo-404">
      <span class="codigo" aria-hidden="true">404</span>
      <h1 id="titulo-404" class="titulo">No encontramos esta página</h1>
      <p class="texto">
        La dirección <code>{{ ruta }}</code> no existe o cambió de lugar.
      </p>
      <div class="acciones">
        @if (enPanel) {
          <a routerLink="/admin/dashboard" class="btn-secundario">
            <span class="material-symbols-outlined" aria-hidden="true">shield_person</span>
            <span>Volver al panel</span>
          </a>
        }
        <a routerLink="/peliculas" class="btn-primario">
          <span class="material-symbols-outlined" aria-hidden="true">home</span>
          <span>Volver al inicio</span>
        </a>
      </div>
    </section>
  `,
  styles: `
    .no-encontrada {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: var(--espacio-3);
      max-width: 560px;
      margin: 0 auto;
      padding: var(--espacio-6) var(--espacio-3);
      text-align: center;
    }
    .codigo {
      font-family: var(--fuente-titulo);
      font-size: clamp(4rem, 18vw, 7rem);
      font-weight: 800;
      line-height: 1;
      color: var(--color-primario);
      text-shadow: var(--resplandor-primario);
    }
    .titulo {
      margin: 0;
      font-family: var(--fuente-titulo);
      font-size: 1.5rem;
      color: var(--color-texto);
    }
    .texto {
      margin: 0;
      color: var(--color-texto-atenuado);
      overflow-wrap: anywhere;
    }
    code {
      color: var(--color-texto);
    }
    .acciones {
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: var(--espacio-2);
    }
    .btn-primario,
    .btn-secundario {
      display: inline-flex;
      align-items: center;
      gap: var(--espacio-1);
      min-height: 44px;
      padding: 0 var(--espacio-4);
      border-radius: var(--radio-md);
      font-weight: 700;
      text-decoration: none;
      color: var(--color-primario-contraste);
      background: var(--color-primario);
    }
    .btn-secundario {
      color: var(--color-texto);
      background: var(--color-superficie-alt);
      border: 1px solid var(--color-borde-fuerte);
    }
    .btn-primario:focus-visible,
    .btn-secundario:focus-visible {
      outline: 2px solid var(--color-primario);
      outline-offset: 3px;
    }
  `,
})
export class NoEncontradaComponent {
  readonly ruta = inject(Router).url;
  /** Dentro de /admin se ofrece también volver al panel. */
  readonly enPanel = this.ruta.startsWith('/admin');
}
