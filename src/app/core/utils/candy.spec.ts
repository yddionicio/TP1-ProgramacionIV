import { SIN_CATEGORIAS, esProductoValido, validarProducto } from './candy';

describe('validarProducto (candy del panel)', () => {
  const cats = ['c1', 'c2'];
  const ok = { nombre: 'Pochoclos', precio: 3500, categoriaId: 'c1', imagenUrl: '' };

  it('válido con nombre, precio y una categoría existente', () => {
    expect(validarProducto(ok, cats)).toEqual({});
    expect(esProductoValido(validarProducto(ok, cats))).toBe(true);
  });

  it('la categoría es obligatoria (la base no acepta null)', () => {
    expect(validarProducto({ ...ok, categoriaId: null }, cats).categoria).toBe('Elegí una categoría.');
  });

  it('una categoría que ya no existe (producto viejo al editar) obliga a elegir otra', () => {
    expect(validarProducto({ ...ok, categoriaId: 'borrada' }, cats).categoria).toBe('Elegí una categoría.');
  });

  it('sin categorías avisa que hay que crear una', () => {
    expect(validarProducto(ok, []).categoria).toBe(SIN_CATEGORIAS);
  });

  it('nombre vacío, precio inválido e imagen sin http', () => {
    const e = validarProducto({ nombre: '  ', precio: -1, categoriaId: 'c2', imagenUrl: 'foto.png' }, cats);
    expect(Object.keys(e).sort()).toEqual(['imagen', 'nombre', 'precio']);
    expect(validarProducto({ ...ok, precio: '' }, cats).precio).toBeTruthy();
    expect(validarProducto({ ...ok, precio: 0 }, cats)).toEqual({});
  });
});
