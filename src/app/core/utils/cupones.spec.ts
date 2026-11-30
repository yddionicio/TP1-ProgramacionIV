import { aplicaCuponMayores, edadCumplida, hoyBA } from './cupones';

describe('Cupón para mayores de 50 (RF-30)', () => {
  it('cumple 50 hoy: le corresponde', () => {
    expect(edadCumplida('1976-11-30', '2026-11-30')).toBe(50);
    expect(aplicaCuponMayores('1976-11-30', '2026-11-30')).toBe(true);
  });

  it('cumple 50 mañana: todavía no', () => {
    expect(edadCumplida('1976-12-01', '2026-11-30')).toBe(49);
    expect(aplicaCuponMayores('1976-12-01', '2026-11-30')).toBe(false);
  });

  it('mayor de 50 sí; las cuentas de prueba (1989, 1995) no', () => {
    expect(aplicaCuponMayores('1950-01-01', '2026-11-30')).toBe(true);
    expect(aplicaCuponMayores('1989-02-03', '2026-11-30')).toBe(false);
    expect(aplicaCuponMayores('1995-06-15', '2026-11-30')).toBe(false);
  });

  it('nacido un 29 de febrero: cumple el 1 de marzo en años no bisiestos', () => {
    expect(edadCumplida('1976-02-29', '2026-02-28')).toBe(49);
    expect(edadCumplida('1976-02-29', '2026-03-01')).toBe(50);
  });

  it('acepta fecha con hora y descarta fechas inválidas o vacías', () => {
    expect(edadCumplida('1970-05-10T00:00:00Z', '2026-11-30')).toBe(56);
    expect(aplicaCuponMayores(null, '2026-11-30')).toBe(false);
    expect(aplicaCuponMayores('10/05/1970', '2026-11-30')).toBe(false);
    expect(aplicaCuponMayores('2030-01-01', '2026-11-30')).toBe(false);
  });

  it('hoyBA usa la fecha de Buenos Aires (las 01:00 UTC todavía son el día anterior)', () => {
    expect(hoyBA(new Date('2026-12-01T01:00:00Z'))).toBe('2026-11-30');
  });
});
