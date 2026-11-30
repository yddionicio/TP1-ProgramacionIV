import { Routes } from '@angular/router';
import { AdminLayoutComponent } from './admin-layout/admin-layout.component';
import { DashboardComponent } from './dashboard/dashboard.component';

export const ADMIN_ROUTES: Routes = [
  {
    path: '',
    component: AdminLayoutComponent,
    children: [
      {
        path: '',
        pathMatch: 'full',
        redirectTo: 'dashboard',
      },
      {
        path: 'dashboard',
        component: DashboardComponent,
        title: 'Dashboard • CineApp Admin',
      },
      {
        path: 'peliculas',
        loadComponent: () =>
          import('./peliculas/peliculas.component').then((m) => m.PeliculasComponent),
        title: 'Películas • CineApp Admin',
      },
      {
        path: 'generos',
        loadComponent: () =>
          import('./generos/generos-admin.component').then((m) => m.GenerosAdminComponent),
        title: 'Géneros • CineApp Admin',
      },
      {
        path: 'salas',
        loadComponent: () =>
          import('./salas/salas.component').then((m) => m.SalasComponent),
        title: 'Salas y Butacas • CineApp Admin',
      },
      {
        path: 'funciones',
        loadComponent: () =>
          import('./funciones/funciones.component').then((m) => m.FuncionesComponent),
        title: 'Funciones • CineApp Admin',
      },
      {
        path: 'candy',
        loadComponent: () =>
          import('./candy/candy-admin.component').then((m) => m.CandyAdminComponent),
        title: 'Candy Bar • CineApp Admin',
      },
      {
        path: 'cupones',
        loadComponent: () =>
          import('./cupones/cupones-admin.component').then((m) => m.CuponesAdminComponent),
        title: 'Cupones y Config • CineApp Admin',
      },
      {
        path: 'recompensas',
        loadComponent: () =>
          import('./recompensas/recompensas-admin.component').then((m) => m.RecompensasAdminComponent),
        title: 'Recompensas y Fidelización • CineApp Admin',
      },
      {
        path: 'propuestas',
        loadComponent: () =>
          import('./propuestas/propuestas-admin.component').then((m) => m.PropuestasAdminComponent),
        title: 'Propuestas • CineApp Admin',
      },
      {
        path: 'usuarios',
        loadComponent: () =>
          import('./usuarios/usuarios-admin.component').then((m) => m.UsuariosAdminComponent),
        title: 'Usuarios y Roles • CineApp Admin',
      },
      {
        path: 'reportes',
        loadComponent: () =>
          import('./reportes/reportes-admin.component').then((m) => m.ReportesAdminComponent),
        title: 'Reportes y Estadísticas • CineApp Admin',
      },
      {
        path: 'log',
        loadComponent: () =>
          import('./log/log-admin.component').then((m) => m.LogAdminComponent),
        title: 'Log de Actividad • CineApp Admin',
      },
      {
        // Sección inexistente del panel (p. ej. /admin/configuracion): 404 dentro del panel
        path: '**',
        loadComponent: () =>
          import('../no-encontrada/no-encontrada.component').then((m) => m.NoEncontradaComponent),
        title: 'Sección no encontrada • CineApp Admin',
      },
    ],
  },
];
