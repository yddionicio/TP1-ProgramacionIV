import { Routes } from '@angular/router';
import { authGuard } from '../../core/guards/auth.guard';

export const COMPRA_ROUTES: Routes = [
  {
    path: ':peliculaId/funciones',
    loadComponent: () => import('./seleccion-funcion/seleccion-funcion.component').then(m => m.SeleccionFuncionComponent),
  },
  {
    path: ':funcionId/butacas',
    loadComponent: () => import('./mapa-butacas/mapa-butacas.component').then(m => m.MapaButacasComponent),
  },
  {
    path: ':funcionId/candy',
    loadComponent: () => import('./checkout/checkout.component').then(m => m.CheckoutComponent),
  },
  {
    path: ':funcionId/checkout',
    loadComponent: () => import('./checkout/checkout.component').then(m => m.CheckoutComponent),
  },
  {
    // Reubicación tras una función cancelada por el cine: solo cuentas (los invitados tienen reintegro manual)
    path: 'reubicar/:compraId',
    canActivate: [authGuard],
    loadComponent: () => import('./reubicacion/reubicacion.component').then(m => m.ReubicacionComponent),
  },
  {
    path: 'confirmacion/:compraId',
    loadComponent: () => import('./confirmacion/confirmacion.component').then(m => m.ConfirmacionComponent),
  },
];