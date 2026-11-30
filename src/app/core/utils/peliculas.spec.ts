import { DIAS_PREVENTA_POR_DEFECTO, camposPreventa, tienePreventa } from './peliculas';

describe('Preventa de películas (panel)', () => {
  it('sin preventa: dias_preventa no va null (la base lo exige) y precio_preventa sí', () => {
    expect(camposPreventa(false, 7, 8000)).toEqual({ dias_preventa: 7, precio_preventa: null });
    expect(camposPreventa(false, null, null)).toEqual({ dias_preventa: DIAS_PREVENTA_POR_DEFECTO, precio_preventa: null });
  });

  it('con preventa: los días y el precio del formulario', () => {
    expect(camposPreventa(true, '3', '7500')).toEqual({ dias_preventa: 3, precio_preventa: 7500 });
  });

  it('días inválidos vuelven al valor por defecto', () => {
    expect(camposPreventa(true, 0, 8000).dias_preventa).toBe(7);
    expect(camposPreventa(true, 'x', 8000).dias_preventa).toBe(7);
  });

  it('hay preventa solo si hay precio de preventa (dias_preventa = 7 solo no alcanza)', () => {
    expect(tienePreventa({ precio_preventa: null })).toBe(false);
    expect(tienePreventa({ precio_preventa: 8000 })).toBe(true);
    expect(tienePreventa(null)).toBe(false);
  });
});
