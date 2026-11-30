/** Validación del formulario de productos del candy (panel). La base exige categoría (categoria_id NOT NULL). */
export interface DatosProducto {
  nombre: string;
  precio: number | string | null;
  categoriaId: string | number | null;
  imagenUrl: string;
}

export interface ErroresProducto {
  nombre?: string;
  precio?: string;
  categoria?: string;
  imagen?: string;
}

export const SIN_CATEGORIAS = 'Todavía no hay categorías: creá una antes de cargar productos.';

/**
 * Errores por campo (objeto vacío si es válido). La categoría tiene que ser una de las existentes:
 * un producto viejo sin categoría, o con una categoría borrada, obliga a elegir una al editarlo.
 */
export function validarProducto(d: DatosProducto, categoriasIds: (string | number)[]): ErroresProducto {
  const e: ErroresProducto = {};
  if (!d.nombre?.trim()) e.nombre = 'Escribí el nombre del producto.';
  const precio = Number(d.precio);
  if (d.precio === null || d.precio === '' || !Number.isFinite(precio) || precio < 0) e.precio = 'Ingresá un precio válido (0 o más).';
  if (categoriasIds.length === 0) e.categoria = SIN_CATEGORIAS;
  else if (d.categoriaId === null || d.categoriaId === undefined || !categoriasIds.includes(d.categoriaId)) e.categoria = 'Elegí una categoría.';
  const url = d.imagenUrl?.trim() ?? '';
  if (url && !/^https?:\/\//i.test(url)) e.imagen = 'La imagen tiene que ser una dirección que empiece con http:// o https://.';
  return e;
}

export const esProductoValido = (e: ErroresProducto) => Object.keys(e).length === 0;
