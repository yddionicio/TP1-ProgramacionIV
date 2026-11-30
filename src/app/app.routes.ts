import { Routes } from '@angular/router';
import { panelGuard } from './core/guards/permisos.guard';
import { staffGuard } from './core/guards/staff.guard';
import { authGuard } from './core/guards/auth.guard';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'peliculas' },
  {
    path: 'auth',
    loadChildren: () => import('./features/auth/auth.routes').then((m) => m.AUTH_ROUTES),
  },
  {
    path: 'perfil',
    canActivate: [authGuard],
    loadComponent: () => import('./features/auth/profile/profile.component').then((m) => m.ProfileComponent),
    title: 'Mi perfil • CineApp',
  },
  {
    path: 'peliculas',
    loadChildren: () => import('./features/movies/movies.routes').then((m) => m.MOVIES_ROUTES),
  },
  {
    path: 'compra',
    loadChildren: () => import('./features/compra/compra.routes').then((m) => m.COMPRA_ROUTES),
  },
  {
    path: 'admin',
    canActivate: [panelGuard],
    loadChildren: () => import('./features/admin/admin.routes').then((m) => m.ADMIN_ROUTES),
  },
  {
    path: 'empleado',
    canActivate: [staffGuard],
    loadComponent: () =>
      import('./features/empleado/empleado.component').then((m) => m.EmpleadoComponent),
    title: 'Validación de Entradas • Modo Staff',
  },
  {
    path: 'sin-conexion',
    loadComponent: () => import('./features/sin-conexion/sin-conexion.component').then((m) => m.SinConexionComponent),
    title: 'Sin conexión • CineApp',
  },
  {
    path: '**',
    loadComponent: () =>
      import('./features/no-encontrada/no-encontrada.component').then((m) => m.NoEncontradaComponent),
    title: 'Página no encontrada • CineApp',
  },
];
