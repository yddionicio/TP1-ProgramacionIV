import { Component, ElementRef, ViewChild, inject, signal } from '@angular/core';
import {
  ReactiveFormsModule,
  FormBuilder,
  Validators,
  FormGroup,
  AbstractControl,
  ValidationErrors,
} from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AutenticacionService, conTimeout, traducirErrorAuth } from '../../../core/services/auth.service';
import { AuthShellComponent } from '../auth-shell/auth-shell.component';
import { AlternarPasswordDirective } from '../../../core/directives/alternar-password.directive';
import { FuerzaPasswordPipe } from '../../../core/pipes/fuerza-password.pipe';

// Validador de política de contraseña: 8+ caracteres con mayúscula y número
export function passwordPoliticaValidador(control: AbstractControl): ValidationErrors | null {
  const val = control.value;
  if (!val) return null;
  if (val.length < 8) {
    return { minlength: { requiredLength: 8, actualLength: val.length } };
  }
  const tieneMayuscula = /[A-Z]/.test(val);
  const tieneNumero = /\d/.test(val);
  if (!tieneMayuscula || !tieneNumero) {
    return { passwordDebil: true };
  }
  return null;
}

// Validador de fecha real, no futura y con año razonable (sin bloquear por edad)
export function fechaNacimientoValidador(group: AbstractControl): ValidationErrors | null {
  const diaRaw = group.get('diaNacimiento')?.value;
  const mesRaw = group.get('mesNacimiento')?.value;
  const anioRaw = group.get('anioNacimiento')?.value;

  if (diaRaw === '' || mesRaw === '' || anioRaw === '' || diaRaw == null || mesRaw == null || anioRaw == null) {
    return { fechaIncompleta: true };
  }

  const dia = Number(diaRaw);
  const mes = Number(mesRaw);
  const anio = Number(anioRaw);

  if (isNaN(dia) || isNaN(mes) || isNaN(anio) || dia <= 0 || mes <= 0 || anio <= 0) {
    return { fechaIncompleta: true };
  }

  const fecha = new Date(anio, mes - 1, dia);
  if (
    fecha.getFullYear() !== anio ||
    fecha.getMonth() !== mes - 1 ||
    fecha.getDate() !== dia
  ) {
    return { fechaInvalida: true };
  }

  const hoy = new Date();
  hoy.setHours(23, 59, 59, 999);
  if (fecha > hoy) {
    return { fechaFutura: true };
  }

  if (anio < 1900) {
    return { anioInvalido: true };
  }

  return null;
}

// Validador cruzado de confirmación de contraseña
export function contrasenasCoincidentesValidador(group: AbstractControl): ValidationErrors | null {
  const pass = group.get('password')?.value;
  const confirm = group.get('confirmarPassword')?.value;
  if (!pass || !confirm) return null;
  return pass === confirm ? null : { noCoinciden: true };
}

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
  @ViewChild('diaSelect') diaSelect!: ElementRef<HTMLSelectElement>;

  readonly PORCENTAJE_DESCUENTO = 20;

  // Zoneless signals
  pasoActual = signal<1 | 2>(1);
  cargando = signal<boolean>(false);
  mensajeError = signal<string | null>(null);

  // Opciones para los selectores
  dias = Array.from({ length: 31 }, (_, i) => i + 1);
  meses = [
    { valor: 1, nombre: 'Enero' },
    { valor: 2, nombre: 'Febrero' },
    { valor: 3, nombre: 'Marzo' },
    { valor: 4, nombre: 'Abril' },
    { valor: 5, nombre: 'Mayo' },
    { valor: 6, nombre: 'Junio' },
    { valor: 7, nombre: 'Julio' },
    { valor: 8, nombre: 'Agosto' },
    { valor: 9, nombre: 'Septiembre' },
    { valor: 10, nombre: 'Octubre' },
    { valor: 11, nombre: 'Noviembre' },
    { valor: 12, nombre: 'Diciembre' },
  ];
  anios = Array.from({ length: 110 }, (_, i) => new Date().getFullYear() - i);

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
      diaNacimiento: ['', [Validators.required]],
      mesNacimiento: ['', [Validators.required]],
      anioNacimiento: ['', [Validators.required]],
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
    setTimeout(() => this.diaSelect?.nativeElement?.focus(), 100);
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
    const diaStr = String(v.diaNacimiento).padStart(2, '0');
    const mesStr = String(v.mesNacimiento).padStart(2, '0');
    const fechaNac = `${v.anioNacimiento}-${mesStr}-${diaStr}`;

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
