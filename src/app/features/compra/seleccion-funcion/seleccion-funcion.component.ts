import { Component, OnInit, signal, computed, inject } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { CommonModule } from '@angular/common';
import { FuncionesService } from '../../../core/services/funciones.service';
import { MoviesService } from '../../../core/services/movies.service';
import { Funcion } from '../../../core/models/funcion.model';
import { Movie } from '../../../core/models/movie.model';
import { FechaLocalPipe } from '../../../core/pipes/fecha-local.pipe';
import { PrecioArsPipe } from '../../../core/pipes/precio-ars.pipe';

import { ImgFallbackDirective } from '../../../core/directives/img-fallback.directive';
@Component({
  selector: 'app-seleccion-funcion',
  standalone: true,
  imports: [CommonModule, RouterLink, FechaLocalPipe, PrecioArsPipe, ImgFallbackDirective],
  templateUrl: './seleccion-funcion.component.html',
  styleUrl: './seleccion-funcion.component.scss',
})
export class SeleccionFuncionComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private funcionesService = inject(FuncionesService);
  private moviesService = inject(MoviesService);

  cargando = signal(true);
  pelicula = signal<Movie | null>(null);
  funciones = signal<Funcion[]>([]);
  diaSeleccionado = signal<string | null>(null);
  dias = signal<{ ymd: string; diaSemana: string; diaMes: string }[]>([]);

  funcionesDelDia = computed(() => {
    const sel = this.diaSeleccionado();
    if (!sel) return [];
    return this.funciones().filter((f) => f.fecha_hora.startsWith(sel));
  });

  async ngOnInit() {
    const peliculaId = this.route.snapshot.paramMap.get('peliculaId')!;
    try {
      const [peliData, funcionesData] = await Promise.all([
        this.moviesService.obtenerPorId(peliculaId),
        this.funcionesService.listarPorPelicula(peliculaId),
      ]);

      this.pelicula.set(peliData as Movie);
      this.funciones.set(funcionesData as Funcion[]);

      const nombresDias = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
      const diasUnicosYmd = [...new Set(funcionesData.map((f: any) => f.fecha_hora.slice(0, 10)))];

      const listaDias = diasUnicosYmd.map((ymd) => {
        const partes = ymd.split('-');
        const fecha = new Date(Number(partes[0]), Number(partes[1]) - 1, Number(partes[2]));
        return {
          ymd,
          diaSemana: nombresDias[fecha.getDay()],
          diaMes: `${fecha.getDate()}/${fecha.getMonth() + 1}`,
        };
      });

      this.dias.set(listaDias);
      if (listaDias.length > 0) {
        this.diaSeleccionado.set(listaDias[0].ymd);
      }
    } catch (e) {
      console.error('Error al cargar funciones:', e);
    } finally {
      this.cargando.set(false);
    }
  }

  elegir(funcionId: string) {
    this.router.navigate(['/compra', funcionId, 'butacas']);
  }

  esPreventa(f: Funcion): boolean {
    if (!f.precio_preventa) return false;
    if (!f.fin_preventa) return true;
    return new Date(f.fin_preventa).getTime() > Date.now();
  }

  precioVigente(f: Funcion): number {
    return this.funcionesService.precioVigente(f as any);
  }
}
