import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AutenticacionService } from '../../../core/services/auth.service';
import { CompraService } from '../../../core/services/compra.service';
import { FuncionesService } from '../../../core/services/funciones.service';
import { ListaEsperaService } from '../../../core/services/lista-espera.service';
import { FechaLocalPipe } from '../../../core/pipes/fecha-local.pipe';
import { PrecioArsPipe } from '../../../core/pipes/precio-ars.pipe';
import { canceladaPorCine, creditoDeCancelacion } from '../../../core/utils/cancelacion';
import { SIN_FUNCIONES_REUBICACION, funcionesParaReubicar } from '../../../core/utils/reubicacion';

interface Opcion {
  id: string;
  fecha_hora: string;
  sala: string;
  libres: number;
}

/**
 * Oferta de reubicación (Mis entradas → Reubicarme) para una compra que canceló el cine:
 * otras funciones futuras de la misma película con lugar para la misma cantidad de butacas,
 * de la más cercana a la cancelada a la más lejana. El crédito ya está en la cuenta
 * (cancelar_funcion); la compra nueva lo usa en el checkout. Solo cuentas: los invitados
 * tienen reintegro manual en boletería (la ruta pide sesión).
 */
@Component({
  selector: 'app-reubicacion',
  standalone: true,
  imports: [RouterLink, FechaLocalPipe, PrecioArsPipe],
  templateUrl: './reubicacion.component.html',
  styleUrl: './reubicacion.component.scss',
})
export class ReubicacionComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private auth = inject(AutenticacionService);
  private compras = inject(CompraService);
  private funciones = inject(FuncionesService);
  private cupos = inject(ListaEsperaService);

  readonly sinFunciones = SIN_FUNCIONES_REUBICACION;
  private compraId = this.route.snapshot.paramMap.get('compraId')!;

  estado = signal<'cargando' | 'ok' | 'no_corresponde' | 'error'>('cargando');
  pelicula = signal('');
  fechaCancelada = signal<string | null>(null);
  cantidad = signal(0);
  creditoCompra = signal(0);
  opciones = signal<Opcion[]>([]);
  creditoCuenta = computed(() => Number(this.auth.usuarioActual()?.credito_cuenta || 0));

  async ngOnInit() {
    try {
      const user = await this.auth.esperarPerfil();
      if (!user) {
        this.estado.set('no_corresponde');
        return;
      }
      // El crédito de la cancelación llegó después de cargar el perfil: se relee para mostrar y usar el saldo real
      await this.auth.refrescarPerfil();
      const c: any = await this.compras.obtenerCompraPorId(this.compraId, user.id);
      if (!c || !canceladaPorCine({ estado: c.estado, canceladaPor: c.cancelada_por })) {
        this.estado.set('no_corresponde');
        return;
      }
      const peli = c.funciones?.peliculas;
      this.pelicula.set(peli?.nombre ?? '');
      this.fechaCancelada.set(c.funciones?.fecha_hora ?? null);
      this.cantidad.set((c.entradas ?? []).length || 1);
      this.creditoCompra.set(creditoDeCancelacion({ total: c.total, credito_usado: c.credito_usado }));

      const lista = peli?.id ? ((await this.funciones.listarPorPelicula(peli.id)) as any[]) : [];
      const cupo = await this.cupos.cupo(lista.map((f) => f.id));
      const elegibles = funcionesParaReubicar(
        lista,
        cupo,
        { id: c.funcion_id, fecha_hora: c.funciones?.fecha_hora },
        this.cantidad()
      );
      this.opciones.set(
        elegibles.map((f) => ({ id: f.id, fecha_hora: f.fecha_hora, sala: f.salas?.nombre ?? '', libres: f.libres }))
      );
      this.estado.set('ok');
    } catch (e) {
      console.error('No se pudo armar la reubicación:', e);
      this.estado.set('error');
    }
  }

  elegir(o: Opcion) {
    this.router.navigate(['/compra', o.id, 'butacas'], { queryParams: { reubicar: this.compraId } });
  }
}
