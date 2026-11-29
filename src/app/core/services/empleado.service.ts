import { Injectable, inject, signal } from '@angular/core';
import { SupabaseService } from './supabase.service';

export type ModoValidacion = 'ingreso' | 'candy';

export type EstadoValidacion =
  | 'valido'
  | 'ya_usado'
  | 'invalido'
  | 'cancelada'
  | 'fuera_de_horario'
  | 'sin_productos';

export interface ResultadoValidacionQR {
  estado: EstadoValidacion;
  modo?: ModoValidacion;
  mensaje?: string;
  pelicula?: string;
  sala?: string;
  fecha_hora?: string;
  butacas?: string[];
  productos?: { nombre: string; cantidad: number }[];
  usado_en?: string;
  codigo?: string;
  timestamp: string;
}

@Injectable({ providedIn: 'root' })
export class EmpleadoService {
  private supabase = inject(SupabaseService);

  // Historial de escaneos de la sesión actual
  historial = signal<ResultadoValidacionQR[]>([]);

  async validarQR(codigo: string, modo: ModoValidacion): Promise<ResultadoValidacionQR> {
    const codigoLimpio = codigo.trim();

    try {
      const { data, error } = await this.supabase.client.rpc('validar_qr', {
        p_codigo: codigoLimpio,
        p_modo: modo,
      });

      if (error) {
        console.error('Error RPC validar_qr:', error);
        const resError: ResultadoValidacionQR = {
          estado: 'invalido',
          mensaje: error.message || 'Código no reconocido por el sistema.',
          codigo: codigoLimpio,
          timestamp: new Date().toISOString(),
        };
        this.agregarAlHistorial(resError);
        return resError;
      }

      const res: ResultadoValidacionQR = {
        estado: (data?.estado as EstadoValidacion) || 'invalido',
        modo,
        mensaje: data?.mensaje,
        pelicula: data?.pelicula,
        sala: data?.sala,
        fecha_hora: data?.fecha_hora,
        butacas: data?.butacas,
        productos: data?.productos,
        usado_en: data?.usado_en,
        codigo: codigoLimpio,
        timestamp: new Date().toISOString(),
      };

      this.agregarAlHistorial(res);
      return res;
    } catch (err: any) {
      console.error('Excepción al validar QR:', err);
      const resExcepcion: ResultadoValidacionQR = {
        estado: 'invalido',
        mensaje: 'Error de conexión al validar.',
        codigo: codigoLimpio,
        timestamp: new Date().toISOString(),
      };
      this.agregarAlHistorial(resExcepcion);
      return resExcepcion;
    }
  }

  private agregarAlHistorial(item: ResultadoValidacionQR): void {
    this.historial.update((lista) => [item, ...lista.slice(0, 19)]); // Guardar últimos 20
  }

  limpiarHistorial(): void {
    this.historial.set([]);
  }
}
