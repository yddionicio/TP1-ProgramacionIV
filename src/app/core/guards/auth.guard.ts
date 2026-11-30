import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AutenticacionService } from '../services/auth.service';
import { rutaSinConexion } from './sin-conexion';

export const authGuard: CanActivateFn = async (_route, state) => {
  const auth = inject(AutenticacionService);
  const router = inject(Router);

  const perfil = await auth.esperarPerfil();
  if (perfil) {
    return true;
  }
  const offline = rutaSinConexion(auth, router, state.url);
  if (offline) return offline;

  return router.createUrlTree(['/auth/login'], {
    queryParams: { returnUrl: state.url },
  });
};
