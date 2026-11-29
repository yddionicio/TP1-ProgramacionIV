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
import { mensajeErrorAdmin } from '../../../core/utils/mensaje-error';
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

  peliculas = signal<PeliculaAdmin[]>([]);
  salas = signal<SalaAdmin[]>([]);

  // ---------- Listado paginado en la base ----------
  readonly porPagina = 25;
  funciones = signal<FuncionAdmin[]>([]);
  total = signal(0);
  pagina = signal(1);
  cargandoLista = signal(false);
  errorLista = signal<string | null>(null);
  totalPaginas = computed(() => Math.max(1, Math.ceil(this.total() / this.porPagina)));

  filtroPeliculaId = signal<string>('');
  filtroSalaId = signal<string>('');
  /** 'proximas' | 'pasadas' | 'todas' | 'AAAA-MM' (un mes puntual, en hora de Buenos Aires). */
  filtroPeriodo = signal<string>('proximas');

  /** Meses elegibles: 3 hacia atrás y 12 hacia adelante desde el mes actual. */
  mesesFiltro = (() => {
    const hoy = new Date();
    const fmt = new Intl.DateTimeFormat('es-AR', { month: 'long', year: 'numeric', timeZone: 'UTC' });
    return Array.from({ length: 16 }, (_, i) => {
      const d = new Date(Date.UTC(hoy.getFullYear(), hoy.getMonth() - 3 + i, 15));
      const valor = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
      const etiqueta = fmt.format(d);
      return { valor, etiqueta: etiqueta.charAt(0).toUpperCase() + etiqueta.slice(1) };
    });
  })();

  comprasDe(f: FuncionAdmin): number {
    return f.compras?.[0]?.count ?? 0;
  }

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
      const [pelis, sls] = await Promise.all([this.adminService.listarPeliculas(), this.adminService.listarSalas()]);
      this.peliculas.set(pelis);
      this.salas.set(sls);
    } catch (err) {
      console.error('Error al cargar datos de funciones:', err);
      this.toast.error('No pudimos cargar las películas y salas para los filtros.');
    } finally {
      this.cargando.set(false);
    }
    await this.cargarFunciones();
  }

  /** Trae una página de funciones con los filtros aplicados en la base (no hay tope de 100). */
  async cargarFunciones(): Promise<void> {
    this.cargandoLista.set(true);
    this.errorLista.set(null);
    try {
      const periodo = this.filtroPeriodo();
      let desde: string | undefined;
      let hasta: string | undefined;
      let descendente = false;
      if (periodo === 'proximas' || periodo === 'pasadas') {
        const ahora = (await this.adminService.horaServidor()).toISOString();
        if (periodo === 'proximas') desde = ahora;
        else {
          hasta = ahora;
          descendente = true;
        }
      } else if (/^\d{4}-\d{2}$/.test(periodo)) {
        const [a, m] = periodo.split('-').map(Number);
        desde = `${periodo}-01T00:00:00-03:00`;
        const sig = m === 12 ? `${a + 1}-01` : `${a}-${String(m + 1).padStart(2, '0')}`;
        hasta = `${sig}-01T00:00:00-03:00`;
      }
      const { datos, total } = await this.adminService.listarFuncionesPaginado({
        peliculaId: this.filtroPeliculaId() || undefined,
        salaId: this.filtroSalaId() || undefined,
        desde,
        hasta,
        descendente,
        pagina: this.pagina(),
        porPagina: this.porPagina,
      });
      this.total.set(total);
      if (datos.length === 0 && total > 0 && this.pagina() > 1) {
        this.pagina.set(Math.ceil(total / this.porPagina));
        await this.cargarFunciones();
        return;
      }
      this.funciones.set(datos);
    } catch (err: any) {
      console.error('Error al listar funciones:', err);
      this.errorLista.set(err?.message ? `No pudimos cargar las funciones: ${err.message}` : 'No pudimos cargar las funciones.');
    } finally {
      this.cargandoLista.set(false);
    }
  }

  async aplicarFiltro(tipo: 'pelicula' | 'sala' | 'periodo', valor: string): Promise<void> {
    if (tipo === 'pelicula') this.filtroPeliculaId.set(valor);
    else if (tipo === 'sala') this.filtroSalaId.set(valor);
    else this.filtroPeriodo.set(valor);
    this.pagina.set(1);
    await this.cargarFunciones();
  }

  async irAPagina(n: number): Promise<void> {
    if (n < 1 || n > this.totalPaginas() || n === this.pagina()) return;
    this.pagina.set(n);
    await this.cargarFunciones();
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
      // Recargar la página actual del listado
      await this.cargarFunciones();
    } catch (err) {
      console.error('Error al programar funciones RPC:', err);
      this.toast.error((err as any)?.message ? `No se pudieron programar las funciones: ${(err as any).message}` : 'No se pudieron programar las funciones.');
    } finally {
      this.ejecutandoRpc.set(false);
    }
  }

  // ---------- Eliminar ----------
  procesando = signal(false);

  /** Revisa en la base que no tenga compras antes de pedir confirmación. */
  async confirmarEliminar(f: FuncionAdmin): Promise<void> {
    try {
      const n = await this.adminService.contarComprasDeFuncion(f.id);
      if (n > 0) {
        this.toast.aviso(
          `No se puede borrar esta función: tiene ${n} ${n === 1 ? 'compra' : 'compras'} (cuentan también las canceladas, que guardan el historial del cliente).`
        );
        return;
      }
      this.funcionAEliminar.set(f);
    } catch (err: any) {
      this.toast.error(mensajeErrorAdmin(err, 'revisar la función'));
    }
  }

  async ejecutarEliminar(): Promise<void> {
    const f = this.funcionAEliminar();
    if (!f?.id) return;
    this.procesando.set(true);
    try {
      await this.adminService.eliminarFuncion(f.id);
      this.funcionAEliminar.set(null);
      this.toast.exito('Función eliminada.');
      await this.cargarFunciones();
    } catch (err: any) {
      console.error('Error al eliminar función:', err);
      this.toast.error(
        err?.code === '23503'
          ? 'No se puede borrar esta función: tiene compras asociadas.'
          : mensajeErrorAdmin(err, 'eliminar la función')
      );
    } finally {
      this.procesando.set(false);
    }
  }

  // ---------- Editar (horario y preventa) ----------
  funcionEnEdicion = signal<FuncionAdmin | null>(null);
  comprasEnEdicion = signal(0);
  errorEdicion = signal<string | null>(null);

  edDia = 1;
  edMes = 1;
  edAnio = new Date().getFullYear();
  edHora = '20';
  edMinutos = '00';
  edTienePreventa = false;
  edPrecioPreventa: number | null = null;
  edFinDia = 1;
  edFinMes = 1;
  edFinAnio = new Date().getFullYear();
  edFinHora = '00';
  edFinMinutos = '00';
  private horarioOriginal = '';

  /** Minutos que se dejan entre una función y la siguiente en la misma sala. */
  private static readonly MARGEN_MIN = 30;

  minutosEdicion = Array.from({ length: 12 }, (_, i) => String(i * 5).padStart(2, '0'));

  /** Partes de una fecha en hora de Buenos Aires. */
  private partesBA(iso: string): { d: number; m: number; a: number; h: string; min: string } {
    const partes = Object.fromEntries(
      new Intl.DateTimeFormat('en-GB', {
        timeZone: 'America/Argentina/Buenos_Aires',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      })
        .formatToParts(new Date(iso))
        .map((p) => [p.type, p.value])
    );
    return {
      d: +partes['day'],
      m: +partes['month'],
      a: +partes['year'],
      h: partes['hour'] === '24' ? '00' : partes['hour'],
      min: partes['minute'],
    };
  }

  /** ISO con la zona de Buenos Aires (UTC-3, sin horario de verano). null si la fecha no existe (p. ej. 31/2). */
  private isoBA(d: number, m: number, a: number, h: string, min: string): string | null {
    const fecha = new Date(Date.UTC(a, m - 1, d));
    if (fecha.getUTCDate() !== d || fecha.getUTCMonth() !== m - 1) return null;
    return `${a}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}T${h}:${min}:00-03:00`;
  }

  /** Años para editar: desde el de la función (o el actual, si es anterior) hasta el actual + 1. */
  aniosEdicion = computed(() => {
    const f = this.funcionEnEdicion();
    const actual = new Date().getFullYear();
    const desde = f ? Math.min(actual, this.partesBA(f.fecha_hora).a) : actual;
    const hasta = f ? Math.max(actual + 1, this.partesBA(f.fecha_hora).a) : actual + 1;
    return Array.from({ length: hasta + 1 - desde }, (_, i) => desde + i);
  });

  async abrirEdicion(f: FuncionAdmin): Promise<void> {
    const ini = this.partesBA(f.fecha_hora);
    this.edDia = ini.d;
    this.edMes = ini.m;
    this.edAnio = ini.a;
    this.edHora = ini.h;
    this.edMinutos = ini.min;
    if (!this.minutosEdicion.includes(ini.min)) this.minutosEdicion = [...this.minutosEdicion, ini.min].sort();
    this.horarioOriginal = this.isoBA(ini.d, ini.m, ini.a, ini.h, ini.min) ?? '';
    this.edTienePreventa = f.precio_preventa != null;
    this.edPrecioPreventa = f.precio_preventa ?? Math.round(f.precio_base * 0.8);
    const fin = this.partesBA(f.fin_preventa ?? new Date(new Date(f.fecha_hora).getTime() - 24 * 3600 * 1000).toISOString());
    this.edFinDia = fin.d;
    this.edFinMes = fin.m;
    this.edFinAnio = fin.a;
    this.edFinHora = fin.h;
    this.edFinMinutos = this.minutosEdicion.includes(fin.min) ? fin.min : '00';
    this.errorEdicion.set(null);
    this.comprasEnEdicion.set(this.comprasDe(f));
    this.funcionEnEdicion.set(f);
    try {
      this.comprasEnEdicion.set(await this.adminService.contarComprasDeFuncion(f.id));
    } catch {
      /* queda el conteo del listado */
    }
  }

  cerrarEdicion(): void {
    if (this.procesando()) return;
    this.funcionEnEdicion.set(null);
  }

  async guardarEdicion(): Promise<void> {
    const f = this.funcionEnEdicion();
    if (!f || this.procesando()) return;
    this.errorEdicion.set(null);

    const nuevoInicio = this.isoBA(+this.edDia, +this.edMes, +this.edAnio, this.edHora, this.edMinutos);
    if (!nuevoInicio) return this.errorEdicion.set('La fecha de la función no existe. Revisá el día y el mes.');
    const mueve = nuevoInicio !== this.horarioOriginal;

    let precioPreventa: number | null = null;
    let finPreventa: string | null = null;
    if (this.edTienePreventa) {
      precioPreventa = Number(this.edPrecioPreventa);
      if (!Number.isFinite(precioPreventa) || precioPreventa <= 0) {
        return this.errorEdicion.set('El precio de preventa tiene que ser mayor a 0.');
      }
      if (precioPreventa >= f.precio_base) {
        return this.errorEdicion.set(`El precio de preventa tiene que ser menor al precio base ($${f.precio_base}).`);
      }
      finPreventa = this.isoBA(+this.edFinDia, +this.edFinMes, +this.edFinAnio, this.edFinHora, this.edFinMinutos);
      if (!finPreventa) return this.errorEdicion.set('La fecha de fin de preventa no existe. Revisá el día y el mes.');
      if (new Date(finPreventa) >= new Date(nuevoInicio)) {
        return this.errorEdicion.set('La preventa tiene que terminar antes de que empiece la función.');
      }
    }
    const cambiaPreventa =
      precioPreventa !== (f.precio_preventa ?? null) ||
      (finPreventa ? new Date(finPreventa).getTime() : null) !== (f.fin_preventa ? new Date(f.fin_preventa).getTime() : null);

    if (!mueve && !cambiaPreventa) {
      this.toast.aviso('No hay cambios para guardar.');
      return;
    }

    this.procesando.set(true);
    try {
      if (cambiaPreventa && finPreventa && new Date(finPreventa) <= (await this.adminService.horaServidor())) {
        this.errorEdicion.set('La fecha de fin de preventa ya pasó. Elegí una fecha futura o sacá la preventa.');
        return;
      }
      if (mueve) {
        const compras = await this.adminService.contarComprasDeFuncion(f.id);
        if (compras > 0) {
          this.errorEdicion.set(
            `No se puede cambiar el horario: la función tiene ${compras} ${compras === 1 ? 'compra' : 'compras'}. Solo se puede editar la preventa.`
          );
          return;
        }
        const ahora = await this.adminService.horaServidor();
        if (new Date(nuevoInicio) <= ahora) {
          this.errorEdicion.set('El nuevo horario ya pasó. Elegí una fecha y hora futuras.');
          return;
        }
        const choque = await this.buscarSolapamiento(f, nuevoInicio);
        if (choque) {
          this.errorEdicion.set(choque);
          return;
        }
      }

      if (cambiaPreventa) await this.adminService.actualizarPreventaFuncion(f.id, precioPreventa, finPreventa);

      if (mueve) {
        const r = await this.adminService.moverFuncion(f.id, nuevoInicio);
        if (!r.existe) {
          this.errorEdicion.set(
            (cambiaPreventa ? 'La preventa se guardó. ' : '') +
              'Cambiar el horario está pendiente de base: falta la función editar_funcion (SQL de la 5E), que valida el solapamiento en la base.'
          );
          await this.cargarFunciones();
          return;
        }
      }

      this.toast.exito(mueve ? 'Función reprogramada.' : 'Preventa actualizada.');
      this.funcionEnEdicion.set(null);
      await this.cargarFunciones();
    } catch (err: any) {
      console.error('Error al editar función:', err);
      this.errorEdicion.set(mensajeErrorAdmin(err, 'guardar los cambios'));
    } finally {
      this.procesando.set(false);
    }
  }

  /** Misma regla que la programación: en la sala no puede haber otra función que se cruce (duración + 30 min). */
  private async buscarSolapamiento(f: FuncionAdmin, nuevoInicio: string): Promise<string | null> {
    const inicio = new Date(nuevoInicio).getTime();
    const fin = inicio + ((f.peliculas?.duracion_min ?? 0) + FuncionesComponent.MARGEN_MIN) * 60000;
    const ventana = 8 * 3600 * 1000; // ninguna película dura más de 8 h
    const vecinas = await this.adminService.funcionesDeSalaEntre(
      f.sala_id,
      new Date(inicio - ventana).toISOString(),
      new Date(fin).toISOString()
    );
    for (const o of vecinas) {
      if (o.id === f.id) continue;
      const oIni = new Date(o.fecha_hora).getTime();
      const oFin = oIni + ((o.peliculas?.duracion_min ?? 0) + FuncionesComponent.MARGEN_MIN) * 60000;
      if (oIni < fin && inicio < oFin) {
        const hora = new Intl.DateTimeFormat('es-AR', {
          timeZone: 'America/Argentina/Buenos_Aires',
          day: '2-digit',
          month: '2-digit',
          hour: '2-digit',
          minute: '2-digit',
          hour12: false,
        }).format(new Date(oIni));
        return `Se superpone con ${o.peliculas?.nombre ?? 'otra función'} del ${hora} en la misma sala (se dejan ${FuncionesComponent.MARGEN_MIN} min entre funciones).`;
      }
    }
    return null;
  }
}
