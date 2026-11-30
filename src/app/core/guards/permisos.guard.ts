import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AutenticacionService } from '../services/auth.service';
import { PermisosService } from '../services/permisos.service';
import { ToastService } from '../services/toast.service';
import { rutaSinConexion } from './sin-conexion';
import { Permiso, primeraSeccion, puede } from '../utils/permisos';

/** /admin: administrador o alguien con al menos un permiso de rol personalizado. */
export const panelGuard: CanActivateFn = async (_route, state) => {
  const auth = inject(AutenticacionService);
  const router = inject(Router);
  const toast = inject(ToastService);
  const permisos = inject(PermisosService);

  const perfil = await auth.esperarPerfil();
  if (!perfil) {
    const offline = rutaSinConexion(auth, router, state.url);
    if (offline) return offline;
    return router.createUrlTree(['/auth/login'], { queryParams: { returnUrl: state.url } });
  }
  const lista = await permisos.esperar();
  if (lista.length > 0) return true;
  toast.error('No tenés permisos para entrar al panel de administración.');
  return router.parseUrl('/peliculas');
};

/** Sección del panel: exige el permiso de route.data.permiso; si no lo tiene, va a su primera sección. */
export const seccionGuard: CanActivateFn = async (route) => {
  const router = inject(Router);
  const toast = inject(ToastService);
  const permisos = inject(PermisosService);
  const lista = await permisos.esperar();
  const permiso = route.data?.['permiso'] as Permiso | undefined;
  if (permiso && puede(lista, permiso)) return true;
  const primera = primeraSeccion(lista);
  toast.aviso('No tenés permiso para esa sección del panel.');
  return router.parseUrl(primera ? `/admin/${primera}` : '/peliculas');
};

/** /admin a secas: a la primera sección permitida (no siempre al Dashboard). */
export const primeraSeccionGuard: CanActivateFn = async () => {
  const router = inject(Router);
  const lista = await inject(PermisosService).esperar();
  const primera = primeraSeccion(lista);
  return router.parseUrl(primera ? `/admin/${primera}` : '/peliculas');
};
