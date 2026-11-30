import { Injectable, inject } from '@angular/core';
import { SupabaseService } from './supabase.service';

export interface RolPersonalizado {
  id: string;
  nombre: string;
  descripcion: string | null;
  creado_en: string;
  permisos: string[];
  usuarios: number;
}

/**
 * Roles personalizados (solo administrador). Las tablas se leen; toda escritura pasa por RPC:
 * guardar_rol_personalizado, eliminar_rol_personalizado y asignar_rol_personalizado.
 */
@Injectable({ providedIn: 'root' })
export class RolesService {
  private supabase = inject(SupabaseService);

  async listar(): Promise<RolPersonalizado[]> {
    const [roles, permisos, asignaciones] = await Promise.all([
      this.supabase.client.from('roles_personalizados').select('id, nombre, descripcion, creado_en').order('nombre'),
      this.supabase.client.from('roles_permisos').select('rol_id, permiso'),
      this.supabase.client.from('usuario_rol_personalizado').select('rol_id'),
    ]);
    for (const r of [roles, permisos, asignaciones]) if (r.error) throw r.error;
    return (roles.data ?? []).map((r: any) => ({
      ...r,
      permisos: (permisos.data ?? []).filter((p: any) => p.rol_id === r.id).map((p: any) => p.permiso as string),
      usuarios: (asignaciones.data ?? []).filter((a: any) => a.rol_id === r.id).length,
    }));
  }

  async guardar(id: string | null, nombre: string, descripcion: string | null, permisos: string[]): Promise<string> {
    const { data, error } = await this.supabase.client.rpc('guardar_rol_personalizado', {
      p_id: id,
      p_nombre: nombre.trim(),
      p_descripcion: descripcion?.trim() || null,
      p_permisos: permisos,
    });
    if (error) throw error;
    return data as string;
  }

  /** Devuelve cuántos usuarios perdieron el rol. */
  async eliminar(id: string): Promise<number> {
    const { data, error } = await this.supabase.client.rpc('eliminar_rol_personalizado', { p_id: id });
    if (error) throw error;
    return Number(data) || 0;
  }

  /** Asignaciones actuales: usuario_id → rol_id. */
  async asignaciones(): Promise<Map<string, string>> {
    const { data, error } = await this.supabase.client.from('usuario_rol_personalizado').select('usuario_id, rol_id');
    if (error) throw error;
    return new Map((data ?? []).map((a: any) => [a.usuario_id as string, a.rol_id as string]));
  }

  /** rolId null = quitar el rol personalizado. La base notifica al usuario ('rol_asignado'). */
  async asignar(usuarioId: string, rolId: string | null): Promise<void> {
    const { error } = await this.supabase.client.rpc('asignar_rol_personalizado', { p_usuario_id: usuarioId, p_rol_id: rolId });
    if (error) throw error;
  }
}
