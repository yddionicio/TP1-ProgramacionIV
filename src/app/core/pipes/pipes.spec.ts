import { PrecioArsPipe } from './precio-ars.pipe';
import { FechaLocalPipe } from './fecha-local.pipe';
import { DuracionPipe } from './duracion.pipe';
import { FuerzaPasswordPipe } from './fuerza-password.pipe';

// Intl usa espacio duro (U+00A0) entre el signo y el número: se normaliza para comparar.
const plano = (s: string) => s.replace(/\s/g, ' ');

describe('PrecioArsPipe', () => {
  const pipe = new PrecioArsPipe();

  it('formatea pesos sin decimales cuando el monto es entero', () => {
    expect(plano(pipe.transform(3500))).toBe('$ 3.500');
    expect(plano(pipe.transform(0))).toBe('$ 0');
  });

  it('muestra dos decimales cuando hay centavos (coma decimal)', () => {
    expect(plano(pipe.transform(4900.5))).toBe('$ 4.900,50');
    expect(plano(pipe.transform(1234567.89))).toBe('$ 1.234.567,89');
  });

  it('devuelve vacío para null o undefined', () => {
    expect(pipe.transform(null)).toBe('');
    expect(pipe.transform(undefined)).toBe('');
  });
});

describe('FechaLocalPipe (hora de Buenos Aires)', () => {
  const pipe = new FechaLocalPipe();
  // 00:15 UTC del 30/11 = 21:15 del 29/11 en Buenos Aires (UTC-3)
  const instante = '2026-11-30T00:15:00Z';

  it('formato corta usa el día de Buenos Aires, no el de UTC', () => {
    expect(pipe.transform(instante, 'corta')).toBe('29/11/2026');
  });

  it('formato hora en 24 h', () => {
    expect(pipe.transform(instante, 'hora')).toBe('21:15');
  });

  it('formato completa por defecto', () => {
    expect(plano(pipe.transform(instante))).toBe('29/11/2026, 21:15');
  });

  it('formato larga con día de la semana y mes en castellano', () => {
    expect(pipe.transform(instante, 'larga')).toBe('domingo, 29 de noviembre de 2026');
  });

  it('una fecha sola (AAAA-MM-DD) conserva el día (no cae en el día anterior)', () => {
    expect(pipe.transform('2008-03-01', 'corta')).toBe('01/03/2008');
  });

  it('devuelve vacío para null, vacío o fechas inválidas', () => {
    expect(pipe.transform(null)).toBe('');
    expect(pipe.transform('')).toBe('');
    expect(pipe.transform('no-es-fecha')).toBe('');
  });
});

describe('DuracionPipe', () => {
  const pipe = new DuracionPipe();

  it('convierte minutos a horas y minutos', () => {
    expect(pipe.transform(148)).toBe('2 h 28 min');
    expect(pipe.transform(120)).toBe('2 h');
    expect(pipe.transform(2)).toBe('2 min');
  });

  it('devuelve vacío para 0, negativos o null', () => {
    expect(pipe.transform(0)).toBe('');
    expect(pipe.transform(-5)).toBe('');
    expect(pipe.transform(null)).toBe('');
  });
});

describe('FuerzaPasswordPipe', () => {
  const pipe = new FuerzaPasswordPipe();

  it('0 si está vacía o tiene menos de 8 caracteres', () => {
    expect(pipe.transform('')).toBe(0);
    expect(pipe.transform('Ab1!')).toBe(0);
  });

  it('sube con cada tipo de carácter', () => {
    expect(pipe.transform('abcdefgh')).toBe(1);
    expect(pipe.transform('abcdefg1')).toBe(2);
    expect(pipe.transform('Abcdefg1')).toBe(3);
  });

  it('4 solo con los cuatro tipos y 10 caracteres o más', () => {
    expect(pipe.transform('Abcdef1!')).toBe(3);
    expect(pipe.transform('Abcdefgh1!')).toBe(4);
  });
});
