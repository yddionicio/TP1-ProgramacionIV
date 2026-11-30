import { Component, OnInit, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AdminService, SalaAdmin, ButacaAdmin } from '../../../core/services/admin.service';
import { ToastService } from '../../../core/services/toast.service';
import { DialogoConfirmacionComponent } from '../../../core/componentes/dialogo-confirmacion/dialogo-confirmacion.component';
import { BLOQUES_ACCESIBLES, BLOQUES_NORMALES, ORDEN_FILAS } from '../../compra/mapa-butacas/mapa-butacas.component';

export type TipoButaca = 'normal' | 'accesible' | 'vip';

export interface FilaAgrupada {
  letra: string;
  esAccesible: boolean;
  butacas: ButacaAdmin[];
  bloqueIzq: ButacaAdmin[];
  bloqueCentro: ButacaAdmin[];
  bloqueDer: ButacaAdmin[];
}

/** Cambio de tipo pendiente de confirmar para una fila. */
interface CambioFila {
  fila: FilaAgrupada;
  tipo: TipoButaca;
  /** Butacas que cambian (no tienen ventas futuras y hoy son de otro tipo). */
  aCambiar: ButacaAdmin[];
  /** Butacas vendidas para funciones futuras: no se tocan. */
  bloqueadas: ButacaAdmin[];
}

const ETIQUETA_TIPO: Record<TipoButaca, string> = { normal: 'normal', accesible: 'accesible', vip: 'VIP' };

@Component({
  selector: 'app-salas',
  standalone: true,
  imports: [CommonModule, FormsModule, DialogoConfirmacionComponent],
  templateUrl: './salas.component.html',
  styleUrl: './salas.component.scss',
})
export class SalasComponent implements OnInit {
  private adminService = inject(AdminService);
  private toast = inject(ToastService);

  readonly etiquetaTipo = ETIQUETA_TIPO;
  readonly tipos: TipoButaca[] = ['normal', 'accesible', 'vip'];

  cargando = signal(true);
  error = signal<string | null>(null);
  cargandoButacas = signal(false);
  salas = signal<SalaAdmin[]>([]);
  salaSeleccionada = signal<SalaAdmin | null>(null);
  butacas = signal<ButacaAdmin[]>([]);
  butacaHover = signal<ButacaAdmin | null>(null);

  // Estado de la sala (columna salas.activa, pendiente de base hasta que exista)
  estadoDisponible = signal(false);
  estadoDetalle = signal<string | null>(null);
  salaACambiarEstado = signal<SalaAdmin | null>(null);
  guardando = signal(false);

  // Cambio de tipo por fila
  filaEditando = signal<string | null>(null);
  tipoElegido = signal<TipoButaca>('normal');
  calculando = signal(false);
  cambioPendiente = signal<CambioFila | null>(null);

  totalButacas = computed(() => this.butacas().length);
  totalNormales = computed(() => this.butacas().filter((b) => b.tipo === 'normal').length);
  totalVip = computed(() => this.butacas().filter((b) => b.tipo === 'vip').length);
  totalAccesibles = computed(() => this.butacas().filter((b) => b.tipo === 'accesible').length);
  /** Filas reales de la sala (la J y la K forman una sola fila accesible: 19 letras). */
  totalFilas = computed(() => new Set(this.butacas().map((b) => b.fila)).size);
  /** La nota de la fila accesible (J y K) solo tiene sentido si la sala tiene esas filas. */
  hayFilaAccesible = computed(() => this.butacas().some((b) => b.fila === 'J'));

  /** Mismo armado que el mapa del cliente: bloques 4-20-4 y la fila J en 2-10-2. */
  filasAgrupadas = computed<FilaAgrupada[]>(() => {
    const todas = this.butacas();
    if (!todas.length) return [];
    const letras = [...ORDEN_FILAS, ...[...new Set(todas.map((b) => b.fila))].filter((l) => !(ORDEN_FILAS as readonly string[]).includes(l)).sort()];
    return letras
      .map((letra) => {
        const esAccesible = letra === 'J';
        const bloques = esAccesible ? BLOQUES_ACCESIBLES : BLOQUES_NORMALES;
        const fila = todas.filter((b) => b.fila === letra).sort((a, b) => a.numero - b.numero);
        return {
          letra,
          esAccesible,
          butacas: fila,
          bloqueIzq: fila.slice(0, bloques[0]),
          bloqueCentro: fila.slice(bloques[0], bloques[0] + bloques[1]),
          bloqueDer: fila.slice(bloques[0] + bloques[1]),
        };
      })
      .filter((f) => f.butacas.length > 0);
  });

  async ngOnInit(): Promise<void> {
    await this.cargarSalas();
  }

  async cargarSalas(): Promise<void> {
    this.cargando.set(true);
    this.error.set(null);
    try {
      const [data, estado] = await Promise.all([this.adminService.listarSalas(), this.adminService.salasTieneEstado()]);
      this.salas.set(data);
      this.estadoDisponible.set(estado.existe);
      this.estadoDetalle.set(estado.detalle ?? null);
      const actual = this.salaSeleccionada();
      const elegir = data.find((s) => s.id === actual?.id) ?? data[0];
      if (elegir) await this.seleccionarSala(elegir);
    } catch (err: any) {
      console.error('Error al cargar salas:', err);
      this.error.set(err?.message ? `No pudimos cargar las salas: ${err.message}` : 'No pudimos cargar las salas.');
    } finally {
      this.cargando.set(false);
    }
  }

