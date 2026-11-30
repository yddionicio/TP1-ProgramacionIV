import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AutenticacionService } from '../services/auth.service';
import { rutaSinConexion } from './sin-conexion';
import { ToastService } from '../services/toast.service';

/** Solo rol 'administrador'. Espera a que el perfil termine de cargar antes de decidir. */
export const adminGuard: CanActivateFn = async (_route, state) => {
  const auth = inject(AutenticacionService);
  const router = inject(Router);
  const toast = inject(ToastService);

  const perfil = await auth.esperarPerfil();
  if (!perfil) {
    const offline = rutaSinConexion(auth, router, state.url);
    if (offline) return offline;
    return router.createUrlTree(['/auth/login'], { queryParams: { returnUrl: state.url } });
  }
  if (perfil.rol === 'administrador') {
    return true;
  }

  toast.error('No tenés permisos para entrar al panel de administración.');
  return router.parseUrl('/peliculas');
};
