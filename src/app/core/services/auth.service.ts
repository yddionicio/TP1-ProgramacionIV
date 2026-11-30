import { Injectable, computed, inject, signal } from '@angular/core';
import { AuthChangeEvent, Session } from '@supabase/supabase-js';
import { SupabaseService } from './supabase.service';
import { PerfilUsuario } from '../models/perfil-usuario.model';
import { ToastService } from './toast.service';

export function traducirErrorAuth(e: any): string {
  // En desarrollo loguear el error completo (status, code, message)
  console.error('Error de autenticación:', {
    status: e?.status,
    code: e?.code,
    message: e?.message,
    name: e?.name,
    raw: e,
  });

  const code = (e?.code || '').toLowerCase();

  if (code === 'config_confirmacion_email') {
    return 'La confirmación de email está activada en Supabase; debe estar desactivada';
  }
  if (code === 'perfil_lectura') {
    return MENSAJES_FALLO_PERFIL.lectura;
  }
  if (code === 'perfil_red') {
    return MENSAJES_FALLO_PERFIL.red;
  }
  if (code === 'timeout') {
    return 'La conexión tardó demasiado. Intentá de nuevo.';
  }
  if (code === 'weak_password') {
    return 'La contraseña es demasiado débil: usá 8 o más caracteres con mayúscula y número.';
  }
  if (code === 'email_address_invalid') {
    return 'Ese email no es válido.';
  }
  if (code === 'user_already_exists') {
    return 'Ese email ya tiene una cuenta. Iniciá sesión.';
  }
  if (code === 'signup_disabled') {
    return 'El registro de nuevos usuarios está deshabilitado temporalmente.';
  }
  if (code === 'email_provider_disabled') {
    return 'El registro por email no está habilitado.';
  }
  if (code === 'over_email_send_rate_limit') {
    return 'Se alcanzó el límite de registros por ahora. Esperá unos minutos.';
  }
  if (code === 'captcha_failed') {
    return 'Error al validar el captcha.';
  }
  if (code === 'invalid_credentials') {
    return 'Email o contraseña incorrectos.';
  }

  // Fallbacks si Supabase devolviera el código dentro del mensaje
  const msgLower = (e?.message || '').toLowerCase();
  if (msgLower.includes('weak password') || msgLower.includes('password should be at least')) {
    return 'La contraseña es demasiado débil: usá 8 o más caracteres con mayúscula y número.';
  }
  if (msgLower.includes('invalid login credentials') || msgLower.includes('invalid_credentials')) {
    return 'Email o contraseña incorrectos.';
  }
  if (
    msgLower.includes('user already registered') ||
    msgLower.includes('user_already_exists') ||
    msgLower.includes('already exists') ||
    msgLower.includes('unique_violation')
  ) {
    return 'Ese email ya tiene una cuenta. Iniciá sesión.';
  }
  if (msgLower.includes('rate limit') || msgLower.includes('over_email_send_rate_limit')) {
    return 'Se alcanzó el límite de registros por ahora. Esperá unos minutos.';
  }

  return 'Ocurrió un error inesperado. Por favor, intentá de nuevo.';
}

/**
 * Por qué no se pudo cargar el perfil de `usuarios` habiendo sesión:
 * - 'lectura': la base respondió, pero sin fila o con un error propio (RLS, permisos, columna).
 * - 'red': la consulta no llegó a la base (sin conexión, timeout, CORS, DNS).
 */
export type FalloPerfil = 'lectura' | 'red';

export const MENSAJES_FALLO_PERFIL: Record<FalloPerfil, string> = {
  lectura:
    'No se pudo leer tu perfil, así que cerramos la sesión. Si vuelve a pasar, avisale al personal del cine.',
  red: 'No pudimos conectarnos para cargar tu perfil, así que cerramos la sesión. Revisá tu conexión e ingresá de nuevo.',
};

/** Error de PostgREST sin código de la base = la consulta no llegó (falla de red). */
function esErrorDeRed(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  if (error.code) return false;
  const m = (error.message || '').toLowerCase();
  return m.includes('fetch') || m.includes('network') || m.includes('load failed') || m.includes('timeout') || !m;
}

