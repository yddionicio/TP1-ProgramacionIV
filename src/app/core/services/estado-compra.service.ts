import { Injectable, signal, computed, inject, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { Router } from '@angular/router';
import { Butaca } from '../models/butaca.model';
import { ButacasService } from './butacas.service';
import { ToastService } from './toast.service';

export interface ItemCarrito {
  tipo: 'producto' | 'combo';
  id: string;
  nombre: string;
  precio: number;
  cantidad: number;
}

const STORAGE_KEY_FUNCION = 'cineapp_compra_funcion_id';
const STORAGE_KEY_BUTACAS = 'cineapp_compra_butacas';
const STORAGE_KEY_RECOMPENSA = 'cineapp_recompensa_elegida';
const STORAGE_KEY_COMPROBANTE_INVITADO = 'cineapp_comprobante_invitado';

/**
 * Comprobante de una compra hecha sin sesión. El invitado no puede leer `compras`, así que la
 * confirmación se arma con el id que devuelve confirmar_compra y los datos que el front ya tenía.
 * Tiene la misma forma que la compra leída de la base para reutilizar la plantilla.
 * confirmar_compra no devuelve qr_token ni codigo_manual: quedan en null.
 */
export interface ComprobanteInvitado {
  id: string;
  esLocal: true;
  total: number;
  descuento: number;
  cupon_aplicado: string | null;
  credito_usado: 0;
  puntos_canjeados: 0;
  qr_token: null;
  codigo_manual: null;
  funciones: { fecha_hora: string; peliculas: { nombre: string }; salas: { nombre: string } };
  entradas: { butaca_id: string; butacas: { fila: string; numero: number; tipo: string } }[];
  compra_productos: { id: string; cantidad: number; productos: { nombre: string } }[];
}

@Injectable({ providedIn: 'root' })
export class EstadoCompraService {
  private platformId = inject(PLATFORM_ID);
  private router = inject(Router);
  private butacasService = inject(ButacasService);
  private toastService = inject(ToastService);

  // Signals reactivas de estado compartido local
  funcionId = signal<string | null>(null);
  butacasSeleccionadas = signal<Butaca[]>([]);
  carrito = signal<ItemCarrito[]>([]);

  /**
   * Recompensa que el usuario eligió canjear desde su perfil. El canje real se aplica en el
   * checkout (p_recompensa_id de confirmar_compra). No se borra con limpiarTodo() porque
   * empezar una compra nueva llama a limpiarTodo(); se borra al usarla o al cerrar sesión.
   */
  recompensaElegidaId = signal<string | null>(this.leerRecompensaGuardada());

  // Bandera de proceso de compra en curso
  procesandoCompra = signal<boolean>(false);

  // Computed
  cantidadButacas = computed(() => this.butacasSeleccionadas().length);
  butacaIds = computed(() => this.butacasSeleccionadas().map(b => b.id));
  butacasNormales = computed(() => this.butacasSeleccionadas().filter(b => b.tipo === 'normal'));
  butacasAccesibles = computed(() => this.butacasSeleccionadas().filter(b => b.tipo === 'accesible'));
  butacasVip = computed(() => this.butacasSeleccionadas().filter(b => b.tipo === 'vip'));
  tieneVip = computed(() => this.butacasVip().length > 0);

  get sesionId(): string {
    return this.butacasService.sesionId;
  }

  constructor() {}

  elegirRecompensa(id: string) {
    this.recompensaElegidaId.set(id);
    if (!isPlatformBrowser(this.platformId)) return;
    try {
      sessionStorage.setItem(STORAGE_KEY_RECOMPENSA, id);
    } catch (e) {
      console.warn('Error al guardar la recompensa elegida:', e);
    }
  }

  limpiarRecompensaElegida() {
    this.recompensaElegidaId.set(null);
    if (!isPlatformBrowser(this.platformId)) return;
    try {
      sessionStorage.removeItem(STORAGE_KEY_RECOMPENSA);
    } catch {}
  }

  private leerRecompensaGuardada(): string | null {
    if (!isPlatformBrowser(this.platformId)) return null;
    try {
      return sessionStorage.getItem(STORAGE_KEY_RECOMPENSA);
    } catch {
      return null;
    }
  }

  guardarComprobanteInvitado(c: ComprobanteInvitado) {
    if (!isPlatformBrowser(this.platformId)) return;
    try {
      sessionStorage.setItem(STORAGE_KEY_COMPROBANTE_INVITADO, JSON.stringify(c));
    } catch (e) {
      console.warn('Error al guardar el comprobante del invitado:', e);
    }
  }

  leerComprobanteInvitado(compraId: string): ComprobanteInvitado | null {
    if (!isPlatformBrowser(this.platformId)) return null;
    try {
      const c = JSON.parse(sessionStorage.getItem(STORAGE_KEY_COMPROBANTE_INVITADO) || 'null');
      return c && c.id === compraId ? (c as ComprobanteInvitado) : null;
    } catch {
      return null;
    }
  }

  establecerFuncion(id: string) {
    if (this.funcionId() !== id) {
      this.limpiarTodo();
      this.funcionId.set(id);
      this.persistir();
    }
  }

  agregarButaca(butaca: Butaca): boolean {
    const actuales = this.butacasSeleccionadas();
    if (actuales.length >= 10) {
      this.toastService.aviso('Podés seleccionar hasta un máximo de 10 butacas por compra.');
      return false;
    }
    if (!actuales.some(b => b.id === butaca.id)) {
      this.butacasSeleccionadas.set([...actuales, butaca]);
      this.persistir();
      return true;
    }
    return false;
  }

  quitarButaca(butacaId: string) {
    this.butacasSeleccionadas.set(this.butacasSeleccionadas().filter(b => b.id !== butacaId));
    this.persistir();
  }

  actualizarCarrito(items: ItemCarrito[]) {
    this.carrito.set(items);
  }

  limpiarSeleccion() {
    this.butacasSeleccionadas.set([]);
    this.persistir();
  }

  limpiarTodo() {
    this.funcionId.set(null);
    this.butacasSeleccionadas.set([]);
    this.carrito.set([]);

    if (isPlatformBrowser(this.platformId)) {
      try {
        sessionStorage.removeItem(STORAGE_KEY_FUNCION);
        sessionStorage.removeItem(STORAGE_KEY_BUTACAS);
      } catch (e) {
        console.warn('Error al limpiar sessionStorage:', e);
      }
    }
  }

  persistir() {
    if (!isPlatformBrowser(this.platformId)) return;
    try {
      const fId = this.funcionId();
      if (fId) {
        sessionStorage.setItem(STORAGE_KEY_FUNCION, fId);
        sessionStorage.setItem(STORAGE_KEY_BUTACAS, JSON.stringify(this.butacasSeleccionadas()));
      }
    } catch (e) {
      console.warn('Error al persistir estado en sessionStorage:', e);
    }
  }

  /**
   * Rehidrata la selección local desde sessionStorage descartando las butacas que ya
   * estén ocupadas en la base de datos (según ocupadasIds).
   */
  async rehidratar(
    funcionId: string,
    catalogoButacas: Butaca[],
    ocupadasIds: string[]
  ): Promise<{ restauradas: Butaca[]; descartadas: Butaca[] }> {
    this.funcionId.set(funcionId);

    if (!isPlatformBrowser(this.platformId)) {
      return { restauradas: [], descartadas: [] };
    }

    try {
      const funcionGuardada = sessionStorage.getItem(STORAGE_KEY_FUNCION);
      const butacasGuardadasRaw = sessionStorage.getItem(STORAGE_KEY_BUTACAS);

      if (funcionGuardada !== funcionId || !butacasGuardadasRaw) {
        return { restauradas: [], descartadas: [] };
      }

      const butacasGuardadas: Butaca[] = JSON.parse(butacasGuardadasRaw);
      if (!Array.isArray(butacasGuardadas) || butacasGuardadas.length === 0) {
        return { restauradas: [], descartadas: [] };
      }

      const ocupadasSet = new Set(ocupadasIds);
      const restauradas: Butaca[] = [];
      const descartadas: Butaca[] = [];

      for (const b of butacasGuardadas) {
        if (ocupadasSet.has(b.id)) {
          descartadas.push(b);
        } else {
          const butacaCatalogo = catalogoButacas.find(c => c.id === b.id) || b;
          restauradas.push(butacaCatalogo);
        }
      }

      this.butacasSeleccionadas.set(restauradas);
      this.persistir();

      return { restauradas, descartadas };
    } catch (e) {
      console.warn('Error al rehidratar selección de butacas:', e);
      return { restauradas: [], descartadas: [] };
    }
  }
}
