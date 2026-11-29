import {
  Component,
  OnInit,
  AfterViewInit,
  ElementRef,
  ViewChild,
  inject,
  signal,
  computed,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  AdminService,
  FacturacionDiariaItem,
  PeliculaVistaItem,
  ProductoVendidoItem,
} from '../../../core/services/admin.service';
import { PrecioArsPipe } from '../../../core/pipes/precio-ars.pipe';
import * as XLSX from 'xlsx';
import pdfMake from 'pdfmake/build/pdfmake';
import pdfFonts from 'pdfmake/build/vfs_fonts';
import { Chart, registerables } from 'chart.js';

(pdfMake as any).vfs = (pdfFonts as any).vfs;
Chart.register(...registerables);

import { ToastService } from '../../../core/services/toast.service';
@Component({
  selector: 'app-reportes-admin',
  standalone: true,
  imports: [CommonModule, PrecioArsPipe],
  templateUrl: './reportes-admin.component.html',
  styleUrl: './reportes-admin.component.scss',
})
export class ReportesAdminComponent implements OnInit, AfterViewInit {
  private adminService = inject(AdminService);
  private toast = inject(ToastService);

  @ViewChild('chartFacturacion') chartFacturacionRef!: ElementRef<HTMLCanvasElement>;
  @ViewChild('chartPeliculas') chartPeliculasRef!: ElementRef<HTMLCanvasElement>;

  chartFacturacionInstance: Chart | null = null;
  chartPeliculasInstance: Chart | null = null;

  cargando = signal(true);
  exportando = signal(false);

  facturacion = signal<FacturacionDiariaItem[]>([]);
  peliculas = signal<PeliculaVistaItem[]>([]);
  productos = signal<ProductoVendidoItem[]>([]);

  // Métricas acumuladas calculadas
  totalFacturacion = computed(() =>
    this.facturacion().reduce((acc, f) => acc + Number(f.facturacion || 0), 0)
  );
  totalEntradas = computed(() =>
    this.facturacion().reduce((acc, f) => acc + Number(f.entradas_vendidas || 0), 0)
  );
  totalCompras = computed(() =>
    this.facturacion().reduce((acc, f) => acc + Number(f.compras || 0), 0)
  );
  ticketPromedio = computed(() => {
    const compras = this.totalCompras();
    return compras > 0 ? this.totalFacturacion() / compras : 0;
  });

  async ngOnInit(): Promise<void> {
    await this.cargarDatos();
  }

  ngAfterViewInit(): void {
    if (!this.cargando()) {
      this.inicializarGraficos();
    }
  }

  async cargarDatos(): Promise<void> {
    this.cargando.set(true);
    try {
      const [facts, pelis, prods] = await Promise.all([
        this.adminService.obtenerReporteFacturacion(),
        this.adminService.obtenerReportePeliculas(),
        this.adminService.obtenerReporteProductos(),
      ]);

      this.facturacion.set(facts);
      this.peliculas.set(pelis);
      this.productos.set(prods);

      setTimeout(() => {
        this.inicializarGraficos();
      }, 50);
    } catch (err) {
      console.error('Error al cargar datos de reportes:', err);
    } finally {
      this.cargando.set(false);
    }
  }