export function conTimeout<T>(promesa: Promise<T>, ms = 20000): Promise<T> {
  let timer: any;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      const err = new Error('La conexión tardó demasiado. Intentá de nuevo.');
      (err as any).code = 'timeout';
      reject(err);
    }, ms);
  });

  return Promise.race([promesa, timeoutPromise]).finally(() => {
    clearTimeout(timer);
  });
}

@Injectable({ providedIn: 'root' })
export class AutenticacionService {
  /** Perfil de la tabla `usuarios` del usuario logueado (null = sin sesión). */
  usuarioActual = signal<PerfilUsuario | null>(null);
  /** true mientras se resuelve la sesión inicial o se carga el perfil. */
  cargandoPerfil = signal<boolean>(true);

  private toast = inject(ToastService);

  haySesion = computed(() => this.usuarioActual() !== null);

  /** Se resuelve cuando terminó de procesarse la sesión inicial (INITIAL_SESSION). */
  private resolverInicial!: () => void;
  private sesionInicialLista = new Promise<void>((r) => (this.resolverInicial = r));

  /** Motivo por el que falló la última carga de perfil (null si salió bien). */
  private ultimoFallo: FalloPerfil | null = null;

  /**
   * Hay sesión en Supabase Auth pero el perfil no se pudo cargar por falta de conexión.
   * La sesión se conserva y el perfil se vuelve a pedir al recuperar la red. Los guards usan
   * esta señal para mostrar "Sin conexión" en lugar de mandar al login.
   */
  perfilPendientePorRed = signal<boolean>(false);
  private idPerfilPendiente: string | null = null;
  private escuchandoOnline = false;

  /** Login o registro en curso: ellos mismos cargan el perfil y reportan errores. */
  private operacionExplicita = false;

  /** Carga de perfil en curso (single-flight para evitar consultas duplicadas). */
  private cargaEnCurso: { id: string; promesa: Promise<PerfilUsuario | null> } | null = null;

  constructor(private supabase: SupabaseService) {
    if (typeof window === 'undefined') {
      // Sin navegador (build/SSR): no hay sesión que resolver.
      this.cargandoPerfil.set(false);
      this.resolverInicial();
      return;
    }

    // IMPORTANTE: el callback de onAuthStateChange se ejecuta dentro del lock interno de
    // supabase-js. Si dentro de él se hace `await` de una consulta (que a su vez pide la
    // sesión), la librería queda bloqueada y el login nunca termina. Por eso el trabajo se
    // difiere con setTimeout y el callback retorna de inmediato.
    this.supabase.client.auth.onAuthStateChange((evento: AuthChangeEvent, sesion: Session | null) => {
      setTimeout(() => this.procesarCambioSesion(evento, sesion), 0);
    });
  }

  private async procesarCambioSesion(evento: AuthChangeEvent, sesion: Session | null) {
    try {
      const userId = sesion?.user?.id;
      if (!userId) {
        this.usuarioActual.set(null);
        this.limpiarPendientePorRed();
        return;
      }
      if (this.operacionExplicita) return;
      // El evento llega diferido: si mientras tanto se cerró la sesión (p. ej. login fallido), ignorarlo.
      const { data: actual } = await this.supabase.client.auth.getSession();
      if (actual.session?.user?.id !== userId) return;
      // Refresco de token o actualización del mismo usuario ya cargado: no recargar.
      if (this.usuarioActual()?.id === userId && evento !== 'USER_UPDATED') return;

      this.cargandoPerfil.set(true);
      const perfil = await this.cargarPerfil(userId, 3);
      if (!perfil) {
        // Sin conexión la sesión NO se cierra (la PWA tiene que poder abrirse offline): se reintenta al volver la red.
        if (this.ultimoFallo === 'red') this.conservarSesionSinRed(userId);
        else await this.descartarSesionSinPerfil();
      }
    } catch (e) {
      console.error('Error al procesar el cambio de sesión:', e);
    } finally {
      if (!this.cargaEnCurso) this.cargandoPerfil.set(false);
      if (evento === 'INITIAL_SESSION') this.resolverInicial();
    }
  }

  /**
   * Registra un nuevo usuario llamando a supabase.auth.signUp CON metadata.
   * NO inserta en la tabla `usuarios` desde el navegador (lo hace el trigger al_crear_usuario_auth).
   * La confirmación de email debe estar DESACTIVADA en Supabase: si signUp no devuelve
   * sesión se lanza un error de configuración.
   */
  async registrar(email: string, password: string, datos: Partial<PerfilUsuario>): Promise<PerfilUsuario | null> {
    this.operacionExplicita = true;
    try {
      return await this.registrarInterno(email, password, datos);
    } finally {
      this.operacionExplicita = false;
    }
  }

