import { Routes } from '@angular/router';
import { AdminLayoutComponent } from './admin-layout/admin-layout.component';
import { DashboardComponent } from './dashboard/dashboard.component';
import { primeraSeccionGuard, seccionGuard } from '../../core/guards/permisos.guard';
import { permisoDeSeccion } from '../../core/utils/permisos';

/** Guard + permiso de cada sección (mapa sección → permiso en core/utils/permisos.ts). */
const conPermiso = (ruta: string) => ({ canActivate: [seccionGuard], data: { permiso: permisoDeSeccion(ruta) } });

export const ADMIN_ROUTES: Routes = [
  {
    path: '',
    component: AdminLayoutComponent,
    children: [
      {
        path: '',
        pathMatch: 'full',
        canActivate: [primeraSeccionGuard],
        children: [],
      },
      {
        path: 'dashboard',
        ...conPermiso('dashboard'),
        component: DashboardComponent,
        title: 'Dashboard • CineApp Admin',
      },
      {
        path: 'peliculas',
        ...conPermiso('peliculas'),
        loadComponent: () =>
          import('./peliculas/peliculas.component').then((m) => m.PeliculasComponent),
        title: 'Películas • CineApp Admin',
      },
      {
        path: 'generos',
        ...conPermiso('generos'),
        loadComponent: () =>
          import('./generos/generos-admin.component').then((m) => m.GenerosAdminComponent),
        title: 'Géneros • CineApp Admin',
      },
      {
        path: 'salas',
        ...conPermiso('salas'),
        loadComponent: () =>
          import('./salas/salas.component').then((m) => m.SalasComponent),
        title: 'Salas y Butacas • CineApp Admin',
      },
      {
        path: 'funciones',
        ...conPermiso('funciones'),
        loadComponent: () =>
          import('./funciones/funciones.component').then((m) => m.FuncionesComponent),
        title: 'Funciones • CineApp Admin',
      },
      {
        path: 'candy',
        ...conPermiso('candy'),
        loadComponent: () =>
          import('./candy/candy-admin.component').then((m) => m.CandyAdminComponent),
        title: 'Candy Bar • CineApp Admin',
      },
      {
        path: 'cupones',
        ...conPermiso('cupones'),
        loadComponent: () =>
          import('./cupones/cupones-admin.component').then((m) => m.CuponesAdminComponent),
        title: 'Cupones y Config • CineApp Admin',
      },
      {
        path: 'recompensas',
        ...conPermiso('recompensas'),
        loadComponent: () =>
          import('./recompensas/recompensas-admin.component').then((m) => m.RecompensasAdminComponent),
        title: 'Recompensas y Fidelización • CineApp Admin',
      },
      {
        path: 'propuestas',
        ...conPermiso('propuestas'),
        loadComponent: () =>
          import('./propuestas/propuestas-admin.component').then((m) => m.PropuestasAdminComponent),
        title: 'Propuestas • CineApp Admin',
      },
      {
        path: 'usuarios',
        ...conPermiso('usuarios'),
        loadComponent: () =>
          import('./usuarios/usuarios-admin.component').then((m) => m.UsuariosAdminComponent),
        title: 'Usuarios y Roles • CineApp Admin',
      },
      {
        path: 'roles',
        ...conPermiso('roles'),
        loadComponent: () => import('./roles/roles-admin.component').then((m) => m.RolesAdminComponent),
        title: 'Roles • CineApp Admin',
      },
      {
        path: 'reportes',
        ...conPermiso('reportes'),
        loadComponent: () =>
          import('./reportes/reportes-admin.component').then((m) => m.ReportesAdminComponent),
        title: 'Reportes y Estadísticas • CineApp Admin',
      },
      {
        path: 'log',
        ...conPermiso('log'),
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
