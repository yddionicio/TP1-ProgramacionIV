import { Component, OnInit, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import {
  AdminService,
  FuncionAdmin,
  PeliculaAdmin,
  SalaAdmin,
  ResultadoProgramacion,
} from '../../../core/services/admin.service';
import { FechaLocalPipe } from '../../../core/pipes/fecha-local.pipe';
import { PrecioArsPipe } from '../../../core/pipes/precio-ars.pipe';

import { ToastService } from '../../../core/services/toast.service';
import { DialogoConfirmacionComponent } from '../../../core/componentes/dialogo-confirmacion/dialogo-confirmacion.component';
@Component({
  selector: 'app-funciones',
  standalone: true,
  imports: [DialogoConfirmacionComponent, CommonModule, FormsModule, FechaLocalPipe, PrecioArsPipe],
  templateUrl: './funciones.component.html',
  styleUrl: './funciones.component.scss',
})
export class FuncionesComponent implements OnInit {
  private adminService = inject(AdminService);
  private toast = inject(ToastService);

  cargando = signal(true);
  ejecutandoRpc = signal(false);
  /** Parámetros de la última tanda programada con éxito: evita volver a enviar la misma (duplicaría funciones). */
  private ultimaTandaProgramada: string | null = null;

  funciones = signal<FuncionAdmin[]>([]);
  peliculas = signal<PeliculaAdmin[]>([]);
  salas = signal<SalaAdmin[]>([]);

  // Filtros de listado
  filtroPeliculaId = signal<string>('');
  filtroSalaId = signal<string>('');

  funcionesFiltradas = computed(() => {
    let list = this.funciones();
    const pId = this.filtroPeliculaId();
    const sId = this.filtroSalaId();

    if (pId) {
      list = list.filter((f) => f.pelicula_id === pId);
    }
    if (sId) {
      list = list.filter((f) => f.sala_id === sId);
    }
    return list;
  });

  // Modal Programación Masiva RPC
  modalProgramarAbierto = signal(false);

  // Campos del formulario RPC
  formPeliculaId = '';
  // 0=domingo..6=sábado
  diasSemanaDisponibles = [
    { num: 1, label: 'Lunes' },
    { num: 2, label: 'Martes' },
    { num: 3, label: 'Miércoles' },
    { num: 4, label: 'Jueves' },
    { num: 5, label: 'Viernes' },
    { num: 6, label: 'Sábado' },
    { num: 0, label: 'Domingo' },
  ];
  formDiasSemanaSeleccionados: number[] = [4, 5, 6, 0]; // Jueves a Domingo por defecto

  // Selector de Hora y Minutos (SIN input type=time)
  horasDisponibles = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'));
  minutosDisponibles = ['00', '15', '30', '45'];
  formHora = '20';
  formMinutos = '00';

  // Selectores de Fecha Desde (SIN date picker nativo)
  dias = Array.from({ length: 31 }, (_, i) => i + 1);
  meses = [
    { num: 1, nombre: 'Enero' },
    { num: 2, nombre: 'Febrero' },
    { num: 3, nombre: 'Marzo' },
    { num: 4, nombre: 'Abril' },
    { num: 5, nombre: 'Mayo' },
    { num: 6, nombre: 'Junio' },
    { num: 7, nombre: 'Julio' },
    { num: 8, nombre: 'Agosto' },
    { num: 9, nombre: 'Septiembre' },
    { num: 10, nombre: 'Octubre' },
    { num: 11, nombre: 'Noviembre' },
    { num: 12, nombre: 'Diciembre' },
  ];
  /** Año actual y el siguiente, calculados desde la fecha actual (antes estaban fijos en [2026, 2027]). */
  anios = [new Date().getFullYear(), new Date().getFullYear() + 1];

  formDesdeDia = 1;
  formDesdeMes = 1;
  formDesdeAnio = new Date().getFullYear();

  formHastaDia = 15;
  formHastaMes = 1;
  formHastaAnio = new Date().getFullYear();

  formPrecioBase = 9500;

  // Resultado de la programación
  resultadoRpc = signal<ResultadoProgramacion | null>(null);

  // Eliminación
  funcionAEliminar = signal<FuncionAdmin | null>(null);

  async ngOnInit(): Promise<void> {
    await this.cargarTodo();
  }

  async cargarTodo(): Promise<void> {
    this.cargando.set(true);
    try {
      const [funcs, pelis, sls] = await Promise.all([
        this.adminService.listarFunciones(),
        this.adminService.listarPeliculas(),
        this.adminService.listarSalas(),
      ]);
      this.funciones.set(funcs);
      this.peliculas.set(pelis);
      this.salas.set(sls);
    } catch (err) {
      console.error('Error al cargar datos de funciones:', err);
    } finally {
      this.cargando.set(false);
    }
  }

  abrirModalProgramar(): void {
    this.resultadoRpc.set(null);
    this.ultimaTandaProgramada = null;
    if (this.peliculas().length > 0) {
      this.formPeliculaId = this.peliculas()[0].id || '';
    }
    const hoy = new Date();
    this.formDesdeDia = hoy.getDate();
    this.formDesdeMes = hoy.getMonth() + 1;
    this.formDesdeAnio = hoy.getFullYear();

    const hasta = new Date();
    hasta.setDate(hasta.getDate() + 14);
    this.formHastaDia = hasta.getDate();
    this.formHastaMes = hasta.getMonth() + 1;
    this.formHastaAnio = hasta.getFullYear();

    this.formDiasSemanaSeleccionados = [4, 5, 6, 0];
    this.formHora = '20';
    this.formMinutos = '00';
    this.formPrecioBase = 9500;

    this.modalProgramarAbierto.set(true);
  }

  cerrarModalProgramar(): void {
    this.modalProgramarAbierto.set(false);
    this.resultadoRpc.set(null);
  }

  toggleDiaSemana(num: number): void {
    const idx = this.formDiasSemanaSeleccionados.indexOf(num);
    if (idx > -1) {
      if (this.formDiasSemanaSeleccionados.length > 1) {
        this.formDiasSemanaSeleccionados.splice(idx, 1);
      }
    } else {
      this.formDiasSemanaSeleccionados.push(num);
    }
  }

  async ejecutarProgramacionRpc(): Promise<void> {
    if (!this.formPeliculaId || this.formDiasSemanaSeleccionados.length === 0) return;
    // Bloqueo inmediato: un doble clic llega antes de que el botón se vea deshabilitado
    if (this.ejecutandoRpc()) return;
    const tanda = JSON.stringify([
      this.formPeliculaId, [...this.formDiasSemanaSeleccionados].sort(), this.formHora, this.formMinutos,
      this.formDesdeDia, this.formDesdeMes, this.formDesdeAnio, this.formHastaDia, this.formHastaMes, this.formHastaAnio, this.formPrecioBase,
    ]);
    if (tanda === this.ultimaTandaProgramada) {
      this.toast.aviso('Esa tanda ya se programó. Cambiá algún dato (película, días, horario o fechas) para programar otra.');
      return;
    }

    this.ejecutandoRpc.set(true);
    this.resultadoRpc.set(null);

    try {
      const horaStr = `${this.formHora}:${this.formMinutos}:00`;
      const desdeStr = `${this.formDesdeAnio}-${String(this.formDesdeMes).padStart(2, '0')}-${String(this.formDesdeDia).padStart(2, '0')}`;
      const hastaStr = `${this.formHastaAnio}-${String(this.formHastaMes).padStart(2, '0')}-${String(this.formHastaDia).padStart(2, '0')}`;

      const res = await this.adminService.programarFuncionesRPC({
        p_pelicula_id: this.formPeliculaId,
        p_dias_semana: this.formDiasSemanaSeleccionados,
        p_hora: horaStr,
        p_desde: desdeStr,
        p_hasta: hastaStr,
        p_precio_base: Number(this.formPrecioBase) || 9500,
      });

      this.resultadoRpc.set(res);
      this.ultimaTandaProgramada = tanda;
      // Recargar lista de funciones en segundo plano
      const funcsActualizadas = await this.adminService.listarFunciones();
      this.funciones.set(funcsActualizadas);
    } catch (err) {
      console.error('Error al programar funciones RPC:', err);
      this.toast.error((err as any)?.message ? `No se pudieron programar las funciones: ${(err as any).message}` : 'No se pudieron programar las funciones.');
    } finally {
      this.ejecutandoRpc.set(false);
    }
  }

  confirmarEliminar(f: FuncionAdmin): void {
    this.funcionAEliminar.set(f);
  }

  async ejecutarEliminar(): Promise<void> {
    const f = this.funcionAEliminar();
    if (!f?.id) return;

    try {
      await this.adminService.eliminarFuncion(f.id);
      this.funcionAEliminar.set(null);
      this.funciones.set(this.funciones().filter((item) => item.id !== f.id));
    } catch (err) {
      console.error('Error al eliminar función:', err);
      this.toast.error('No se pudo eliminar la función. Puede que tenga entradas reservadas.');
    }
  }
}