  private async registrarInterno(email: string, password: string, datos: Partial<PerfilUsuario>): Promise<PerfilUsuario | null> {
    const { data, error } = await this.supabase.client.auth.signUp({
      email,
      password,
      options: {
        data: {
          nombre: datos.nombre,
          apellido: datos.apellido,
          fecha_nacimiento: datos.fecha_nacimiento,
          grupo_sanguineo: datos.grupo_sanguineo,
          color_ojos: datos.color_ojos,
          dias_vacaciones: datos.dias_vacaciones ?? 0,
        },
      },
    });

    if (error) throw error;
    if (!data.user) {
      throw new Error('No se pudo crear el usuario. Intentá nuevamente.');
    }

    if (!data.session) {
      console.error(
        'Configuración inválida en Supabase: signUp no devolvió sesión. ' +
          'Desactivá "Confirm email" en Authentication > Providers > Email.'
      );
      const err = new Error('La confirmación de email está activada en Supabase; debe estar desactivada');
      (err as any).code = 'config_confirmacion_email';
      throw err;
    }

    this.cargandoPerfil.set(true);
    try {
      const perfil = await this.cargarPerfil(data.user.id, 5);
      if (!perfil) await this.lanzarFalloPerfil();
      return perfil;
    } finally {
      this.cargandoPerfil.set(false);
    }
  }

  async iniciarSesion(email: string, password: string): Promise<PerfilUsuario | null> {
    this.cargandoPerfil.set(true);
    this.operacionExplicita = true;
    try {
      const { data, error } = await this.supabase.client.auth.signInWithPassword({ email, password });
      if (error) throw error;
      const perfil = data.user ? await this.cargarPerfil(data.user.id, 3) : null;
      if (!perfil) await this.lanzarFalloPerfil();
      return perfil;
    } finally {
      this.operacionExplicita = false;
      this.cargandoPerfil.set(false);
    }
  }

  /**
   * Espera a que la sesión inicial y cualquier carga de perfil en curso terminen.
   * La usan los guards para no decidir antes de tiempo.
   */
  async esperarPerfil(): Promise<PerfilUsuario | null> {
    await this.sesionInicialLista;
    if (this.cargaEnCurso) await this.cargaEnCurso.promesa;
    return this.usuarioActual();
  }

  /** Sesión abierta sin perfil por falta de red: se conserva y se reintenta cuando vuelve la conexión. */
  private conservarSesionSinRed(userId: string) {
    this.idPerfilPendiente = userId;
    this.perfilPendientePorRed.set(true);
    this.toast.aviso('Sin conexión: tu sesión sigue abierta. Cargamos tu perfil cuando vuelva la conexión.');
    if (!this.escuchandoOnline && typeof window !== 'undefined') {
      this.escuchandoOnline = true;
      window.addEventListener('online', () => {
        if (this.idPerfilPendiente) this.reintentarPerfilPendiente();
      });
    }
  }

  private limpiarPendientePorRed() {
    this.idPerfilPendiente = null;
    this.perfilPendientePorRed.set(false);
  }

  /**
   * Vuelve a pedir el perfil que quedó pendiente por falta de red. Si la base responde sin la fila
   * (problema de lectura, no de red), se descarta la sesión como siempre.
   */
  async reintentarPerfilPendiente(): Promise<PerfilUsuario | null> {
    const id = this.idPerfilPendiente;
    if (!id) return this.usuarioActual();
    this.cargandoPerfil.set(true);
    try {
      const perfil = await this.cargarPerfil(id, 3);
      if (perfil) {
        this.limpiarPendientePorRed();
      } else if (this.ultimoFallo !== 'red') {
        this.limpiarPendientePorRed();
        await this.descartarSesionSinPerfil();
      }
      return perfil;
    } finally {
      this.cargandoPerfil.set(false);
    }
  }

