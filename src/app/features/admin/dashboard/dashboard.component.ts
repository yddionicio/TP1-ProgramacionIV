import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { AdminService, MetricasDashboard } from '../../../core/services/admin.service';
import { AutenticacionService } from '../../../core/services/auth.service';
import { PrecioArsPipe } from '../../../core/pipes/precio-ars.pipe';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [CommonModule, RouterLink, PrecioArsPipe],
  templateUrl: './dashboard.component.html',
  styleUrl: './dashboard.component.scss',
})
export class DashboardComponent implements OnInit {
  private adminService = inject(AdminService);
  protected auth = inject(AutenticacionService);

  cargando = signal(true);
  metricas = signal<MetricasDashboard | null>(null);

  async ngOnInit(): Promise<void> {
    await this.cargarMetricas();
  }

  async cargarMetricas(): Promise<void> {
    this.cargando.set(true);
    try {
      const data = await this.adminService.obtenerMetricasDashboard();
      this.metricas.set(data);
    } finally {
      this.cargando.set(false);
    }
  }
}
