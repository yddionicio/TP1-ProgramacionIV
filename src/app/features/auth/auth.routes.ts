import { Routes } from '@angular/router';
import { soloInvitadosGuard } from '../../core/guards/solo-invitados.guard';

export const AUTH_ROUTES: Routes = [
  {
    path: 'login',
    canActivate: [soloInvitadosGuard],
    loadComponent: () => import('./login/login.component').then(m => m.LoginComponent),
  },
  {
    path: 'register',
    canActivate: [soloInvitadosGuard],
    loadComponent: () => import('./register/register.component').then(m => m.RegisterComponent),
  },
  // Ruta histórica: el perfil vive ahora en /perfil (protegida con authGuard).
  { path: 'profile', pathMatch: 'full', redirectTo: '/perfil' },
];
