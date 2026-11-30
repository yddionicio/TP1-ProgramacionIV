import { PERMISOS_ASIGNABLES, nombrePermiso, permisoDeSeccion, primeraSeccion, puede, seccionesPermitidas, tienePanel, validarRol } from './permisos';
import { iconoNotificacion } from './notificaciones';

describe('mapa sección -> permiso', () => {
  it('cada sección del panel tiene su permiso', () => {
    expect(permisoDeSeccion('dashboard')).toBe('reportes');
    expect(permisoDeSeccion('reportes')).toBe('reportes');
    expect(permisoDeSeccion('peliculas')).toBe('peliculas');
    expect(permisoDeSeccion('generos')).toBe('peliculas');
    expect(permisoDeSeccion('salas')).toBe('salas');
    expect(permisoDeSeccion('funciones')).toBe('funciones');
    expect(permisoDeSeccion('candy')).toBe('candy');
    expect(permisoDeSeccion('cupones')).toBe('cupones');
    expect(permisoDeSeccion('recompensas')).toBe('recompensas');
    expect(permisoDeSeccion('log')).toBe('log');
    expect(permisoDeSeccion('propuestas')).toBe('propuestas');
    expect(permisoDeSeccion('usuarios')).toBe('usuarios');
    expect(permisoDeSeccion('roles')).toBe('usuarios');
    expect(permisoDeSeccion('otra')).toBeNull();
  });

  it('usuarios no es asignable; los otros 9 sí', () => {
    const claves = PERMISOS_ASIGNABLES.map((p) => p.clave as string);
    expect(claves).toHaveLength(9);
    expect(claves).not.toContain('usuarios');
  });
});

describe('secciones permitidas y primera sección', () => {
  it('solo reportes: Dashboard y Reportes, primera Dashboard', () => {
    expect(seccionesPermitidas(['reportes'])).toEqual(['dashboard', 'reportes']);
    expect(primeraSeccion(['reportes'])).toBe('dashboard');
  });
  it('moderación (propuestas y log): primera Propuestas, en el orden del menú', () => {
    expect(seccionesPermitidas(['log', 'propuestas'])).toEqual(['propuestas', 'log']);
    expect(primeraSeccion(['log', 'propuestas'])).toBe('propuestas');
  });
  it('sin permisos: sin panel ni primera sección', () => {
    expect(primeraSeccion([])).toBeNull();
    expect(tienePanel([])).toBe(false);
    expect(tienePanel(['reportes'])).toBe(true);
  });
  it('puede', () => {
    expect(puede(['reportes'], 'reportes')).toBe(true);
    expect(puede(['reportes'], 'peliculas')).toBe(false);
    expect(puede(['reportes'], null)).toBe(false);
  });
});

describe('validarRol', () => {
  it('nombre de 2 a 50 sin contar espacios de los extremos', () => {
    expect(validarRol('', ['reportes']).nombre).toBe('Escribí el nombre del rol.');
    expect(validarRol(' A ', ['reportes']).nombre).toBe('El nombre tiene que tener al menos 2 caracteres.');
    expect(validarRol('x'.repeat(51), ['reportes']).nombre).toBe('El nombre puede tener hasta 50 caracteres.');
    expect(validarRol('Solo reportes', ['reportes']).nombre).toBeNull();
  });
  it('al menos un permiso asignable', () => {
    expect(validarRol('Rol', []).permisos).toBe('Elegí al menos un permiso.');
    expect(validarRol('Rol', ['usuarios']).permisos).toBe('Elegí al menos un permiso.');
    expect(validarRol('Rol', ['log']).permisos).toBeNull();
  });
  it('nombre legible e ícono de la notificación', () => {
    expect(nombrePermiso('cupones')).toBe('Cupones y configuración');
    expect(iconoNotificacion('rol_asignado')).toBe('admin_panel_settings');
  });
});
