import { Injectable, inject, signal } from '@angular/core';
import { SwUpdate, VersionReadyEvent } from '@angular/service-worker';
import { filter } from 'rxjs';

@Injectable({ providedIn: 'root' })
export class PwaService {
  private swUpdate = inject(SwUpdate);

  // Nueva versión SwUpdate
  nuevaVersionDisponible = signal<boolean>(false);

  // Conexión
  estaConectado = signal<boolean>(typeof navigator !== 'undefined' ? navigator.onLine : true);
  avisoConexion = signal<{ tipo: 'online' | 'offline'; mensaje: string } | null>(null);

  // Instalación PWA (beforeinstallprompt)
  puedeInstalar = signal<boolean>(false);
  private promptDiferido: any = null;

  constructor() {
    this.iniciarMonitoreoSwUpdate();
    this.iniciarMonitoreoConexion();
    this.iniciarMonitoreoInstalacion();
  }

  private iniciarMonitoreoSwUpdate(): void {
    if (!this.swUpdate.isEnabled) return;

    this.swUpdate.versionUpdates
      .pipe(filter((evt): evt is VersionReadyEvent => evt.type === 'VERSION_READY'))
      .subscribe(() => {
        this.nuevaVersionDisponible.set(true);
      });
  }

  actualizarVersion(): void {
    if (typeof window !== 'undefined') {
      window.location.reload();
    }
  }

  private iniciarMonitoreoConexion(): void {
    if (typeof window === 'undefined') return;

    window.addEventListener('offline', () => {
      this.estaConectado.set(false);
      this.avisoConexion.set({
        tipo: 'offline',
        mensaje: 'Se perdió la conexión a Internet. Estás en modo sin conexión.',
      });
    });

    window.addEventListener('online', () => {
      this.estaConectado.set(true);
      this.avisoConexion.set({
        tipo: 'online',
        mensaje: '¡Conexión recuperada! Los datos de CineApp se han sincronizado.',
      });

      setTimeout(() => {
        // Si sigue online, ocultar el aviso después de 4 segundos
        if (this.estaConectado()) {
          this.avisoConexion.set(null);
        }
      }, 4000);
    });
  }

  private iniciarMonitoreoInstalacion(): void {
    if (typeof window === 'undefined') return;

    window.addEventListener('beforeinstallprompt', (e: Event) => {
      // Prevenir el banner nativo inmediato para mostrar el botón de la app
      e.preventDefault();
      this.promptDiferido = e;
      this.puedeInstalar.set(true);
    });

    window.addEventListener('appinstalled', () => {
      this.puedeInstalar.set(false);
      this.promptDiferido = null;
    });
  }

  async instalarApp(): Promise<void> {
    if (!this.promptDiferido) return;

    this.promptDiferido.prompt();
    const { outcome } = await this.promptDiferido.userChoice;
    if (outcome === 'accepted') {
      this.puedeInstalar.set(false);
    }
    this.promptDiferido = null;
  }
}
