import { Component, ElementRef, OnDestroy, OnInit, computed, effect, inject, signal, viewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import {
  AdminService,
  CandyVendidoItem,
  FacturacionDiariaItem,
  PeliculaVistaItem,
} from '../../../core/services/admin.service';
import { PrecioArsPipe } from '../../../core/pipes/precio-ars.pipe';
import { ToastService } from '../../../core/services/toast.service';
import * as XLSX from 'xlsx';
import pdfMake from 'pdfmake/build/pdfmake';
import pdfFonts from 'pdfmake/build/vfs_fonts';
import { Chart, registerables } from 'chart.js';

(pdfMake as any).vfs = (pdfFonts as any).vfs;
Chart.register(...registerables);

export type TipoPeriodo = 'semana' | 'mes';

/** Película con sus entradas sumadas dentro de un período. */
export interface PeliculaPeriodo {
  pelicula_id: string;
  nombre: string;
  entradas: number;
}

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const COLORES = ['#00e5ff', '#ff3366', '#ffb800', '#10b981', '#a855f7', '#3b82f6', '#f97316', '#94a3b8'];

/** "2026-11-23" -> "Semana del 23/11 al 29/11/2026" (las semanas de la vista empiezan el lunes). */
export function etiquetaSemana(lunes: string): string {
  const [a, m, d] = lunes.split('-').map(Number);
  const ini = new Date(Date.UTC(a, m - 1, d));
  const fin = new Date(Date.UTC(a, m - 1, d + 6));
  const dm = (x: Date) => `${String(x.getUTCDate()).padStart(2, '0')}/${String(x.getUTCMonth() + 1).padStart(2, '0')}`;
  return `Semana del ${dm(ini)} al ${dm(fin)}/${fin.getUTCFullYear()}`;
}

/** "2026-11-01" -> "Noviembre 2026". */
export function etiquetaMes(primerDia: string): string {
  const [a, m] = primerDia.split('-').map(Number);
  const nombre = MESES[m - 1] ?? '';
  return `${nombre.charAt(0).toUpperCase()}${nombre.slice(1)} ${a}`;
}

/** Suma las entradas por película de las filas de la vista que pertenecen al período. */
export function peliculasDelPeriodo(filas: PeliculaVistaItem[], tipo: TipoPeriodo, periodo: string): PeliculaPeriodo[] {
  const porPelicula = new Map<string, PeliculaPeriodo>();
  for (const f of filas) {
    if ((tipo === 'semana' ? f.semana : f.mes) !== periodo) continue;
    const p = porPelicula.get(f.pelicula_id) ?? { pelicula_id: f.pelicula_id, nombre: f.nombre, entradas: 0 };
    p.entradas += Number(f.entradas) || 0;
    porPelicula.set(f.pelicula_id, p);
  }
  return [...porPelicula.values()].sort((a, b) => b.entradas - a.entradas || a.nombre.localeCompare(b.nombre));
}

@Component({
  selector: 'app-reportes-admin',
  standalone: true,
  imports: [CommonModule, FormsModule, PrecioArsPipe],
  templateUrl: './reportes-admin.component.html',
  styleUrl: './reportes-admin.component.scss',
})
export class ReportesAdminComponent implements OnInit, OnDestroy {
  private adminService = inject(AdminService);
  private toast = inject(ToastService);

  private canvasFacturacion = viewChild<ElementRef<HTMLCanvasElement>>('chartFacturacion');
  private canvasPeliculas = viewChild<ElementRef<HTMLCanvasElement>>('chartPeliculas');
  private canvasCandy = viewChild<ElementRef<HTMLCanvasElement>>('chartCandy');
  private graficos: Chart[] = [];

  readonly etiquetaSemana = etiquetaSemana;
  readonly etiquetaMes = etiquetaMes;

  cargando = signal(true);
  error = signal<string | null>(null);
  exportando = signal(false);

  facturacion = signal<FacturacionDiariaItem[]>([]);
  filasPeliculas = signal<PeliculaVistaItem[]>([]);
  candy = signal<CandyVendidoItem[]>([]);
  /** false si la vista reporte_candy_vendido todavía no existe en la base. */
  candyDisponible = signal(true);
  candyDetalle = signal<string | null>(null);

  // Período elegido para "películas más vistas"
  tipoPeriodo = signal<TipoPeriodo>('semana');
  periodoElegido = signal<string>('');

  /** Períodos con datos, del más reciente al más viejo. */
  periodos = computed(() => {
    const campo = this.tipoPeriodo();
    return [...new Set(this.filasPeliculas().map((f) => f[campo]))].sort().reverse();
  });
  periodoActivo = computed(() => (this.periodos().includes(this.periodoElegido()) ? this.periodoElegido() : this.periodos()[0] ?? ''));
  peliculasPeriodo = computed(() => peliculasDelPeriodo(this.filasPeliculas(), this.tipoPeriodo(), this.periodoActivo()));
  etiquetaPeriodo = computed(() => {
    const p = this.periodoActivo();
    if (!p) return '';
    return this.tipoPeriodo() === 'semana' ? etiquetaSemana(p) : etiquetaMes(p);
  });
  totalEntradasPeriodo = computed(() => this.peliculasPeriodo().reduce((a, p) => a + p.entradas, 0));

  // Totales del período registrado (facturación diaria)
  totalFacturacion = computed(() => this.facturacion().reduce((acc, f) => acc + Number(f.facturacion || 0), 0));
  totalEntradas = computed(() => this.facturacion().reduce((acc, f) => acc + Number(f.entradas_vendidas || 0), 0));
  totalCompras = computed(() => this.facturacion().reduce((acc, f) => acc + Number(f.compras || 0), 0));
  ticketPromedio = computed(() => (this.totalCompras() > 0 ? this.totalFacturacion() / this.totalCompras() : 0));

  constructor() {
    // Los gráficos se rearman cuando cambian los datos o el período (y los canvas ya están en el DOM)
    effect(() => {
      const fact = this.facturacion();
      const pelis = this.peliculasPeriodo();
      const candy = this.candy();
      const cFact = this.canvasFacturacion()?.nativeElement;
      const cPelis = this.canvasPeliculas()?.nativeElement;
      const cCandy = this.canvasCandy()?.nativeElement;
      this.destruirGraficos();
      if (cFact && fact.length) this.graficos.push(this.graficoFacturacion(cFact, fact));
      if (cPelis && pelis.length) this.graficos.push(this.graficoBarras(cPelis, pelis.slice(0, 8).map((p) => p.nombre), pelis.slice(0, 8).map((p) => p.entradas), 'Entradas'));
      if (cCandy && candy.length) this.graficos.push(this.graficoBarras(cCandy, candy.slice(0, 8).map((c) => c.nombre), candy.slice(0, 8).map((c) => Number(c.unidades)), 'Unidades'));
    });
  }

  async ngOnInit(): Promise<void> {
    await this.cargarDatos();
  }

  ngOnDestroy(): void {
    this.destruirGraficos();
  }

  async cargarDatos(): Promise<void> {
    this.cargando.set(true);
    this.error.set(null);
    try {
      const [facts, pelis, candy] = await Promise.all([
        this.adminService.obtenerReporteFacturacion(),
        this.adminService.obtenerReportePeliculas(),
        this.adminService.obtenerReporteCandy(),
      ]);
      this.facturacion.set(facts);
      this.filasPeliculas.set(pelis);
      this.candy.set(candy.datos);
      this.candyDisponible.set(candy.existe);
      this.candyDetalle.set(candy.detalle ?? null);
    } catch (err: any) {
      console.error('Error al cargar los reportes:', err);
      this.error.set(err?.message ? `No pudimos cargar los reportes: ${err.message}` : 'No pudimos cargar los reportes.');
    } finally {
      this.cargando.set(false);
    }
  }

  cambiarTipoPeriodo(tipo: TipoPeriodo): void {
    this.tipoPeriodo.set(tipo);
    this.periodoElegido.set('');
  }

  etiquetaDe(periodo: string): string {
    return this.tipoPeriodo() === 'semana' ? etiquetaSemana(periodo) : etiquetaMes(periodo);
  }

  // ---------- Gráficos ----------
  private destruirGraficos(): void {
    this.graficos.forEach((g) => g.destroy());
    this.graficos = [];
  }

  private graficoFacturacion(canvas: HTMLCanvasElement, facts: FacturacionDiariaItem[]): Chart {
    const datos = [...facts].reverse();
    return new Chart(canvas, {
      type: 'line',
      data: {
        labels: datos.map((f) => f.dia),
        datasets: [{ label: 'Facturación ($ ARS)', data: datos.map((f) => Number(f.facturacion)), borderColor: '#00e5ff', backgroundColor: 'rgba(0, 229, 255, 0.12)', borderWidth: 2, fill: true, tension: 0.3, pointBackgroundColor: '#00e5ff' }],
      },
      options: this.opcionesEjes(false),
    });
  }

  private graficoBarras(canvas: HTMLCanvasElement, etiquetas: string[], valores: number[], nombre: string): Chart {
    return new Chart(canvas, {
      type: 'bar',
      // Etiquetas cortas para que entren en pantallas angostas (el nombre completo está en la tabla)
      data: { labels: etiquetas.map((e) => (e.length > 20 ? e.slice(0, 19) + '…' : e)), datasets: [{ label: nombre, data: valores, backgroundColor: etiquetas.map((_, i) => COLORES[i % COLORES.length]), borderRadius: 6 }] },
      options: this.opcionesEjes(true),
    });
  }

  private opcionesEjes(horizontal: boolean): any {
    return {
      responsive: true,
      maintainAspectRatio: false,
      indexAxis: horizontal ? 'y' : 'x',
      plugins: { legend: { labels: { color: '#94a3b8' } } },
      scales: {
        x: { ticks: { color: '#64748b', precision: 0 }, grid: { color: 'rgba(255, 255, 255, 0.05)' } },
        y: { ticks: { color: '#94a3b8', precision: 0 }, grid: { color: horizontal ? 'transparent' : 'rgba(255, 255, 255, 0.05)' } },
      },
    };
  }

  // ---------- Datos para exportar (todas las semanas y todos los meses) ----------
  private filasPorPeriodo(tipo: TipoPeriodo): { periodo: string; pelicula: string; entradas: number }[] {
    const periodos = [...new Set(this.filasPeliculas().map((f) => f[tipo]))].sort().reverse();
    return periodos.flatMap((p) =>
      peliculasDelPeriodo(this.filasPeliculas(), tipo, p).map((x) => ({
        periodo: tipo === 'semana' ? etiquetaSemana(p) : etiquetaMes(p),
        pelicula: x.nombre,
        entradas: x.entradas,
      }))
    );
  }

  exportarExcel(): void {
    this.exportando.set(true);
    try {
      const wb = XLSX.utils.book_new();
      const hoja = (filas: any[], nombre: string, vacio: any) =>
        XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(filas.length ? filas : [vacio]), nombre);
      hoja(
        this.facturacion().map((f) => ({ Fecha: f.dia, Compras: Number(f.compras), 'Entradas vendidas': Number(f.entradas_vendidas), 'Facturación ($ ARS)': Number(f.facturacion) })),
        'Facturación diaria',
        { Fecha: 'Sin datos' }
      );
      hoja(this.filasPorPeriodo('semana').map((r) => ({ Semana: r.periodo, Película: r.pelicula, Entradas: r.entradas })), 'Películas por semana', { Semana: 'Sin datos' });
      hoja(this.filasPorPeriodo('mes').map((r) => ({ Mes: r.periodo, Película: r.pelicula, Entradas: r.entradas })), 'Películas por mes', { Mes: 'Sin datos' });
      hoja(
        this.candy().map((c) => ({ Tipo: c.tipo === 'combo' ? 'Combo' : 'Producto', Nombre: c.nombre, Unidades: Number(c.unidades), 'Facturación ($ ARS)': Number(c.facturacion) })),
        'Candy bar',
        { Tipo: this.candyDisponible() ? 'Sin ventas' : 'Pendiente de base: falta la vista reporte_candy_vendido' }
      );
      XLSX.writeFile(wb, `Reporte_CineApp_${new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Argentina/Buenos_Aires' })}.xlsx`);
      this.toast.exito('Descargamos el reporte en Excel.');
    } catch (e) {
      console.error('Error al exportar a Excel:', e);
      this.toast.error('No pudimos generar el archivo Excel.');
    } finally {
      this.exportando.set(false);
    }
  }

  exportarPdf(): void {
    this.exportando.set(true);
    try {
      const pesos = (n: number) => `$ ${Number(n).toLocaleString('es-AR')}`;
      const tabla = (encabezado: string[], filas: string[][], anchos: any[], vacio: string) => ({
        table: { headerRows: 1, widths: anchos, body: [encabezado, ...(filas.length ? filas : [[vacio, ...encabezado.slice(1).map(() => '')]])] },
        layout: 'lightHorizontalLines',
        margin: [0, 0, 0, 12],
      });
      const contenido: any[] = [
        { text: 'CINEAPP • INFORME EJECUTIVO', style: 'header' },
        {
          text: `Fecha de emisión: ${new Date().toLocaleString('es-AR', {
            timeZone: 'America/Argentina/Buenos_Aires',
            day: '2-digit',
            month: '2-digit',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
            hour12: false,
          })} hs (Buenos Aires)`,
          style: 'subheader',
        },
        { text: 'Resumen general', style: 'seccion' },
        tabla(['Total recaudado', 'Entradas vendidas', 'Órdenes', 'Ticket promedio'], [[pesos(this.totalFacturacion()), String(this.totalEntradas()), String(this.totalCompras()), pesos(Math.round(this.ticketPromedio()))]], ['*', '*', '*', '*'], ''),
        { text: 'Facturación por día', style: 'seccion' },
        tabla(['Fecha', 'Compras', 'Entradas', 'Total'], this.facturacion().map((f) => [f.dia, String(f.compras), String(f.entradas_vendidas), pesos(f.facturacion)]), ['*', '*', '*', '*'], 'Sin datos'),
        { text: 'Películas más vistas por semana', style: 'seccion' },
        tabla(['Semana', 'Película', 'Entradas'], this.filasPorPeriodo('semana').map((r) => [r.periodo, r.pelicula, String(r.entradas)]), ['*', '*', 60], 'Sin datos'),
        { text: 'Películas más vistas por mes', style: 'seccion' },
        tabla(['Mes', 'Película', 'Entradas'], this.filasPorPeriodo('mes').map((r) => [r.periodo, r.pelicula, String(r.entradas)]), ['*', '*', 60], 'Sin datos'),
        { text: 'Candy bar: productos y combos más vendidos', style: 'seccion' },
        this.candyDisponible()
          ? tabla(
              ['Tipo', 'Nombre', 'Unidades', 'Facturación'],
              this.candy().map((c) => [c.tipo === 'combo' ? 'Combo' : 'Producto', c.nombre, String(c.unidades), pesos(c.facturacion)]),
              [60, '*', 60, 80],
              'Sin ventas'
            )
          : { text: 'Pendiente de base: falta la vista reporte_candy_vendido (productos y combos vendidos).', italics: true, color: '#b7791f' },
      ];
      pdfMake
        .createPdf({
          content: contenido,
          styles: {
            header: { fontSize: 18, bold: true, color: '#0b0e14' },
            subheader: { fontSize: 10, italics: true, color: '#64748b', margin: [0, 0, 0, 6] },
            seccion: { fontSize: 13, bold: true, color: '#00838f', margin: [0, 8, 0, 4] },
          },
        } as any)
        .download('Reporte_Ejecutivo_CineApp.pdf');
      this.toast.exito('Descargamos el reporte en PDF.');
    } catch (e) {
      console.error('Error al exportar a PDF:', e);
      this.toast.error('No pudimos generar el PDF.');
    } finally {
      this.exportando.set(false);
    }
  }
}
