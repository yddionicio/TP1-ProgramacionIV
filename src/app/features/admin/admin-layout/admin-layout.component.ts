import { Component, inject, signal } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AutenticacionService } from '../../../core/services/auth.service';
import { PwaService } from '../../../core/services/pwa.service';
import { PermisosService } from '../../../core/services/permisos.service';

@Component({
  selector: 'app-admin-layout',
  standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  templateUrl: './admin-layout.component.html',
  styleUrl: './admin-layout.component.scss',
})
export class AdminLayoutComponent {
  auth = inject(AutenticacionService);
  protected pwa = inject(PwaService);
  /** El menú muestra solo las secciones permitidas (administrador: todas). */
  protected permisos = inject(PermisosService);
  private router = inject(Router);

  sidebarAbierto = signal(false);

  toggleSidebar() {
    this.sidebarAbierto.update(v => !v);
  }

  cerrarSidebar() {
    this.sidebarAbierto.set(false);
  }

  async cerrarSesion() {
    await this.auth.cerrarSesion();
    this.router.navigate(['/peliculas']);
  }
}
