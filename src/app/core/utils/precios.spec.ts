import { calcularTotales, DatosTotales, precioConRecargoVip, precioVigenteFuncion } from './precios';

const base: DatosTotales = {
  unitario: 3500,
  recargoVipPct: 40,
  cantidadNormales: 0,
  cantidadVip: 0,
  items: [],
  descuentoRecompensa: 0,
  porcentajeCupon: null,
  creditoDisponible: 0,
};

describe('precioConRecargoVip', () => {
  it('aplica el porcentaje de recargo sobre la entrada', () => {
    expect(precioConRecargoVip(3500, 40)).toBe(4900);
    expect(precioConRecargoVip(3500, 0)).toBe(3500);
  });

  it('redondea a centavos', () => {
    expect(precioConRecargoVip(3333, 15)).toBe(3832.95);
    expect(precioConRecargoVip(1000, 33.333)).toBe(1333.33);
  });
});

describe('precioVigenteFuncion', () => {
  const ahora = new Date('2026-11-29T12:00:00Z');

  it('usa el precio de preventa mientras no venció', () => {
    expect(precioVigenteFuncion({ precio_base: 3500, precio_preventa: 2800, fin_preventa: '2026-11-30T00:00:00Z' }, ahora)).toBe(2800);
  });

  it('usa el precio base si la preventa venció o no existe', () => {
    expect(precioVigenteFuncion({ precio_base: 3500, precio_preventa: 2800, fin_preventa: '2026-11-28T00:00:00Z' }, ahora)).toBe(3500);
    expect(precioVigenteFuncion({ precio_base: 3500, precio_preventa: null, fin_preventa: null }, ahora)).toBe(3500);
    expect(precioVigenteFuncion({ precio_base: 3500, precio_preventa: 2800, fin_preventa: null }, ahora)).toBe(3500);
  });
});

describe('calcularTotales', () => {
  it('entradas normales y VIP (con recargo)', () => {
    const t = calcularTotales({ ...base, cantidadNormales: 2, cantidadVip: 1 });
    expect(t.subtotalEntradas).toBe(2 * 3500 + 4900);
    expect(t.totalPagar).toBe(11900);
    expect(t.totalDescuentos).toBe(0);
  });

  it('suma el candy', () => {
    const t = calcularTotales({ ...base, cantidadNormales: 1, items: [{ precio: 2500, cantidad: 2 }, { precio: 6500, cantidad: 1 }] });
    expect(t.subtotalCandy).toBe(11500);
    expect(t.subtotalBruto).toBe(15000);
  });

  it('el cupón se aplica después de la recompensa y se redondea a pesos', () => {
    // 2 entradas (7000) - recompensa de una entrada (3500) = 3500; 15 % = 525
    const t = calcularTotales({ ...base, cantidadNormales: 2, descuentoRecompensa: 3500, porcentajeCupon: 15 });
    expect(t.descuentoCupon).toBe(525);
    expect(t.saldoAntesDeCredito).toBe(2975);
    expect(t.totalPagar).toBe(2975);
    expect(t.totalDescuentos).toBe(3500 + 525);
  });

  it('redondeo del cupón', () => {
    // 3333 * 0.15 = 499.95 -> 500
    const t = calcularTotales({ ...base, unitario: 3333, cantidadNormales: 1, porcentajeCupon: 15 });
    expect(t.descuentoCupon).toBe(500);
  });

  it('el crédito cubre hasta el saldo y nunca deja el total negativo', () => {
    const parcial = calcularTotales({ ...base, cantidadNormales: 1, creditoDisponible: 1000 });
    expect(parcial.creditoAplicado).toBe(1000);
    expect(parcial.totalPagar).toBe(2500);

    const sobra = calcularTotales({ ...base, cantidadNormales: 1, creditoDisponible: 10000 });
    expect(sobra.creditoAplicado).toBe(3500);
    expect(sobra.totalPagar).toBe(0);
  });

  it('una recompensa mayor que el subtotal no da saldo negativo', () => {
    const t = calcularTotales({ ...base, cantidadNormales: 1, descuentoRecompensa: 5000, porcentajeCupon: 10 });
    expect(t.descuentoCupon).toBe(0);
    expect(t.saldoAntesDeCredito).toBe(0);
    expect(t.totalPagar).toBe(0);
  });

  it('crédito negativo se ignora', () => {
    expect(calcularTotales({ ...base, cantidadNormales: 1, creditoDisponible: -50 }).totalPagar).toBe(3500);
  });
});