  inicializarGraficos(): void {
    if (!this.chartFacturacionRef?.nativeElement || !this.chartPeliculasRef?.nativeElement) {
      return;
    }

    // 1. Gráfico de Facturación Diaria
    if (this.chartFacturacionInstance) {
      this.chartFacturacionInstance.destroy();
    }

    const facts = [...this.facturacion()].reverse();
    const ctxFact = this.chartFacturacionRef.nativeElement.getContext('2d');
    if (ctxFact) {
      this.chartFacturacionInstance = new Chart(ctxFact, {
        type: 'line',
        data: {
          labels: facts.map((f) => f.dia),
          datasets: [
            {
              label: 'Facturación ($ ARS)',
              data: facts.map((f) => f.facturacion),
              borderColor: '#00e5ff',
              backgroundColor: 'rgba(0, 229, 255, 0.12)',
              borderWidth: 2,
              fill: true,
              tension: 0.3,
              pointBackgroundColor: '#00e5ff',
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: {
              labels: { color: '#94a3b8' },
            },
          },
          scales: {
            x: {
              ticks: { color: '#64748b', maxRotation: 45 },
              grid: { color: 'rgba(255, 255, 255, 0.05)' },
            },
            y: {
              ticks: { color: '#64748b' },
              grid: { color: 'rgba(255, 255, 255, 0.05)' },
            },
          },
        },
      });
    }

    // 2. Gráfico de Top Películas Más Vistas
    if (this.chartPeliculasInstance) {
      this.chartPeliculasInstance.destroy();
    }

    const topPelis = this.peliculas().slice(0, 6);
    const ctxPelis = this.chartPeliculasRef.nativeElement.getContext('2d');
    if (ctxPelis) {
      this.chartPeliculasInstance = new Chart(ctxPelis, {
        type: 'bar',
        data: {
          labels: topPelis.map((p) => p.nombre),
          datasets: [
            {
              label: 'Entradas Vendidas',
              data: topPelis.map((p) => p.entradas),
              backgroundColor: [
                'rgba(0, 229, 255, 0.8)',
                'rgba(255, 51, 102, 0.8)',
                'rgba(255, 184, 0, 0.8)',
                'rgba(16, 185, 129, 0.8)',
                'rgba(168, 85, 247, 0.8)',
                'rgba(59, 130, 246, 0.8)',
              ],
              borderRadius: 6,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          indexAxis: 'y',
          plugins: {
            legend: {
              labels: { color: '#94a3b8' },
            },
          },
          scales: {
            x: {
              ticks: { color: '#64748b' },
              grid: { color: 'rgba(255, 255, 255, 0.05)' },
            },
            y: {
              ticks: { color: '#94a3b8' },
              grid: { display: false },
            },
          },
        },
      });
    }
  }

  // ==========================================
  // EXPORTACIÓN A EXCEL (xlsx)
  // ==========================================
  exportarExcel(): void {
    this.exportando.set(true);
    try {
      const wb = XLSX.utils.book_new();

      // Hoja 1: Facturación Diaria
      const wsFact = XLSX.utils.json_to_sheet(
        this.facturacion().map((f) => ({
          Fecha: f.dia,
          'Total Compras': f.compras,
          'Facturación ($ ARS)': f.facturacion,
          'Entradas Vendidas': f.entradas_vendidas,
        }))
      );
      XLSX.utils.book_append_sheet(wb, wsFact, 'Facturación Diaria');

      // Hoja 2: Películas Vistas
      const wsPelis = XLSX.utils.json_to_sheet(
        this.peliculas().map((p) => ({
          'Película ID': p.pelicula_id,
          'Nombre Película': p.nombre,
          'Entradas Vendidas': p.entradas,
        }))
      );
      XLSX.utils.book_append_sheet(wb, wsPelis, 'Películas Más Vistas');

      // Hoja 3: Productos Candy
      const wsCandy = XLSX.utils.json_to_sheet(
        this.productos().map((pr) => ({
          'Producto ID': pr.producto_id,
          Nombre: pr.nombre,
          'Unidades Vendidas': pr.unidades,
        }))
      );
      XLSX.utils.book_append_sheet(wb, wsCandy, 'Ventas Candy Bar');

      const hoy = new Date().toISOString().slice(0, 10);
      XLSX.writeFile(wb, `Reporte_CineApp_${hoy}.xlsx`);
    } catch (e) {
      console.error('Error al exportar a Excel:', e);
      this.toast.error('Ocurrió un error al generar el archivo Excel.');
    } finally {
      this.exportando.set(false);
    }
  }

  // ==========================================
  // EXPORTACIÓN A PDF (pdfmake)
  // ==========================================
  exportarPdf(): void {
    this.exportando.set(true);
    try {
      const hoy = new Date().toLocaleString('es-AR');
      const filasFact = this.facturacion()
        .slice(0, 10)
        .map((f) => [f.dia, String(f.compras), String(f.entradas_vendidas), `$ ${f.facturacion.toLocaleString('es-AR')}`]);

      const filasPelis = this.peliculas()
        .slice(0, 8)
        .map((p) => [p.nombre, String(p.entradas)]);

      const docDefinition = {
        content: [
          { text: 'CINEAPP • INFORME EJECUTIVO', style: 'header' },
          { text: `Fecha de emisión: ${hoy}`, style: 'subheader' },
          { text: ' ', margin: [0, 5] },

          // Resumen
          { text: 'Resumen General', style: 'seccion' },
          {
            table: {
              widths: ['*', '*', '*', '*'],
              body: [
                ['Total Recaudado', 'Entradas Vendidas', 'Órdenes', 'Ticket Promedio'],
                [
                  `$ ${this.totalFacturacion().toLocaleString('es-AR')}`,
                  String(this.totalEntradas()),
                  String(this.totalCompras()),
                  `$ ${Math.round(this.ticketPromedio()).toLocaleString('es-AR')}`,
                ],
              ],
            },
            layout: 'lightHorizontalLines',
            margin: [0, 0, 0, 15],
          },

          // Top Películas
          { text: 'Películas Más Vistas (Taquilla)', style: 'seccion' },
          {
            table: {
              headerRows: 1,
              widths: ['*', 120],
              body: [['Título de la Película', 'Entradas Vendidas'], ...filasPelis],
            },
            layout: 'lightHorizontalLines',
            margin: [0, 0, 0, 15],
          },

          // Facturación
          { text: 'Últimos Días de Facturación', style: 'seccion' },
          {
            table: {
              headerRows: 1,
              widths: ['*', '*', '*', '*'],
              body: [['Fecha', 'Compras', 'Entradas', 'Total Recaudado'], ...filasFact],
            },
            layout: 'lightHorizontalLines',
          },
        ],
        styles: {
          header: { fontSize: 18, bold: true, color: '#0b0e14' },
          subheader: { fontSize: 10, italics: true, color: '#64748b' },
          seccion: { fontSize: 13, bold: true, color: '#00838f', margin: [0, 10, 0, 5] },
        },
      };

      pdfMake.createPdf(docDefinition as any).download('Reporte_Ejecutivo_CineApp.pdf');
    } catch (e) {
      console.error('Error al exportar a PDF:', e);
      this.toast.error('Ocurrió un error al generar el PDF.');
    } finally {
      this.exportando.set(false);
    }
  }
}
