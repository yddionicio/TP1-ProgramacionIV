import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { AutenticacionService } from './auth.service';
import { Permiso, TODOS_LOS_PERMISOS, primeraSeccion, puede, tienePanel } from '../utils/permisos';
import { esObjetoInexistente } from './recompensas.service';

/**
 * Permisos del panel del usuario con sesión (RPC mis_permisos): el administrador recibe todos, quien tiene
 * un rol personalizado los de su rol, el resto un arreglo vacío. Se cargan al iniciar sesión o cambiar el
 * perfil y se limpian al cerrar sesión. La base aplica las mismas reglas con RLS.
 */
@Injectable({ providedIn: 'root' })
export class PermisosService {
  private supabase = inject(SupabaseService);
  private auth = inject(AutenticacionService);

  permisos = signal<string[]>([]);
  private cargadosPara: string | null = null;
  private carga: Promise<string[]> | null = null;

  tienePanel = computed(() => tienePanel(this.permisos()));
  primeraSeccion = computed(() => primeraSeccion(this.permisos()));

  constructor() {
    if (typeof window === 'undefined') return;
    effect(() => {
      const u = this.auth.usuarioActual();
      untracked(() => {
        if (!u) {
          this.permisos.set([]);
          this.cargadosPara = null;
          this.carga = null;
        } else if (u.id !== this.cargadosPara) {
          this.cargar();
        }
      });
    });
  }

  puede(p: Permiso): boolean {
    return puede(this.permisos(), p);
  }

  /** Lee mis_permisos(); si falla, sin permisos (el panel no se abre). */
  cargar(): Promise<string[]> {
    const id = this.auth.usuarioActual()?.id ?? null;
    this.carga = (async () => {
      if (!id) { this.permisos.set([]); return []; }
      const { data, error } = await this.supabase.client.rpc('mis_permisos');
      if (error) {
        // Si la RPC falla (o todavía no existe en la base), el administrador conserva el panel completo,
        // como antes de los roles personalizados; el resto queda sin panel.
        console.error(esObjetoInexistente(error) ? 'Pendiente de base: falta mis_permisos().' : 'No se pudieron leer los permisos:', error);
        const lista = this.auth.usuarioActual()?.rol === 'administrador' ? [...TODOS_LOS_PERMISOS] : [];
        this.cargadosPara = id;
        this.permisos.set(lista);
        return lista;
      }
      const lista = Array.isArray(data) ? (data as string[]) : [];
      this.cargadosPara = id;
      this.permisos.set(lista);
      return lista;
    })();
    return this.carga;
  }

  /** Para los guards: espera el perfil y los permisos (los vuelve a leer, así un cambio de rol se ve al navegar). */
  async esperar(): Promise<string[]> {
    const perfil = await this.auth.esperarPerfil();
    if (!perfil) return [];
    return this.cargar();
  }
}
