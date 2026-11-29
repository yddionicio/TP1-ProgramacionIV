export interface Movie {
  id: string;
  nombre: string;
  sinopsis: string;
  duracion_min: number;
  imagen_url: string;
  restriccion_edad: number | null;
  fecha_estreno: string;
  formatos: string[];
  idiomas: string[];
  dias_preventa?: number | null;
  precio_preventa?: number | null;
  precio_base?: number | null;
  pelicula_generos?: { generos: { nombre: string } }[];
}