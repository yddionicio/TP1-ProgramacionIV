export interface Review {
  id: string;
  pelicula_id: string;
  usuario_id: string;
  puntuacion: number;
  comentario: string;
  creado_en: string;
}

/** Fila de la vista `resenas_publicas`: la reseña más el autor visible ("Maria" + "G"). */
export interface ResenaPublica extends Review {
  autor_nombre: string | null;
  autor_inicial: string | null;
}
