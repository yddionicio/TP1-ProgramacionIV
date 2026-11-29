import {
  Component,
  ElementRef,
  OnDestroy,
  afterNextRender,
  input,
  output,
  viewChild,
} from '@angular/core';

let contadorDialogos = 0;

/**
 * Diálogo de confirmación propio y accesible (reemplaza a window.confirm()).
 * - role="alertdialog" + aria-modal, título y descripción enlazados.
 * - Al abrir enfoca "Cancelar" (la opción segura); Tab queda atrapado dentro del diálogo.
 * - Escape o click en el fondo cancelan; al cerrar, el foco vuelve a donde estaba.
 * El mensaje se proyecta como contenido.
 */
@Component({
  selector: 'app-dialogo-confirmacion',
  standalone: true,
  templateUrl: './dialogo-confirmacion.component.html',
  styleUrl: './dialogo-confirmacion.component.scss',
  host: { '(document:keydown)': 'alPresionarTecla($event)' },
})
export class DialogoConfirmacionComponent implements OnDestroy {
  titulo = input.required<string>();
  icono = input<string>('warning');
  textoConfirmar = input<string>('Eliminar');
  iconoConfirmar = input<string>('delete');
  textoCancelar = input<string>('Cancelar');
  textoProcesando = input<string>('Procesando...');
  procesando = input<boolean>(false);

  confirmar = output<void>();
  cancelar = output<void>();

  readonly idTitulo = `dialogo-titulo-${++contadorDialogos}`;
  readonly idDescripcion = `dialogo-descripcion-${contadorDialogos}`;

  private panel = viewChild<ElementRef<HTMLElement>>('panel');
  private botonCancelar = viewChild<ElementRef<HTMLButtonElement>>('botonCancelar');
  private focoPrevio: HTMLElement | null =
    typeof document !== 'undefined' ? (document.activeElement as HTMLElement | null) : null;

  constructor() {
    afterNextRender(() => this.botonCancelar()?.nativeElement.focus());
  }

  ngOnDestroy(): void {
    // Devolver el foco al elemento que abrió el diálogo (si sigue en la página)
    if (this.focoPrevio && document.contains(this.focoPrevio)) this.focoPrevio.focus();
  }

  pedirCancelar(): void {
    if (!this.procesando()) this.cancelar.emit();
  }

  alPresionarTecla(e: KeyboardEvent): void {
    if (e.key === 'Escape') {
      e.preventDefault();
      this.pedirCancelar();
      return;
    }
    if (e.key !== 'Tab') return;
    const enfocables = Array.from(
      this.panel()?.nativeElement.querySelectorAll<HTMLElement>('button:not([disabled])') ?? []
    );
    if (enfocables.length === 0) return;
    const primero = enfocables[0];
    const ultimo = enfocables[enfocables.length - 1];
    const activo = document.activeElement;
    if (e.shiftKey && (activo === primero || !this.panel()?.nativeElement.contains(activo))) {
      e.preventDefault();
      ultimo.focus();
    } else if (!e.shiftKey && (activo === ultimo || !this.panel()?.nativeElement.contains(activo))) {
      e.preventDefault();
      primero.focus();
    }
  }
}
