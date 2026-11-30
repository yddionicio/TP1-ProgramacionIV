import { Component, inject, computed, effect, signal, HostListener, ElementRef, viewChild, afterNextRender, Injector } from '@angular/core';
import { Router, RouterOutlet, RouterLink, RouterLinkActive, NavigationEnd } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { filter, map } from 'rxjs';
import { AutenticacionService } from './core/services/auth.service';
import { AlertasEstrenoService } from './core/services/alertas-estreno.service';
import { PwaService } from './core/services/pwa.service';
import { ToastService } from './core/services/toast.service';
import { EstadoCompraService } from './core/services/estado-compra.service';
import { PrecioArsPipe } from './core/pipes/precio-ars.pipe';
import { SoloRolDirective } from './core/directives/solo-rol.directive';
import { CampanaNotificacionesComponent } from './core/componentes/campana-notificaciones/campana-notificaciones.component';
import { NotificacionesService } from './core/services/notificaciones.service';
import { PermisosService } from './core/services/permisos.service';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, PrecioArsPipe, SoloRolDirective, CampanaNotificacionesComponent],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  auth = inject(AutenticacionService);
  alertasService = inject(AlertasEstrenoService);
  /** Permisos del panel: el enlace "Panel" se ve para administradores y roles personalizados. */
  permisos = inject(PermisosService);
  pwaService = inject(PwaService);
  toastService = inject(ToastService);
  estadoCompra = inject(EstadoCompraService);
  private router = inject(Router);
  private injector = inject(Injector);

  private botonMenu = viewChild<ElementRef<HTMLButtonElement>>('botonMenu');
  private menuContenedor = viewChild<ElementRef<HTMLElement>>('menuContenedor');

  menuUsuarioAbierto = signal<boolean>(false);

  urlActual = toSignal(
    this.router.events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd),
      map(e => e.urlAfterRedirects)
    ),
    { initialValue: this.router.url }
  );

  esAdmin = computed(() => this.urlActual().startsWith('/admin'));
  esEmpleado = computed(() => this.urlActual().startsWith('/empleado'));
  esPanelInterno = computed(() => this.esAdmin() || this.esEmpleado());

  usuario = computed(() => this.auth.usuarioActual());
  cargandoPerfil = computed(() => this.auth.cargandoPerfil());

  // Iniciales y nombre corto
  inicialesUsuario = computed(() => {
    const u = this.usuario();
    if (!u) return '';
    const n = (u.nombre || '').trim();
    const a = (u.apellido || '').trim();
    if (n && a) return `${n[0]}${a[0]}`.toUpperCase();
    if (n) return n.slice(0, 2).toUpperCase();
    return 'U';
  });

  nombreCorto = computed(() => {
    const u = this.usuario();
    if (!u) return '';
    const n = (u.nombre || '').trim().split(' ')[0];
    return n || 'Usuario';
  });

  constructor() {
    // Notificaciones: se inyecta acá para que la suscripción siga la sesión en toda la app
    inject(NotificacionesService);

    // Al abrir la app o al iniciar sesión: verificar si alguna película suscrita abrió su venta
    effect(() => {
      const u = this.usuario();
      if (u) {
        this.alertasService.verificarAlertasPendientes(u.id);
      }
    });

    // Cerrar menú al cambiar de ruta
    this.router.events.pipe(
      filter(e => e instanceof NavigationEnd)
    ).subscribe(() => {
      this.menuUsuarioAbierto.set(false);
    });
  }

  alternarMenuUsuario() {
    const abrir = !this.menuUsuarioAbierto();
    this.menuUsuarioAbierto.set(abrir);
    if (abrir) {
      // Llevar el foco al primer ítem cuando el panel ya está en el DOM
      afterNextRender(() => this.itemsMenu()[0]?.focus(), { injector: this.injector });
    }
  }

  cerrarMenuUsuario(devolverFoco = false) {
    if (!this.menuUsuarioAbierto()) return;
    this.menuUsuarioAbierto.set(false);
    if (devolverFoco) this.botonMenu()?.nativeElement.focus();
  }

  private itemsMenu(): HTMLElement[] {
    const cont = this.menuContenedor()?.nativeElement;
    return cont ? Array.from(cont.querySelectorAll<HTMLElement>('.dropdown-item')) : [];
  }

  /** Flechas arriba/abajo, Home y End recorren los ítems del menú. */
  navegarMenuConFlechas(evento: KeyboardEvent) {
    const items = this.itemsMenu();
    if (items.length === 0) return;
    const actual = items.indexOf(document.activeElement as HTMLElement);
    let siguiente = -1;
    if (evento.key === 'ArrowDown') siguiente = (actual + 1) % items.length;
    else if (evento.key === 'ArrowUp') siguiente = (actual - 1 + items.length) % items.length;
    else if (evento.key === 'Home') siguiente = 0;
    else if (evento.key === 'End') siguiente = items.length - 1;
    if (siguiente >= 0) {
      evento.preventDefault();
      items[siguiente].focus();
    }
  }

  @HostListener('document:keydown.escape')
  manejarEscape() {
    this.cerrarMenuUsuario(true);
  }

  @HostListener('document:click', ['$event.target'])
  manejarClickAfuera(target: EventTarget | null) {
    if (!this.menuUsuarioAbierto() || !target) return;
    const dentro = this.menuContenedor()?.nativeElement.contains(target as Node);
    if (!dentro) this.cerrarMenuUsuario();
  }

  /** Cierra el menú si el foco sale del contenedor (por ejemplo con Tab). */
  @HostListener('document:focusin', ['$event.target'])
  manejarFocoAfuera(target: EventTarget | null) {
    if (!this.menuUsuarioAbierto() || !target) return;
    const dentro = this.menuContenedor()?.nativeElement.contains(target as Node);
    if (!dentro) this.cerrarMenuUsuario();
  }

  async cerrarSesion() {
    this.cerrarMenuUsuario();
    await this.auth.cerrarSesion();
    this.estadoCompra.limpiarTodo();
    this.estadoCompra.limpiarRecompensaElegida();
    await this.router.navigate(['/peliculas']);
    this.toastService.exito('Cerraste sesión. ¡Hasta la próxima!');
  }
}
