import { funcionesParaReubicar } from './reubicacion';

describe('Reubicación tras una función cancelada', () => {
  const ahora = new Date('2026-12-01T12:00:00Z').getTime();
  const cancelada = { id: 'F1', fecha_hora: '2026-12-21T23:00:00Z' };
  const funciones = [
    { id: 'F1', fecha_hora: '2026-12-21T23:00:00Z', cancelada: true },
    { id: 'pasada', fecha_hora: '2026-11-30T23:00:00Z', cancelada: false },
    { id: 'lejos', fecha_hora: '2026-12-28T23:00:00Z', cancelada: false },
    { id: 'cerca-despues', fecha_hora: '2026-12-22T23:00:00Z', cancelada: false },
    { id: 'cerca-antes', fecha_hora: '2026-12-20T23:00:00Z', cancelada: false },
    { id: 'otra-cancelada', fecha_hora: '2026-12-21T20:00:00Z', cancelada: true },
    { id: 'llena', fecha_hora: '2026-12-21T20:00:00Z', cancelada: false },
    { id: 'sin-cupo', fecha_hora: '2026-12-21T21:00:00Z', cancelada: false },
  ];
  const cupo = new Map([
    ['F1', 100], ['pasada', 100], ['lejos', 4], ['cerca-despues', 50], ['cerca-antes', 50],
    ['otra-cancelada', 100], ['llena', 3],
  ]);

  it('deja solo futuras, no canceladas, con libres >= cantidad, y ordena por cercanía', () => {
    const r = funcionesParaReubicar(funciones, cupo, cancelada, 4, ahora);
    expect(r.map((f) => f.id)).toEqual(['cerca-antes', 'cerca-despues', 'lejos']);
    expect(r[2].libres).toBe(4);
  });

  it('con 3 butacas entra la que tiene exactamente 3 libres y queda primera por ser la más cercana', () => {
    const r = funcionesParaReubicar(funciones, cupo, cancelada, 3, ahora);
    expect(r.map((f) => f.id)).toEqual(['llena', 'cerca-antes', 'cerca-despues', 'lejos']);
  });

  it('sin cupo conocido no se ofrece y sin candidatas devuelve lista vacía', () => {
    expect(funcionesParaReubicar(funciones, cupo, cancelada, 1, ahora).some((f) => f.id === 'sin-cupo')).toBe(false);
    expect(funcionesParaReubicar(funciones, cupo, cancelada, 51, ahora)).toEqual([]);
    expect(funcionesParaReubicar([], cupo, cancelada, 1, ahora)).toEqual([]);
  });
});
