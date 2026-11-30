import { Router, UrlTree } from '@angular/router';
import { AutenticacionService } from '../services/auth.service';

/**
 * Si hay sesión pero el perfil no se pudo cargar por falta de conexión, los guards no mandan al login
 * (la sesión sigue abierta): llevan a /sin-conexion, que vuelve a la página pedida al reconectar.
 */
export function rutaSinConexion(auth: AutenticacionService, router: Router, url: string): UrlTree | null {
  return auth.perfilPendientePorRed() ? router.createUrlTree(['/sin-conexion'], { queryParams: { volver: url } }) : null;
}
