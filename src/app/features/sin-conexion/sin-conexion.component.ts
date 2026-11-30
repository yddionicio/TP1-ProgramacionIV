import { Component, effect, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AutenticacionService } from '../../core/services/auth.service';
import { EstadoSinConexionComponent } from '../../core/componentes/estado-sin-conexion/estado-sin-conexion.component';

/**
 * Se llega acá cuando una ruta protegida necesita el perfil y no hay conexión para cargarlo.
 * La sesión sigue abierta: al volver la red (o con Reintentar) se carga el perfil y se vuelve a la página pedida.
 */
@Component({
  selector: 'app-sin-conexion',
  standalone: true,
  imports: [EstadoSinConexionComponent, RouterLink],
  template: `
    <div class="sin-conexion-page">
      <app-estado-sin-conexion
        titulo="Sin conexión"
        mensaje="Tu sesión sigue abierta, pero sin conexión no podemos verificar tus permisos ni cargar esta página. Cuando vuelva la conexión te llevamos automáticamente; también podés tocar Reintentar."
        [reintentando]="reintentando()"
        (reintentar)="reintentar()"
      />
      <a routerLink="/peliculas" class="link-cartelera">Ver la cartelera guardada</a>
    </div>
  `,
  styles: `
    .sin-conexion-page {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: var(--espacio-3);
      max-width: 640px;
      margin: var(--espacio-6) auto;
      padding: 0 var(--espacio-3);
    }
    .link-cartelera {
      color: var(--color-primario);
      font-weight: 600;
    }
  `,
})
export class SinConexionComponent {
  private auth = inject(AutenticacionService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);

  reintentando = signal(false);

  /** Solo rutas internas ("/admin/funciones"); cualquier otra cosa vuelve a la cartelera. */
  private destino(): string {
    const v = this.route.snapshot.queryParamMap.get('volver') ?? '';
    return v.startsWith('/') && !v.startsWith('//') ? v : '/peliculas';
  }

  constructor() {
    // Cuando el perfil se carga (al volver la red), volver a la página pedida
    effect(() => {
      if (this.auth.usuarioActual()) this.router.navigateByUrl(this.destino());
    });
  }

  async reintentar() {
    this.reintentando.set(true);
    try {
      const perfil = await this.auth.reintentarPerfilPendiente();
      if (perfil) this.router.navigateByUrl(this.destino());
      else if (!this.auth.perfilPendientePorRed()) this.router.navigate(['/auth/login'], { queryParams: { returnUrl: this.destino() } });
    } finally {
      this.reintentando.set(false);
    }
  }
}
