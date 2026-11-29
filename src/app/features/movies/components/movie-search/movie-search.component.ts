import { Component, EventEmitter, Input, Output, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { debounceTime, distinctUntilChanged } from 'rxjs';

export interface FiltroPeliculas {
  texto?: string;
  generos?: string[];
}

@Component({
  selector: 'app-movie-search',
  standalone: true,
  imports: [ReactiveFormsModule],
  templateUrl: './movie-search.component.html',
  styleUrl: './movie-search.component.scss',
})
export class MovieSearch {
  @Input() listaGeneros: string[] = [];
  @Output() filtrar = new EventEmitter<FiltroPeliculas>();

  buscadorControl = new FormControl('');
  generosSeleccionados = signal<string[]>([]);

  constructor() {
    this.buscadorControl.valueChanges
      .pipe(debounceTime(250), distinctUntilChanged())
      .subscribe(texto => {
        this.emitirFiltro(texto ?? '');
      });
  }

  toggleGenero(genero: string) {
    const actuales = this.generosSeleccionados();
    if (actuales.includes(genero)) {
      this.generosSeleccionados.set(actuales.filter(g => g !== genero));
    } else {
      this.generosSeleccionados.set([...actuales, genero]);
    }
    this.emitirFiltro(this.buscadorControl.value ?? '');
  }

  limpiarGeneros() {
    this.generosSeleccionados.set([]);
    this.emitirFiltro(this.buscadorControl.value ?? '');
  }

  esGeneroActivo(genero: string): boolean {
    return this.generosSeleccionados().includes(genero);
  }

  private emitirFiltro(texto: string) {
    this.filtrar.emit({
      texto: texto.trim(),
      generos: this.generosSeleccionados(),
    });
  }
}