  async seleccionarSala(sala: SalaAdmin): Promise<void> {
    this.salaSeleccionada.set(sala);
    this.filaEditando.set(null);
    this.cargandoButacas.set(true);
    try {
      this.butacas.set(await this.adminService.obtenerButacasPorSala(sala.id));
    } catch (err) {
      console.error('Error al cargar butacas de sala:', err);
      this.toast.error('No pudimos cargar las butacas de la sala.');
    } finally {
      this.cargandoButacas.set(false);
    }
  }

  // ---------- Cambio de tipo por fila ----------
  editarFila(fila: FilaAgrupada): void {
    this.filaEditando.set(this.filaEditando() === fila.letra ? null : fila.letra);
    const tipos = new Set(fila.butacas.map((b) => b.tipo));
    this.tipoElegido.set(tipos.size === 1 ? fila.butacas[0].tipo : 'normal');
  }

  /** Calcula qué butacas cambian y cuáles quedan bloqueadas por ventas futuras, y abre la confirmación. */
  async prepararCambio(fila: FilaAgrupada): Promise<void> {
    this.calculando.set(true);
    try {
      const tipo = this.tipoElegido();
      const candidatas = fila.butacas.filter((b) => b.tipo !== tipo);
      const vendidas = await this.adminService.butacasVendidasFuturas(candidatas.map((b) => b.id));
      const cambio: CambioFila = {
        fila,
        tipo,
        aCambiar: candidatas.filter((b) => !vendidas.has(b.id)),
        bloqueadas: candidatas.filter((b) => vendidas.has(b.id)),
      };
      if (cambio.aCambiar.length === 0) {
        this.toast.aviso(
          cambio.bloqueadas.length
            ? `No hay butacas para cambiar: las ${cambio.bloqueadas.length} restantes de la fila ${fila.letra} están vendidas para funciones futuras.`
            : `Todas las butacas de la fila ${fila.letra} ya son ${ETIQUETA_TIPO[tipo]}.`
        );
        return;
      }
      this.cambioPendiente.set(cambio);
    } catch (err: any) {
      console.error('No se pudo preparar el cambio de tipo:', err);
      this.toast.error(err?.message ? `No pudimos revisar las ventas de la fila: ${err.message}` : 'No pudimos revisar las ventas de la fila.');
    } finally {
      this.calculando.set(false);
    }
  }

  nombreTipo(t: string): string {
    return ETIQUETA_TIPO[t as TipoButaca] ?? t;
  }

  nombresButacas(lista: ButacaAdmin[]): string {
    return lista.map((b) => `${b.fila}${b.numero}`).join(', ');
  }

  async confirmarCambio(): Promise<void> {
    const c = this.cambioPendiente();
    if (!c) return;
    this.guardando.set(true);
    try {
      const n = await this.adminService.cambiarTipoButacas(c.aCambiar.map((b) => b.id), c.tipo);
      this.toast.exito(`Cambiamos ${n} ${n === 1 ? 'butaca' : 'butacas'} de la fila ${c.fila.letra} a ${ETIQUETA_TIPO[c.tipo]}.`);
      this.cambioPendiente.set(null);
      this.filaEditando.set(null);
      const sala = this.salaSeleccionada();
      if (sala) await this.seleccionarSala(sala);
    } catch (err: any) {
      console.error('Error al cambiar el tipo de butacas:', err);
      this.toast.error(err?.message ? `No se pudo cambiar el tipo: ${err.message}` : 'No se pudo cambiar el tipo de las butacas.');
    } finally {
      this.guardando.set(false);
    }
  }

  // ---------- Activar / desactivar sala ----------
  /** Funciones futuras de la sala que se va a desactivar (siguen programadas). */
  funcionesFuturasSala = signal(0);
  revisandoEstado = signal(false);

  async pedirCambioEstado(sala: SalaAdmin): Promise<void> {
    this.revisandoEstado.set(true);
    try {
      this.funcionesFuturasSala.set(sala.activa === false ? 0 : await this.adminService.contarFuncionesFuturasDeSala(sala.id));
      this.salaACambiarEstado.set(sala);
    } catch (err: any) {
      this.toast.error(err?.message ? `No pudimos revisar las funciones de la sala: ${err.message}` : 'No pudimos revisar las funciones de la sala.');
    } finally {
      this.revisandoEstado.set(false);
    }
  }

  async confirmarEstadoSala(): Promise<void> {
    const sala = this.salaACambiarEstado();
    if (!sala) return;
    this.guardando.set(true);
    try {
      const nueva = !(sala.activa ?? true);
      await this.adminService.cambiarEstadoSala(sala.id, nueva);
      this.toast.exito(`${sala.nombre} quedó ${nueva ? 'activa' : 'desactivada'}.`);
      this.salaACambiarEstado.set(null);
      await this.cargarSalas();
    } catch (err: any) {
      console.error('Error al cambiar el estado de la sala:', err);
      this.toast.error(err?.message ? `No se pudo cambiar el estado: ${err.message}` : 'No se pudo cambiar el estado de la sala.');
    } finally {
      this.guardando.set(false);
    }
  }
}
