import { Component, ElementRef, ViewChild, inject, signal } from '@angular/core';
import {
  ReactiveFormsModule,
  FormBuilder,
  Validators,
  FormGroup,
} from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AutenticacionService, conTimeout, traducirErrorAuth } from '../../../core/services/auth.service';
import { AuthShellComponent } from '../auth-shell/auth-shell.component';
import { AlternarPasswordDirective } from '../../../core/directives/alternar-password.directive';
import { FuerzaPasswordPipe } from '../../../core/pipes/fuerza-password.pipe';
import {
  contrasenasCoincidentesValidador,
  fechaNacimientoValidador,
  partesFecha,
  passwordPoliticaValidador,
} from '../../../core/utils/validadores';

@Component({
  selector: 'app-register',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    RouterLink,
    AuthShellComponent,
    AlternarPasswordDirective,
    FuerzaPasswordPipe,
  ],
  templateUrl: './register.component.html',
  styleUrl: './register.component.scss',
})
export class RegisterComponent {
  private fb = inject(FormBuilder);
  private auth = inject(AutenticacionService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);

  @ViewChild('nombreInput') nombreInput!: ElementRef<HTMLInputElement>;
  @ViewChild('fechaInput') fechaInput!: ElementRef<HTMLInputElement>;

  readonly PORCENTAJE_DESCUENTO = 20;

  // Zoneless signals
  pasoActual = signal<1 | 2>(1);
  cargando = signal<boolean>(false);
  mensajeError = signal<string | null>(null);

  // Opciones para los selectores
  /** true si el campo de fecha ya se tocó y tiene algún error (para aria-invalid). */
  fechaConError(): boolean {
    const errores = ['fechaIncompleta', 'fechaFormato', 'fechaInvalida', 'fechaFutura', 'anioInvalido'];
    return !!this.form.get('fechaNacimiento')?.touched && errores.some((e) => this.form.hasError(e));
  }

  /** Escribe la fecha como DD/MM/AAAA agregando las barras mientras se tipea. */
  formatearFecha(evento: Event): void {
    const input = evento.target as HTMLInputElement;
    const digitos = input.value.replace(/\D/g, '').slice(0, 8);
    let texto = digitos;
    if (digitos.length > 4) texto = `${digitos.slice(0, 2)}/${digitos.slice(2, 4)}/${digitos.slice(4)}`;
    else if (digitos.length > 2) texto = `${digitos.slice(0, 2)}/${digitos.slice(2)}`;
    if (texto !== input.value) input.value = texto;
    this.form.get('fechaNacimiento')?.setValue(texto, { emitEvent: true });
  }

  gruposSanguineos = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
  coloresOjos = [
    { valor: 'marrones', label: 'Marrones' },
    { valor: 'negros', label: 'Negros' },
    { valor: 'azules', label: 'Azules' },
    { valor: 'verdes', label: 'Verdes' },
    { valor: 'grises', label: 'Grises' },
    { valor: 'avellana', label: 'Avellana' },
  ];

  form: FormGroup = this.fb.group(
    {
      // Paso 1: Cuenta
      nombre: ['', [Validators.required, Validators.minLength(2)]],
      apellido: ['', [Validators.required, Validators.minLength(2)]],
      email: ['', [Validators.required, Validators.email]],
      password: ['', [Validators.required, passwordPoliticaValidador]],
      confirmarPassword: ['', [Validators.required]],

      // Paso 2: Tu perfil (Empieza con valores vacíos en la fecha)
      fechaNacimiento: ['', [Validators.required]],
      grupo_sanguineo: ['O+', [Validators.required]],
      color_ojos: ['marrones', [Validators.required]],
      dias_vacaciones: [14, [Validators.required, Validators.min(0), Validators.max(365)]],
    },
    {
      validators: [fechaNacimientoValidador, contrasenasCoincidentesValidador],
    }
  );

  avanzarPaso() {
    const camposPaso1 = ['nombre', 'apellido', 'email', 'password', 'confirmarPassword'];
    let esPaso1Valido = true;

    for (const c of camposPaso1) {
      const control = this.form.get(c);
      control?.markAsTouched();
      control?.updateValueAndValidity();
      if (control?.invalid) {
        esPaso1Valido = false;
      }
    }

    if (this.form.hasError('noCoinciden')) {
      esPaso1Valido = false;
      this.form.get('confirmarPassword')?.markAsTouched();
    }

    if (!esPaso1Valido) {
      this.form.markAllAsTouched();
      return;
    }

    this.mensajeError.set(null);
    this.pasoActual.set(2);
    setTimeout(() => this.fechaInput?.nativeElement?.focus(), 100);
  }

  volverPaso() {
    this.mensajeError.set(null);
    this.pasoActual.set(1);
    setTimeout(() => this.nombreInput?.nativeElement?.focus(), 100);
  }

  cambiarVacaciones(delta: number) {
    const actual = Number(this.form.get('dias_vacaciones')?.value ?? 0);
    const nuevo = Math.min(365, Math.max(0, actual + delta));
    this.form.patchValue({ dias_vacaciones: nuevo });
  }

  seleccionarColorOjos(color: string) {
    this.form.patchValue({ color_ojos: color });
  }

  async enviar() {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.mensajeError.set(null);
    this.cargando.set(true);

    const v = this.form.getRawValue();

    // Formatear fecha_nacimiento como YYYY-MM-DD
    const p = partesFecha(v.fechaNacimiento)!; // el validador ya garantizó el formato
    const fechaNac = `${p.anio}-${String(p.mes).padStart(2, '0')}-${String(p.dia).padStart(2, '0')}`;

    const datosPerfil = {
      nombre: v.nombre.trim(),
      apellido: v.apellido.trim(),
      fecha_nacimiento: fechaNac,
      grupo_sanguineo: v.grupo_sanguineo,
      color_ojos: v.color_ojos,
      dias_vacaciones: Number(v.dias_vacaciones),
    };

    try {
      await conTimeout(this.auth.registrar(v.email.trim(), v.password, datosPerfil), 20000);

      const returnUrl = this.route.snapshot.queryParamMap.get('returnUrl');
      this.router.navigateByUrl(returnUrl || '/peliculas');
    } catch (e: any) {
      // Fallos de perfil ('perfil_lectura' | 'perfil_red'): el servicio ya cerró la sesión y avisó con un toast.
      if (!String(e?.code || '').startsWith('perfil_')) this.mensajeError.set(traducirErrorAuth(e));
    } finally {
      this.cargando.set(false);
    }
  }
}
