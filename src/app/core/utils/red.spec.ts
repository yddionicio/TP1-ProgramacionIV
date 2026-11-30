import { esSinConexion, fechaHoraBA, inicioDelDiaUtc, ymdBuenosAires } from './red';
import { diasConFunciones } from '../../features/compra/seleccion-funcion/seleccion-funcion.component';
import { mensajeErrorAdmin } from './mensaje-error';
import { EmpleadoService, normalizarCodigo } from '../services/empleado.service';

describe('esSinConexion', () => {
  it('true si el navegador no tiene red, sea cual sea el error', () => {
    expect(esSinConexion(new Error('cualquier cosa'), true)).toBe(true);
  });

  it('reconoce los errores de fetch de cada navegador y el 504 del service worker', () => {
    expect(esSinConexion(new TypeError('Failed to fetch'), false)).toBe(true);
    expect(esSinConexion({ message: 'TypeError: NetworkError when attempting to fetch resource.' }, false)).toBe(true);
    expect(esSinConexion({ message: 'Load failed' }, false)).toBe(true);
    expect(esSinConexion({ status: 504, message: 'Gateway Timeout' }, false)).toBe(true);
  });

  it('false para un rechazo de la base', () => {
    expect(esSinConexion({ code: '42501', message: 'permission denied for table compras' }, false)).toBe(false);
    expect(esSinConexion({ code: 'P0001', message: 'La butaca ya fue vendida' }, false)).toBe(false);
    expect(esSinConexion(null, false)).toBe(false);
  });
});

describe('inicioDelDiaUtc', () => {
  it('es la misma URL durante todo el día (UTC)', () => {
    expect(inicioDelDiaUtc(new Date('2026-11-30T00:15:00Z'))).toBe('2026-11-30T00:00:00.000Z');
    expect(inicioDelDiaUtc(new Date('2026-11-30T23:59:59Z'))).toBe('2026-11-30T00:00:00.000Z');
  });
});

describe('ymdBuenosAires y diasConFunciones', () => {
  it('una función de las 21:15 de Buenos Aires queda en su día, aunque en UTC sea el siguiente', () => {
    expect(ymdBuenosAires('2026-11-30T00:15:00+00:00')).toBe('2026-11-29');
    expect(ymdBuenosAires('2026-11-30T13:00:00+00:00')).toBe('2026-11-30');
  });

  it('agrupa por día de Buenos Aires, ordenado y con nombre del día', () => {
    const dias = diasConFunciones(['2026-11-30T13:00:00Z', '2026-11-30T00:15:00Z', '2026-11-30T23:00:00Z']);
    expect(dias).toEqual([
      { ymd: '2026-11-29', diaSemana: 'Dom', diaMes: '29/11' },
      { ymd: '2026-11-30', diaSemana: 'Lun', diaMes: '30/11' },
    ]);
  });
});

describe('mensajeErrorAdmin', () => {
  it('traduce los códigos de Postgres a un mensaje claro', () => {
    expect(mensajeErrorAdmin({ code: '23503' }, 'eliminar el producto')).toBe(
      'No se pudo eliminar el producto: tiene registros asociados (ventas, combos, productos o películas).'
    );
    expect(mensajeErrorAdmin({ code: '23505' }, 'crear el género')).toBe('No se pudo crear el género: ya existe uno con ese nombre.');
    expect(mensajeErrorAdmin({ code: '42501' }, 'guardar')).toContain('no tiene permiso');
    expect(mensajeErrorAdmin({ code: '23502', message: 'null value in column "categoria_id" of relation "productos" violates not-null constraint' }, 'guardar el producto')).toBe(
      'No se pudo guardar el producto: falta completar un dato obligatorio (categoria_id).'
    );
    expect(mensajeErrorAdmin({ message: 'otro' }, 'guardar')).toBe('No se pudo guardar: otro');
    expect(mensajeErrorAdmin(null, 'guardar')).toBe('No se pudo guardar.');
  });
});

describe('Validación del QR (partes puras)', () => {
  it('normalizarCodigo acepta el código manual en minúsculas y descarta textos ajenos', () => {
    expect(normalizarCodigo(' 7d520a78 ')).toBe('7D520A78');
    expect(normalizarCodigo('hola')).toBeNull();
    expect(normalizarCodigo('')).toBeNull();
  });

  it('textoItemHablado lee el contenido del combo (sin el signo ×)', () => {
    const combo = { nombre: 'Combo Pareja', cantidad: 1, contenido: [{ nombre: 'Gaseosa chica', cantidad: 2 }, { nombre: 'Pochoclo grande', cantidad: 1 }] };
    expect(EmpleadoService.textoItemHablado(combo)).toBe('Combo Pareja, 1: 2 Gaseosa chica, 1 Pochoclo grande');
    expect(EmpleadoService.textoItemHablado({ nombre: 'Combo Pareja', cantidad: 1, contenido: [] })).toBe('Combo Pareja, 1');
  });
});

describe('fechaHoraBA', () => {
  it('convierte el ISO en UTC a DD/MM/AAAA HH:mm de Buenos Aires', () => {
    expect(fechaHoraBA('2027-11-24T23:00:00+00:00')).toBe('24/11/2027 20:00');
    expect(fechaHoraBA('2026-11-30T00:15:00Z')).toBe('29/11/2026 21:15');
  });

  it('deja tal cual lo que no es una fecha y devuelve vacío para null', () => {
    expect(fechaHoraBA('sin fecha')).toBe('sin fecha');
    expect(fechaHoraBA(null)).toBe('');
  });
});
