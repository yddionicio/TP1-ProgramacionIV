import {
  canceladaPorCine,
  creditoACuentas,
  creditoDeCancelacion,
  filasReintegro,
  insigniaCompra,
  normalizarResultadoCancelacion,
  resumirComprasACancelar,
  validarMotivoCancelacion,
} from './cancelacion';
import { iconoNotificacion } from './notificaciones';

describe('validarMotivoCancelacion', () => {
  it('es obligatorio y tiene mínimo 5 caracteres sin contar espacios de los extremos', () => {
    expect(validarMotivoCancelacion('')).toBe('Escribí el motivo: lo van a leer los compradores.');
    expect(validarMotivoCancelacion('     ')).toBe('Escribí el motivo: lo van a leer los compradores.');
    expect(validarMotivoCancelacion(' Lluv ')).toBe('El motivo tiene que tener al menos 5 caracteres.');
    expect(validarMotivoCancelacion('Falla')).toBeNull();
    expect(validarMotivoCancelacion('Corte de luz en la sala')).toBeNull();
  });

  it('tiene un máximo de 500', () => {
    expect(validarMotivoCancelacion('x'.repeat(500))).toBeNull();
    expect(validarMotivoCancelacion('x'.repeat(501))).toBe('El motivo puede tener hasta 500 caracteres.');
  });
});

describe('normalizarResultadoCancelacion', () => {
  it('convierte el jsonb de cancelar_funcion (numeric como texto)', () => {
    const r = normalizarResultadoCancelacion({
      compras_canceladas: 3,
      credito_total: '15400.50',
      usuarios_notificados: 2,
      invitados: [{ compra_id: 'abc', codigo_manual: '99941215', total: '3500' }],
    });
    expect(r).toEqual({ compras_canceladas: 3, credito_total: 15400.5, usuarios_notificados: 2, invitados: [{ compra_id: 'abc', codigo_manual: '99941215', total: 3500 }] });
  });

  it('tolera respuestas incompletas', () => {
    expect(normalizarResultadoCancelacion(null)).toEqual({ compras_canceladas: 0, credito_total: 0, usuarios_notificados: 0, invitados: [] });
    expect(normalizarResultadoCancelacion({ invitados: [null, { total: 1 }] }).invitados).toEqual([]);
  });
});

describe('filasReintegro (invitados a reintegrar en boletería)', () => {
  const invitados = [
    { compra_id: '9c9af5f9-7165-45bc-accc-a12f309a4e61', total: 3500 },
    { compra_id: '0f64f571-6411-4e4c-a9cc-8e0d63b2e089', total: 12000 },
  ];

  it('id corto = primeros 8 caracteres en mayúsculas; código del comprobante si se conoce; total sumado', () => {
    const codigos = new Map([['9c9af5f9-7165-45bc-accc-a12f309a4e61', '99941215']]);
    const { filas, total } = filasReintegro(invitados, codigos);
    expect(filas).toEqual([
      { compraId: '0f64f571-6411-4e4c-a9cc-8e0d63b2e089', idCorto: '0F64F571', codigoComprobante: null, total: 12000 },
      { compraId: '9c9af5f9-7165-45bc-accc-a12f309a4e61', idCorto: '9C9AF5F9', codigoComprobante: '99941215', total: 3500 },
    ]);
    expect(total).toBe(15500);
  });

  it('usa el codigo_manual que trae la RPC', () => {
    const { filas } = filasReintegro([{ compra_id: 'abcdef12-0000', codigo_manual: 'C0D1G0AA', total: 100 }]);
    expect(filas[0].codigoComprobante).toBe('C0D1G0AA');
    expect(filas[0].idCorto).toBe('ABCDEF12');
  });

  it('sin invitados: lista vacía y total 0', () => {
    expect(filasReintegro([])).toEqual({ filas: [], total: 0 });
  });
});

describe('resumirComprasACancelar', () => {
  it('separa compras con cuenta (crédito) e invitados (reintegro)', () => {
    expect(
      resumirComprasACancelar([
        { total: 3500, usuario_id: 'u1' },
        { total: '4900.5', credito_usado: 1000, usuario_id: 'u2' },
        { total: 12000, usuario_id: null },
      ])
    ).toEqual({ compras: 3, conCuenta: 2, invitados: 1, creditoEstimado: 9400.5, reintegroInvitados: 12000 });
  });

  it('creditoDeCancelacion = total + crédito usado', () => {
    expect(creditoDeCancelacion({ total: 2500, credito_usado: '7000' })).toBe(9500);
    expect(creditoDeCancelacion({ total: 3500, credito_usado: null })).toBe(3500);
  });
});

describe('insigniaCompra (estado y cancelada_por)', () => {
  it('canceladas: por el cine o por el cliente', () => {
    expect(insigniaCompra({ estado: 'cancelada', canceladaPor: 'cine' })).toEqual({ texto: 'Cancelada por el cine', clase: 'cancelada-cine' });
    expect(insigniaCompra({ estado: 'cancelada', canceladaPor: 'cliente' })).toEqual({ texto: 'Cancelada', clase: 'cancelada' });
    expect(insigniaCompra({ estado: 'cancelada', canceladaPor: null })).toEqual({ texto: 'Cancelada', clase: 'cancelada' });
  });

  it('confirmadas: utilizada, función pasada o confirmada', () => {
    expect(insigniaCompra({ estado: 'confirmada', usada: true })).toEqual({ texto: 'Utilizada', clase: 'usada' });
    expect(insigniaCompra({ estado: 'confirmada', pasada: true })).toEqual({ texto: 'Función pasada', clase: 'pasada' });
    expect(insigniaCompra({ estado: 'confirmada' })).toEqual({ texto: 'Confirmada', clase: 'confirmada' });
  });

  it('canceladaPorCine', () => {
    expect(canceladaPorCine({ estado: 'cancelada', canceladaPor: 'cine' })).toBe(true);
    expect(canceladaPorCine({ estado: 'cancelada', canceladaPor: 'cliente' })).toBe(false);
    expect(canceladaPorCine({ estado: 'confirmada', canceladaPor: 'cine' })).toBe(false);
  });
});

describe('iconoNotificacion', () => {
  it('ícono por tipo, con uno genérico para tipos nuevos', () => {
    expect(iconoNotificacion('funcion_cancelada')).toBe('event_busy');
    expect(iconoNotificacion('propuesta_aceptada')).toBe('lightbulb');
    expect(iconoNotificacion('propuesta_rechazada')).toBe('lightbulb');
    expect(iconoNotificacion('otro')).toBe('notifications');
    expect(iconoNotificacion(null)).toBe('notifications');
  });
});

describe('creditoACuentas', () => {
  it('resta los reintegros de invitados del credito_total (caso real de la prueba: 60200 - 9500)', () => {
    expect(creditoACuentas(60200, 9500)).toBe(50700);
    expect(creditoACuentas(100, 0)).toBe(100);
    expect(creditoACuentas(0, 0)).toBe(0);
  });
});
