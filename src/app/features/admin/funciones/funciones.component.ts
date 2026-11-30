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
import { fechaHoraBA } from '../../../core/utils/red';
import { ListaEsperaService } from '../../../core/services/lista-espera.service';
import { mensajeErrorAdmin } from '../../../core/utils/mensaje-error';
import {
  FilaReintegro,
  MOTIVO_CANCELACION_MAX,
  ResultadoCancelacion,
  ResumenACancelar,
  filasReintegro,
  creditoACuentas,
  resumirComprasACancelar,
  validarMotivoCancelacion,
} from '../../../core/utils/cancelacion';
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
  /** Fecha de las funciones no creadas en hora de Buenos Aires (la RPC la devuelve en UTC). */
  readonly fechaHoraBA = fechaHoraBA;

  private adminService = inject(AdminService);
  private toast = inject(ToastService);
  private listaEspera = inject(ListaEsperaService);
  /** Personas en lista de espera activas (esperando o notificada) por función de la página. */
  enEspera = signal<Map<string, number>>(new Map());
  esperaDe(f: FuncionAdmin): number {
    return this.enEspera().get(f.id) ?? 0;
  }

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
  /** Las funciones canceladas por el cine se ven por defecto (con insignia); se pueden ocultar. */
  mostrarCanceladas = signal(true);
  /** Hora del servidor de la última carga (para saber qué funciones todavía no empezaron). */
  ahoraServidorMs = signal(Date.now());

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

  /** Solo funciones futuras (según la hora del servidor) y no canceladas. */
  esCancelable(f: FuncionAdmin): boolean {
    return !f.cancelada && new Date(f.fecha_hora).getTime() > this.ahoraServidorMs();
  }

  // ---------- Cancelar una función completa (RPC cancelar_funcion) ----------
  readonly motivoMax = MOTIVO_CANCELACION_MAX;
  funcionACancelar = signal<FuncionAdmin | null>(null);
  resumenCancelacion = signal<ResumenACancelar | null>(null);
  errorResumen = signal<string | null>(null);
  motivoCancelacion = '';
  entiendoIrreversible = false;
  intentoCancelar = signal(false);
  cancelandoFuncion = signal(false);
  errorCancelacion = signal<string | null>(null);
  resultadoCancelacion = signal<{ res: ResultadoCancelacion; filas: FilaReintegro[]; totalReintegro: number; creditoCuentas: number; codigosLeidos: boolean } | null>(null);

  errorMotivo(): string | null {
    return validarMotivoCancelacion(this.motivoCancelacion);
  }

  async pedirCancelacion(f: FuncionAdmin): Promise<void> {
    this.funcionACancelar.set(f);
    this.resumenCancelacion.set(null);
    this.errorResumen.set(null);
    this.errorCancelacion.set(null);
    this.resultadoCancelacion.set(null);
    this.motivoCancelacion = '';
    this.entiendoIrreversible = false;
    this.intentoCancelar.set(false);
    try {
      this.resumenCancelacion.set(resumirComprasACancelar(await this.adminService.comprasConfirmadasDeFuncion(f.id)));
    } catch (e: any) {
      console.error('No se pudieron leer las compras de la función:', e);
      this.errorResumen.set(mensajeErrorAdmin(e, 'leer las compras de la función'));
    }
  }

  cerrarCancelacion(): void {
    if (this.cancelandoFuncion()) return;
    const huboResultado = !!this.resultadoCancelacion();
    this.funcionACancelar.set(null);
    this.resultadoCancelacion.set(null);
    if (huboResultado) this.cargarFunciones();
  }

  async confirmarCancelacionFuncion(): Promise<void> {
    const f = this.funcionACancelar();
    if (!f || this.cancelandoFuncion()) return;
    this.intentoCancelar.set(true);
    if (this.errorMotivo() || !this.entiendoIrreversible) return;
    this.cancelandoFuncion.set(true);
    this.errorCancelacion.set(null);
    try {
      const r = await this.adminService.cancelarFuncion(f.id, this.motivoCancelacion);
      if (!r.existe || !r.datos) {
        this.errorCancelacion.set('Pendiente de base: la función cancelar_funcion todavía no existe. No se canceló nada.');
        return;
      }
      // La RPC ya trae el código del comprobante; solo si faltara alguno se lee de compras (si no, queda el id corto)
      let codigos = new Map<string, string | null>();
      let codigosLeidos = true;
      const sinCodigo = r.datos.invitados.filter((i) => !i.codigo_manual).map((i) => i.compra_id);
      try {
        if (sinCodigo.length) codigos = await this.adminService.codigosDeCompras(sinCodigo);
      } catch (e) {
        console.warn('No se pudieron leer los códigos de las compras de invitados:', e);
        codigosLeidos = false;
      }
      const { filas, total } = filasReintegro(r.datos.invitados, codigos);
      // credito_total de la RPC incluye lo de los invitados: lo acreditado a cuentas es la diferencia
      this.resultadoCancelacion.set({ res: r.datos, filas, totalReintegro: total, creditoCuentas: creditoACuentas(r.datos.credito_total, total), codigosLeidos });
      this.toast.exito(`Función cancelada: ${r.datos.compras_canceladas} compras canceladas y ${r.datos.usuarios_notificados} usuarios notificados.`);
    } catch (e: any) {
      console.error('Error al cancelar la función:', e);
      this.errorCancelacion.set(mensajeErrorAdmin(e, 'cancelar la función') + ' La operación es atómica: no se canceló ninguna compra ni se acreditó crédito.');
    } finally {
      this.cancelandoFuncion.set(false);
    }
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
      const ahoraServidor = await this.adminService.horaServidor();
      this.ahoraServidorMs.set(ahoraServidor.getTime());
      if (periodo === 'proximas' || periodo === 'pasadas') {
        const ahora = ahoraServidor.toISOString();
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
        incluirCanceladas: this.mostrarCanceladas(),
      });
      this.total.set(total);
      if (datos.length === 0 && total > 0 && this.pagina() > 1) {
        this.pagina.set(Math.ceil(total / this.porPagina));
        await this.cargarFunciones();
        return;
      }
      this.funciones.set(datos);
      this.listaEspera.contarActivasPorFuncion(datos.map((x) => x.id)).then((m) => this.enEspera.set(m)).catch((e) => console.warn('No se pudo leer la lista de espera:', e));
    } catch (err: any) {
      console.error('Error al listar funciones:', err);
      this.errorLista.set(err?.message ? `No pudimos cargar las funciones: ${err.message}` : 'No pudimos cargar las funciones.');
    } finally {
      this.cargandoLista.set(false);
    }
  }

  async aplicarFiltro(tipo: 'pelicula' | 'sala' | 'periodo' | 'canceladas', valor: string): Promise<void> {
    if (tipo === 'pelicula') this.filtroPeliculaId.set(valor);
    else if (tipo === 'sala') this.filtroSalaId.set(valor);
    else if (tipo === 'canceladas') this.mostrarCanceladas.set(valor === 'mostrar');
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

  /** true si la sala de la función que se edita está desactivada (salas.activa = false). */
  salaEnEdicionInactiva = computed(() => {
    const f = this.funcionEnEdicion();
    return !!f && this.salas().find((s) => s.id === f.sala_id)?.activa === false;
  });

  salaInactiva(f: FuncionAdmin): boolean {
    return this.salas().find((s) => s.id === f.sala_id)?.activa === false;
  }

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

  /**
   * Guarda la preventa (UPDATE directo) y/o mueve el horario con la RPC editar_funcion.
   * Mover lo valida la base (compras, horario pasado, sala activa, preventa y solapamiento con 30 min):
   * acá solo se revisa que el formulario esté completo y se muestra el mensaje que devuelve la base.
   */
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
      finPreventa = this.isoBA(+this.edFinDia, +this.edFinMes, +this.edFinAnio, this.edFinHora, this.edFinMinutos);
    }
    const cambiaPreventa =
      precioPreventa !== (f.precio_preventa ?? null) ||
      (finPreventa ? new Date(finPreventa).getTime() : null) !== (f.fin_preventa ? new Date(f.fin_preventa).getTime() : null);

    if (!mueve && !cambiaPreventa) {
      this.toast.aviso('No hay cambios para guardar.');
      return;
    }

    // Validaciones del formulario de preventa (solo si se cambió)
    if (cambiaPreventa && this.edTienePreventa) {
      if (!Number.isFinite(precioPreventa) || (precioPreventa as number) <= 0) {
        return this.errorEdicion.set('El precio de preventa tiene que ser mayor a 0.');
      }
      if ((precioPreventa as number) >= f.precio_base) {
        return this.errorEdicion.set(`El precio de preventa tiene que ser menor al precio base ($${f.precio_base}).`);
      }
      if (!finPreventa) return this.errorEdicion.set('La fecha de fin de preventa no existe. Revisá el día y el mes.');
      if (new Date(finPreventa) >= new Date(nuevoInicio)) {
        return this.errorEdicion.set('La preventa tiene que terminar antes de que empiece la función.');
      }
    }

    this.procesando.set(true);
    let preventaGuardada = false;
    try {
      if (cambiaPreventa && finPreventa && new Date(finPreventa) <= (await this.adminService.horaServidor())) {
        this.errorEdicion.set('La fecha de fin de preventa ya pasó. Elegí una fecha futura o sacá la preventa.');
        return;
      }

      if (cambiaPreventa) {
        await this.adminService.actualizarPreventaFuncion(f.id, precioPreventa, finPreventa);
        preventaGuardada = true;
      }

      if (mueve) {
        try {
          const r = await this.adminService.moverFuncion(f.id, nuevoInicio);
          if (!r.existe) throw new Error('falta la función editar_funcion en la base');
        } catch (err: any) {
          // Si la base no deja mover, la preventa vuelve a como estaba: o se guarda todo o nada
          if (preventaGuardada) {
            await this.adminService.actualizarPreventaFuncion(f.id, f.precio_preventa ?? null, f.fin_preventa ?? null);
          }
          console.warn('La base no dejó mover la función:', err);
          this.errorEdicion.set(
            `No se pudo cambiar el horario: ${err?.message ?? 'error desconocido'}` +
              (preventaGuardada ? ' La preventa tampoco se cambió.' : '')
          );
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
}
