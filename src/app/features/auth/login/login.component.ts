import { Component, ElementRef, ViewChild, inject, signal } from '@angular/core';
import { ReactiveFormsModule, FormBuilder, Validators, FormGroup } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AutenticacionService, conTimeout, traducirErrorAuth } from '../../../core/services/auth.service';
import { PermisosService } from '../../../core/services/permisos.service';
import { AuthShellComponent } from '../auth-shell/auth-shell.component';
import { AlternarPasswordDirective } from '../../../core/directives/alternar-password.directive';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, AuthShellComponent, AlternarPasswordDirective],
  templateUrl: './login.component.html',
  styleUrl: './login.component.scss',
})
export class LoginComponent {
  private fb = inject(FormBuilder);
  private auth = inject(AutenticacionService);
  private permisos = inject(PermisosService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);

  @ViewChild('emailInput') emailInput!: ElementRef<HTMLInputElement>;
  @ViewChild('passwordInput') passwordInput!: ElementRef<HTMLInputElement>;

  form: FormGroup = this.fb.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required]],
  });

  // Zoneless signals
  mensajeError = signal<string | null>(null);
  cargando = signal<boolean>(false);

  async enviar() {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.hacerFocoPrimerInvalido();
      return;
    }

    this.mensajeError.set(null);
    this.cargando.set(true);

    const { email, password } = this.form.getRawValue();

    try {
      const perfil = await conTimeout(this.auth.iniciarSesion(email.trim(), password), 20000);

      const returnUrl = this.route.snapshot.queryParamMap.get('returnUrl');
      if (returnUrl) {
        this.router.navigateByUrl(returnUrl);
        return;
      }

      const rol = perfil?.rol;
      // Administrador o rol personalizado: al panel (/admin lo lleva a su primera sección)
      const permisos = await this.permisos.cargar();
      if (rol === 'administrador' || permisos.length > 0) {
        this.router.navigate(['/admin']);
      } else if (rol === 'empleado') {
        this.router.navigate(['/empleado']);
      } else {
        this.router.navigate(['/peliculas']);
      }
    } catch (e: any) {
      // Fallos de perfil ('perfil_lectura' | 'perfil_red'): el servicio ya cerró la sesión y avisó con un toast.
      if (!String(e?.code || '').startsWith('perfil_')) this.mensajeError.set(traducirErrorAuth(e));
    } finally {
      this.cargando.set(false);
    }
  }

  private hacerFocoPrimerInvalido() {
    if (this.form.get('email')?.invalid && this.emailInput) {
      this.emailInput.nativeElement.focus();
    } else if (this.form.get('password')?.invalid && this.passwordInput) {
      this.passwordInput.nativeElement.focus();
    }
  }
}
