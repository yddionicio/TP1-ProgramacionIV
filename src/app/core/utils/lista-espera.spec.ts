import {
  avisoPocasButacas,
  esActiva,
  estadoOferta,
  esReservaVencida,
  formatoCuentaRegresiva,
  horaBA,
  insigniaEspera,
  mensajeErrorEspera,
  msRestantes,
  validarCantidadEspera,
} from './lista-espera';
import { iconoNotificacion } from './notificaciones';

describe('validarCantidadEspera', () => {
  it('acepta de 1 a 6 butacas', () => {
    expect(validarCantidadEspera(1)).toBeNull();
    expect(validarCantidadEspera(6)).toBeNull();
  });
  it('rechaza fuera de rango, decimales y vacío', () => {
    expect(validarCantidadEspera(0)).toBe('La cantidad debe ser de 1 a 6 butacas.');
    expect(validarCantidadEspera(7)).toBe('La cantidad debe ser de 1 a 6 butacas.');
    expect(validarCantidadEspera(1.5)).toBe('Elegí cuántas butacas querés.');
    expect(validarCantidadEspera(null)).toBe('Elegí cuántas butacas querés.');
  });
});

describe('insigniaEspera y esActiva', () => {
  it('textos por estado', () => {
    expect(insigniaEspera('esperando').texto).toBe('En espera');
    expect(insigniaEspera('notificada').texto).toBe('¡Te toca comprar!');
    expect(insigniaEspera('comprada').texto).toBe('Comprada');
    expect(insigniaEspera('vencida').texto).toBe('Vencida');
    expect(insigniaEspera('cancelada').texto).toBe('Cancelada');
  });
  it('activas: esperando y notificada', () => {
    expect(esActiva('esperando')).toBe(true);
    expect(esActiva('notificada')).toBe(true);
    expect(esActiva('comprada')).toBe(false);
    expect(esActiva('vencida')).toBe(false);
  });
});

describe('cuenta regresiva', () => {
  const ahora = new Date('2026-11-30T10:00:00Z').getTime();
  it('msRestantes nunca es negativo', () => {
    expect(msRestantes('2026-11-30T10:15:00Z', ahora)).toBe(15 * 60_000);
    expect(msRestantes('2026-11-30T09:59:00Z', ahora)).toBe(0);
    expect(msRestantes(null, ahora)).toBe(0);
    expect(msRestantes('no', ahora)).toBe(0);
  });
  it('formato mm:ss y h:mm:ss', () => {
    expect(formatoCuentaRegresiva(15 * 60_000)).toBe('15:00');
    expect(formatoCuentaRegresiva(65_400)).toBe('01:05');
    expect(formatoCuentaRegresiva(0)).toBe('00:00');
    expect(formatoCuentaRegresiva(3_723_000)).toBe('1:02:03');
  });
  it('horaBA', () => {
    expect(horaBA('2026-11-30T23:05:00Z')).toBe('20:05');
    expect(horaBA(null)).toBe('');
  });
});

describe('mensajes', () => {
  it('errores de la base se muestran tal cual; sin sesión, mensaje propio', () => {
    expect(mensajeErrorEspera({ code: 'P0001', message: 'Ya estás en la lista de espera de esta función' })).toBe('Ya estás en la lista de espera de esta función');
    expect(mensajeErrorEspera({ code: '42501', message: 'permission denied' })).toBe('Iniciá sesión para anotarte en la lista de espera.');
    expect(mensajeErrorEspera(null)).toBe('No pudimos completar la operación. Probá de nuevo.');
  });
  it('detecta la reserva vencida de confirmar_compra', () => {
    expect(esReservaVencida('Alguna de las butacas está reservada por otra persona')).toBe(true);
    expect(esReservaVencida('La butaca ya fue vendida')).toBe(false);
  });
  it('íconos de las notificaciones de la lista', () => {
    for (const t of ['lista_espera_disponible', 'lista_espera_vencida', 'lista_espera_cerrada']) expect(iconoNotificacion(t)).toBe('hourglass_top');
  });
});

describe('estadoOferta (aviso del checkout)', () => {
  const ahora = new Date('2026-11-30T14:22:00Z').getTime();
  it('con tiempo: no vencida y el restante', () => {
    expect(estadoOferta('2026-11-30T14:22:48Z', ahora)).toEqual({ vencida: false, restante: '00:48' });
  });
  it('al llegar a cero: vencida', () => {
    expect(estadoOferta('2026-11-30T14:21:59Z', ahora)).toEqual({ vencida: true, restante: '00:00' });
  });
  it('sin fecha válida: null', () => {
    expect(estadoOferta(null, ahora)).toBeNull();
    expect(estadoOferta('no', ahora)).toBeNull();
  });
});

describe('avisoPocasButacas', () => {
  it('avisa con 1 a 5 libres, en singular y plural', () => {
    expect(avisoPocasButacas(1)).toBe('¡Queda 1 butaca!');
    expect(avisoPocasButacas(2)).toBe('¡Quedan 2 butacas!');
    expect(avisoPocasButacas(5)).toBe('¡Quedan 5 butacas!');
  });

  it('no avisa agotada (0), con más de 5 ni sin dato', () => {
    expect(avisoPocasButacas(0)).toBeNull();
    expect(avisoPocasButacas(6)).toBeNull();
    expect(avisoPocasButacas(undefined)).toBeNull();
    expect(avisoPocasButacas(null)).toBeNull();
  });
});