  async cerrarSesion() {
    this.limpiarPendientePorRed();
    try {
      const { error } = await this.supabase.client.auth.signOut();
      if (error) console.error('Error al cerrar sesión en Supabase:', error);
    } finally {
      this.usuarioActual.set(null);
      this.cargandoPerfil.set(false);
    }
  }

  /**
   * Hay sesión en Supabase Auth pero el perfil de `usuarios` no se pudo cargar.
   * Se cierra la sesión LOCAL para que la app no quede "logueada sin perfil" (el navbar mostraría
   * "Ingresar" y ese enlace rebotaría por soloInvitadosGuard), y se avisa con un toast que distingue
   * un problema de lectura de la base de una falla de red.
   */
  private async descartarSesionSinPerfil(): Promise<FalloPerfil> {
    const fallo = this.ultimoFallo ?? 'lectura';
    console.error(
      fallo === 'red'
        ? 'Sesión sin perfil por falla de red al consultar usuarios.'
        : 'Sesión sin perfil: la base no devolvió la fila de usuarios del usuario autenticado ' +
            '(revisar el trigger que crea el perfil y la política SELECT de usuarios).'
    );
    await this.supabase.client.auth.signOut({ scope: 'local' });
    this.usuarioActual.set(null);
    this.toast.error(MENSAJES_FALLO_PERFIL[fallo]);
    return fallo;
  }

  /** Para login y registro: descarta la sesión, avisa con toast y corta el flujo con un error tipado. */
  private async lanzarFalloPerfil(): Promise<never> {
    const fallo = await this.descartarSesionSinPerfil();
    const err = new Error(MENSAJES_FALLO_PERFIL[fallo]);
    (err as any).code = 'perfil_' + fallo;
    throw err;
  }

  /** Recarga el perfil del usuario logueado (por ejemplo, tras una compra o cancelación). */
  async refrescarPerfil(): Promise<PerfilUsuario | null> {
    const id = this.usuarioActual()?.id;
    return id ? this.cargarPerfil(id, 1) : null;
  }

  /**
   * Carga el perfil desde `usuarios` con hasta `reintentos` de 400 ms usando maybeSingle().
   */
  cargarPerfil(usuarioId: string, reintentos = 3): Promise<PerfilUsuario | null> {
    if (this.cargaEnCurso?.id === usuarioId) return this.cargaEnCurso.promesa;

    const promesa = (async () => {
      let fallo: FalloPerfil = 'lectura';
      for (let i = 0; i < reintentos; i++) {
        const { data, error } = await this.supabase.client
          .from('usuarios')
          .select('*')
          .eq('id', usuarioId)
          .maybeSingle();

        if (error) {
          fallo = esErrorDeRed(error) ? 'red' : 'lectura';
          console.error('Error al cargar el perfil de usuarios:', error);
          // postgrest-js ya reintenta las fallas de red (1 s, 2 s, 4 s): no sumar reintentos propios.
          if (fallo === 'red') break;
        } else {
          fallo = 'lectura';
        }
        if (data) {
          this.ultimoFallo = null;
          this.usuarioActual.set(data as PerfilUsuario);
          return data as PerfilUsuario;
        }
        if (i < reintentos - 1) await new Promise((r) => setTimeout(r, 400));
      }
      this.ultimoFallo = fallo;
      if (fallo === 'lectura') console.error(`La base no devolvió la fila de usuarios para el id ${usuarioId}.`);
      return null;
    })();

    const carga = { id: usuarioId, promesa };
    this.cargaEnCurso = carga;
    promesa.finally(() => {
      if (this.cargaEnCurso === carga) this.cargaEnCurso = null;
    });
    return promesa;
  }

  /** Solo actualiza las columnas con permiso de UPDATE en `usuarios`. */
  async actualizarPerfil(
    cambios: Pick<PerfilUsuario, 'nombre' | 'apellido' | 'grupo_sanguineo' | 'color_ojos' | 'dias_vacaciones'>
  ) {
    const id = this.usuarioActual()?.id;
    if (!id) throw new Error('No hay una sesión activa.');
    const { nombre, apellido, grupo_sanguineo, color_ojos, dias_vacaciones } = cambios;
    const { error } = await this.supabase.client
      .from('usuarios')
      .update({ nombre, apellido, grupo_sanguineo, color_ojos, dias_vacaciones })
      .eq('id', id);
    if (error) throw error;
    await this.cargarPerfil(id, 1);
  }
}
