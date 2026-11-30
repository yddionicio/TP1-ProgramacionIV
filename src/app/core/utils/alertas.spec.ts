import { mensajeAlerta } from './alertas';

describe('mensajeAlerta (RF-07)', () => {
  it('RLS de alertas_estreno (el error real de la base) se explica sin el texto técnico', () => {
    const err = { code: '42501', message: 'new row violates row-level security policy for table "alertas_estreno"' };
    expect(mensajeAlerta(err, false)).toBe('No pudimos activar la alerta: tu cuenta no tiene permiso. Avisale al cine.');
    expect(mensajeAlerta({ message: 'new row violates row-level security policy' }, true)).toContain('quitar la alerta');
  });

  it('alerta repetida y error genérico', () => {
    expect(mensajeAlerta({ code: '23505' }, false)).toBe('Ya tenías la alerta activada.');
    expect(mensajeAlerta(new Error('red'), false)).toBe('No pudimos activar la alerta. Probá de nuevo en un rato.');
  });
});
