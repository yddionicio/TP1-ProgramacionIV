import { Directive, Input, TemplateRef, ViewContainerRef, effect, inject } from '@angular/core';
import { AutenticacionService } from '../services/auth.service';

@Directive({
  selector: '[appSoloRol]',
  standalone: true,
})
export class SoloRolDirective {
  private templateRef = inject(TemplateRef<any>);
  private viewContainer = inject(ViewContainerRef);
  private auth = inject(AutenticacionService);

  private rolesPermitidos: string[] = [];
  private tieneVista = false;

  @Input('appSoloRol')
  set roles(valores: string | string[]) {
    this.rolesPermitidos = Array.isArray(valores) ? valores : [valores];
    this.actualizarVista();
  }

  constructor() {
    effect(() => {
      // Reacciona a cambios en usuarioActual
      this.auth.usuarioActual();
      this.actualizarVista();
    });
  }

  private actualizarVista() {
    const rolActual = this.auth.usuarioActual()?.rol;
    const permitir = rolActual && this.rolesPermitidos.includes(rolActual);

    if (permitir && !this.tieneVista) {
      this.viewContainer.createEmbeddedView(this.templateRef);
      this.tieneVista = true;
    } else if (!permitir && this.tieneVista) {
      this.viewContainer.clear();
      this.tieneVista = false;
    }
  }
}
