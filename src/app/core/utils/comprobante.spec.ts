import { ProductoComprobante, comprobanteDesdeCompra, conContenidoCombos, datosDeCompra, nombreButaca } from './comprobante';

/** Compra como la devuelve Supabase con sus relaciones (funciones, entradas, compra_productos). */
const compra = {
  id: 'c1',
  estado: 'confirmada',
  creado_en: '2026-11-29T23:00:00Z',
  total: '9800.00',
  descuento: '700',
  cupon_aplicado: 'BIENVENIDA',
  credito_usado: null,
  puntos_canjeados: 0,
  codigo_manual: '7D520A78',
  qr_token: 'tok',
  funciones: {
    pelicula_id: 'p1',
    fecha_hora: '2026-11-30T00:15:00Z',
    peliculas: { id: 'p1', nombre: 'Película demo', imagen_url: null, duracion_min: 2, restriccion_edad: 0 },
    salas: { nombre: 'Sala 4' },
  },
  entradas: [
    { usada: false, butacas: { fila: 'A', numero: 1, tipo: 'normal' } },
    { usada: true, butacas: { fila: 'R', numero: 5, tipo: 'vip' } },
  ],
  compra_productos: [
    { cantidad: 1, combo_id: 'k1', combos: { nombre: 'Combo Pareja' }, productos: null },
    { cantidad: 2, combo_id: null, productos: { nombre: 'Gaseosa chica' }, combos: null },
  ],
};

describe('nombreButaca', () => {
  it('agrega el tipo solo para VIP y accesible', () => {
    expect(nombreButaca({ fila: 'A', numero: 1, tipo: 'normal' })).toBe('Fila A-1');
    expect(nombreButaca({ fila: 'R', numero: 5, tipo: 'vip' })).toBe('Fila R-5 (VIP)');
    expect(nombreButaca({ fila: 'J', numero: 3, tipo: 'accesible' })).toBe('Fila J-3 (accesible)');
  });
});

describe('datosDeCompra', () => {
  it('convierte montos a número y completa valores por defecto', () => {
    const d = datosDeCompra({ id: 'x', total: '1500.50', descuento: null });
    expect(d.total).toBe(1500.5);
    expect(d.descuento).toBe(0);
    expect(d.estado).toBe('confirmada');
    expect(d.cuponAplicado).toBeNull();
    expect(d.codigoManual).toBeNull();
  });
});

describe('comprobanteDesdeCompra', () => {
  const c = comprobanteDesdeCompra(compra);

  it('toma película, sala y horario de la función', () => {
    expect(c.pelicula).toBe('Película demo');
    expect(c.peliculaId).toBe('p1');
    expect(c.sala).toBe('Sala 4');
    expect(c.fechaHora).toBe('2026-11-30T00:15:00Z');
    expect(c.total).toBe(9800);
    expect(c.esInvitado).toBe(false);
  });

  it('lista butacas y marca la compra como usada si alguna entrada se validó', () => {
    expect(c.butacas.map(nombreButaca)).toEqual(['Fila A-1', 'Fila R-5 (VIP)']);
    expect(c.usada).toBe(true);
  });

  it('productos y combos con su nombre y el id del combo', () => {
    expect(c.productos).toEqual([
      { nombre: 'Combo Pareja', cantidad: 1, comboId: 'k1' },
      { nombre: 'Gaseosa chica', cantidad: 2, comboId: null },
    ]);
  });

  it('tolera una compra sin relaciones', () => {
    const vacia = comprobanteDesdeCompra({ id: 'v' });
    expect(vacia.pelicula).toBe('');
    expect(vacia.butacas).toEqual([]);
    expect(vacia.productos).toEqual([]);
    expect(vacia.usada).toBe(false);
  });
});

describe('conContenidoCombos', () => {
  const mapa = {
    porId: new Map([['k1', '1× Pochoclo grande + 2× Gaseosa chica']]),
    porNombre: new Map([['combo familiar', '2× Pochoclo grande + 4× Gaseosa chica']]),
  };

  it('completa el contenido por id del combo o, si no hay id, por nombre', () => {
    const r = conContenidoCombos<ProductoComprobante>(
      [
        { nombre: 'Combo Pareja', cantidad: 1, comboId: 'k1' },
        { nombre: 'Combo Familiar ', cantidad: 1, comboId: null },
        { nombre: 'Gaseosa chica', cantidad: 2, comboId: null },
      ],
      mapa
    );
    expect(r?.[0].contenido).toBe('1× Pochoclo grande + 2× Gaseosa chica');
    expect(r?.[1].contenido).toBe('2× Pochoclo grande + 4× Gaseosa chica');
    expect(r?.[2].contenido).toBeUndefined();
  });

  it('sin mapa (tabla inexistente) o sin productos devuelve lo mismo', () => {
    const lista = [{ nombre: 'Combo Pareja', comboId: 'k1' }];
    expect(conContenidoCombos(lista, null)).toBe(lista);
    expect(conContenidoCombos(null, mapa)).toBeNull();
  });
});
