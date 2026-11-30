/**
 * Roles personalizados: permisos por sección del panel. Funciones puras: se prueban en permisos.spec.ts.
 * El administrador tiene todos (mis_permisos() le devuelve también 'usuarios').
 */

export type Permiso = 'reportes' | 'peliculas' | 'salas' | 'funciones' | 'candy' | 'cupones' | 'recompensas' | 'log' | 'propuestas' | 'usuarios';

/** Secciones del panel en el orden del menú lateral, con el permiso que las habilita. */
export const SECCIONES_PANEL: { ruta: string; permiso: Permiso; etiqueta: string }[] = [
  { ruta: 'dashboard', permiso: 'reportes', etiqueta: 'Dashboard' },
  { ruta: 'peliculas', permiso: 'peliculas', etiqueta: 'Películas' },
  { ruta: 'generos', permiso: 'peliculas', etiqueta: 'Géneros' },
  { ruta: 'salas', permiso: 'salas', etiqueta: 'Salas y Butacas' },
  { ruta: 'funciones', permiso: 'funciones', etiqueta: 'Funciones' },
  { ruta: 'candy', permiso: 'candy', etiqueta: 'Candy Bar' },
  { ruta: 'cupones', permiso: 'cupones', etiqueta: 'Cupones y Config' },
  { ruta: 'recompensas', permiso: 'recompensas', etiqueta: 'Recompensas' },
  { ruta: 'propuestas', permiso: 'propuestas', etiqueta: 'Propuestas' },
  { ruta: 'usuarios', permiso: 'usuarios', etiqueta: 'Usuarios y Roles' },
  { ruta: 'roles', permiso: 'usuarios', etiqueta: 'Roles' },
  { ruta: 'reportes', permiso: 'reportes', etiqueta: 'Reportes' },
  { ruta: 'log', permiso: 'log', etiqueta: 'Log de Actividad' },
];

/** Permisos que se pueden asignar a un rol personalizado ('usuarios' es solo del administrador). */
export const PERMISOS_ASIGNABLES: { clave: Exclude<Permiso, 'usuarios'>; nombre: string; incluye: string }[] = [
  { clave: 'reportes', nombre: 'Reportes', incluye: 'Dashboard y Reportes (facturación, películas más vistas, candy).' },
  { clave: 'peliculas', nombre: 'Películas', incluye: 'Películas y Géneros (alta, edición, pósters).' },
  { clave: 'salas', nombre: 'Salas', incluye: 'Salas y butacas (tipo de butaca, activar o desactivar).' },
  { clave: 'funciones', nombre: 'Funciones', incluye: 'Programar, mover, eliminar y cancelar funciones.' },
  { clave: 'candy', nombre: 'Candy bar', incluye: 'Productos, combos y categorías.' },
  { clave: 'cupones', nombre: 'Cupones y configuración', incluye: 'Cupones, recargo VIP y minutos de espera.' },
  { clave: 'recompensas', nombre: 'Recompensas', incluye: 'Recompensas de puntos.' },
  { clave: 'log', nombre: 'Log de actividad', incluye: 'Registro de actividad (con nombres de usuario).' },
  { clave: 'propuestas', nombre: 'Propuestas', incluye: 'Aceptar o rechazar propuestas de películas.' },
];

export function permisoDeSeccion(ruta: string): Permiso | null {
  return SECCIONES_PANEL.find((s) => s.ruta === ruta)?.permiso ?? null;
}

export function puede(permisos: readonly string[], permiso: Permiso | null): boolean {
  return !!permiso && permisos.includes(permiso);
}

export function seccionesPermitidas(permisos: readonly string[]): string[] {
  return SECCIONES_PANEL.filter((s) => permisos.includes(s.permiso)).map((s) => s.ruta);
}

/** Primera sección del menú que la persona puede abrir, o null si no tiene ninguna. */
export function primeraSeccion(permisos: readonly string[]): string | null {
  return seccionesPermitidas(permisos)[0] ?? null;
}

export function tienePanel(permisos: readonly string[]): boolean {
  return permisos.length > 0;
}

export const NOMBRE_ROL_MIN = 2;
export const NOMBRE_ROL_MAX = 50;

/** Errores del formulario de rol: nombre 2–50 (sin espacios de los extremos) y al menos un permiso asignable. */
export function validarRol(nombre: string | null | undefined, permisos: readonly string[]): { nombre: string | null; permisos: string | null } {
  const largo = (nombre ?? '').trim().length;
  const asignables = PERMISOS_ASIGNABLES.map((p) => p.clave as string);
  return {
    nombre: largo === 0 ? 'Escribí el nombre del rol.' : largo < NOMBRE_ROL_MIN ? `El nombre tiene que tener al menos ${NOMBRE_ROL_MIN} caracteres.` : largo > NOMBRE_ROL_MAX ? `El nombre puede tener hasta ${NOMBRE_ROL_MAX} caracteres.` : null,
    permisos: permisos.filter((p) => asignables.includes(p)).length === 0 ? 'Elegí al menos un permiso.' : null,
  };
}

export function nombrePermiso(clave: string): string {
  return PERMISOS_ASIGNABLES.find((p) => p.clave === clave)?.nombre ?? clave;
}

/** Todos los permisos (los del administrador). */
export const TODOS_LOS_PERMISOS: readonly Permiso[] = ['reportes', 'peliculas', 'salas', 'funciones', 'candy', 'cupones', 'recompensas', 'log', 'propuestas', 'usuarios'];
