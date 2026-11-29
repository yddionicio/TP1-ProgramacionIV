import { Component, OnInit, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { AdminService, SalaAdmin, ButacaAdmin } from '../../../core/services/admin.service';

export interface FilaAgrupada {
  letra: string;
  esVip: boolean;
  bloqueIzq: ButacaAdmin[];
  bloqueCentro: ButacaAdmin[];
  bloqueDer: ButacaAdmin[];
}

@Component({
  selector: 'app-salas',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './salas.component.html',
  styleUrl: './salas.component.scss',
})
export class SalasComponent implements OnInit {
  private adminService = inject(AdminService);

  cargando = signal(true);
  cargandoButacas = signal(false);
  salas = signal<SalaAdmin[]>([]);
  salaSeleccionada = signal<SalaAdmin | null>(null);
  butacas = signal<ButacaAdmin[]>([]);

  // Detalle de butaca hover/clic
  butacaHover = signal<ButacaAdmin | null>(null);

  // Estadísticas calculadas de la sala
  totalButacas = computed(() => this.butacas().length);
  totalNormales = computed(() => this.butacas().filter((b) => b.tipo === 'normal').length);
  totalVip = computed(() => this.butacas().filter((b) => b.tipo === 'vip').length);
  totalAccesibles = computed(() => this.butacas().filter((b) => b.tipo === 'accesible').length);

  // Agrupamiento de butacas por fila y bloques (4 / 20 / 4)
  filasAgrupadas = computed<FilaAgrupada[]>(() => {
    const list = this.butacas();
    if (!list.length) return [];

    // Agrupar por fila
    const map = new Map<string, ButacaAdmin[]>();
    for (const b of list) {
      if (!map.has(b.fila)) {
        map.set(b.fila, []);
      }
      map.get(b.fila)!.push(b);
    }

    // Ordenar filas (A -> T)
    const filasOrdenadas = Array.from(map.keys()).sort();

    return filasOrdenadas.map((letra) => {
      const asientos = (map.get(letra) || []).sort((a, b) => a.numero - b.numero);
      const esVip = ['R', 'S', 'T'].includes(letra.toUpperCase());

      // Separación en bloques (4 izq / 20 centro / 4 der o proporcional)
      const bloqueIzq: ButacaAdmin[] = [];
      const bloqueCentro: ButacaAdmin[] = [];
      const bloqueDer: ButacaAdmin[] = [];

      for (const b of asientos) {
        if (b.numero <= 4) {
          bloqueIzq.push(b);
        } else if (b.numero <= 24) {
          bloqueCentro.push(b);
        } else {
          bloqueDer.push(b);
        }
      }

      return {
        letra,
        esVip,
        bloqueIzq,
        bloqueCentro,
        bloqueDer,
      };
    });
  });

  async ngOnInit(): Promise<void> {
    await this.cargarSalas();
  }

  async cargarSalas(): Promise<void> {
    this.cargando.set(true);
    try {
      const data = await this.adminService.listarSalas();
      this.salas.set(data);
      if (data.length > 0) {
        await this.seleccionarSala(data[0]);
      }
    } catch (err) {
      console.error('Error al cargar salas:', err);
    } finally {
      this.cargando.set(false);
    }
  }

  async seleccionarSala(sala: SalaAdmin): Promise<void> {
    this.salaSeleccionada.set(sala);
    this.cargandoButacas.set(true);
    try {
      const data = await this.adminService.obtenerButacasPorSala(sala.id);
      this.butacas.set(data);
    } catch (err) {
      console.error('Error al cargar butacas de sala:', err);
    } finally {
      this.cargandoButacas.set(false);
    }
  }
}
