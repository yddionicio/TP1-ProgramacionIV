import { Injectable, signal } from '@angular/core';

export interface ToastMensaje {
  id: string;
  mensaje: string;
  tipo: 'info' | 'exito' | 'error' | 'aviso';
  duracionMs: number;
}

@Injectable({ providedIn: 'root' })
export class ToastService {
  toasts = signal<ToastMensaje[]>([]);

  mostrar(mensaje: string, tipo: 'info' | 'exito' | 'error' | 'aviso' = 'info', duracionMs = 4500) {
    const id = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).substring(2);
    const nuevo: ToastMensaje = { id, mensaje, tipo, duracionMs };
    this.toasts.update(lista => [...lista, nuevo]);

    if (duracionMs > 0) {
      setTimeout(() => {
        this.remover(id);
      }, duracionMs);
    }
  }

  error(mensaje: string) {
    this.mostrar(mensaje, 'error', 5000);
  }

  exito(mensaje: string) {
    this.mostrar(mensaje, 'exito', 4000);
  }

  aviso(mensaje: string) {
    this.mostrar(mensaje, 'aviso', 4500);
  }

  info(mensaje: string) {
    this.mostrar(mensaje, 'info', 4000);
  }

  remover(id: string) {
    this.toasts.update(lista => lista.filter(t => t.id !== id));
  }
}
