import { Injectable } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { aplicaCuponMayores, edadCumplida } from '../utils/cupones';

export interface CuponData {
  id: string;
  codigo: string;
  tipo: 'primera_compra' | 'mayores_50' | 'general';
  porcentaje: number;
  activo: boolean;
}

@Injectable({ providedIn: 'root' })
export class CuponesService {
  constructor(private supabase: SupabaseService) {}

  /** Años cumplidos hoy en Buenos Aires, por calendario (0 si la fecha no es válida). */
  calcularEdad(fechaNacimiento: string): number {
    return edadCumplida(fechaNacimiento) ?? 0;
  }

  async obtenerCuponAutomatico(
    usuarioId: string | null | undefined,
    fechaNacimiento?: string | null
  ): Promise<CuponData | null> {
    if (!usuarioId) return null;

    try {
      // 1. Primera compra: solo si el usuario autenticado no tiene compras previas.
      // Se filtra por usuario_id aunque RLS ya lo limite (el staff ve todas las compras).
      const { count, error: errorCompras } = await this.supabase.client
        .from('compras')
        .select('id', { count: 'exact', head: true })
        .eq('usuario_id', usuarioId);
      if (errorCompras) console.warn('No se pudieron contar las compras previas; no se ofrece BIENVENIDA:', errorCompras);

      if (!errorCompras && count === 0) {
        const { data: cuponPrimera } = await this.supabase.client
          .from('cupones')
          .select('*')
          .eq('tipo', 'primera_compra')
          .eq('activo', true)
          .maybeSingle();

        if (cuponPrimera) return cuponPrimera as CuponData;
      }

      // 2. Si no es primera compra, verificar mayores de 50 años
      if (aplicaCuponMayores(fechaNacimiento)) {
        const { data: cuponMayor } = await this.supabase.client
          .from('cupones')
          .select('*')
          .eq('tipo', 'mayores_50')
          .eq('activo', true)
          .maybeSingle();

        if (cuponMayor) return cuponMayor as CuponData;
      }
    } catch (e) {
      console.warn('Error al obtener cupón automático:', e);
    }

    return null;
  }

  async buscarCuponPorCodigo(codigo: string): Promise<CuponData | null> {
    if (!codigo?.trim()) return null;

    try {
      const { data, error } = await this.supabase.client
        .from('cupones')
        .select('*')
        .eq('codigo', codigo.trim().toUpperCase())
        .eq('activo', true)
        .maybeSingle();

      if (error || !data) return null;
      return data as CuponData;
    } catch {
      return null;
    }
  }
}
