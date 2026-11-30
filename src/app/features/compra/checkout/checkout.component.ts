import { Component, OnInit, OnDestroy, signal, computed, inject } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AutenticacionService } from '../../../core/services/auth.service';
import { CuponesService, CuponData } from '../../../core/services/cupones.service';
import { CandyService } from '../../../core/services/candy.service';
import { FuncionesService } from '../../../core/services/funciones.service';
import { ButacasService } from '../../../core/services/butacas.service';
import { CompraService, ItemCompraRpc } from '../../../core/services/compra.service';
import { RecompensasService, Recompensa } from '../../../core/services/recompensas.service';
import { EstadoCompraService } from '../../../core/services/estado-compra.service';
import { ToastService } from '../../../core/services/toast.service';
import { Butaca } from '../../../core/models/butaca.model';
import { Funcion } from '../../../core/models/funcion.model';
import { PrecioArsPipe } from '../../../core/pipes/precio-ars.pipe';
import { ContenidoCombos } from '../../../core/utils/comprobante';
import { calcularTotales } from '../../../core/utils/precios';
import { PwaService } from '../../../core/services/pwa.service';
import { ListaEsperaService } from '../../../core/services/lista-espera.service';
import { MiEspera, esReservaVencida, estadoOferta, horaBA } from '../../../core/utils/lista-espera';
import { FuncionCanceladaComponent } from '../../../core/componentes/funcion-cancelada/funcion-cancelada.component';

export interface ItemCarrito {
  tipo: 'producto' | 'combo';
  id: string;
  nombre: string;
  precio: number;
  cantidad: number;
}

@Component({
  selector: 'app-checkout',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, PrecioArsPipe, FuncionCanceladaComponent],
  templateUrl: './checkout.component.html',
  styleUrl: './checkout.component.scss',
})
export class CheckoutComponent implements OnInit, OnDestroy {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  protected auth = inject(AutenticacionService);
  private funcionesService = inject(FuncionesService);
  private butacasService = inject(ButacasService);
  private cuponesService = inject(CuponesService);
  private candyService = inject(CandyService);
  private compraService = inject(CompraService);
  private recompensasService = inject(RecompensasService);
  protected estadoCompra = inject(EstadoCompraService);
  private toastService = inject(ToastService);
  protected pwa = inject(PwaService);
  private espera = inject(ListaEsperaService);
  /** El usuario llegó con una oferta de la lista de espera para esta función. */
  private teniaOferta = false;
  /** Oferta de la lista de espera para esta función (butacas reservadas para el usuario). */
  oferta = signal<MiEspera | null>(null);
  private ahoraMs = signal(Date.now());
  private intervaloOferta: ReturnType<typeof setInterval> | null = null;
  readonly horaBA = horaBA;
  /** { vencida, restante: 'mm:ss' } de la oferta, o null si no hay. */
  estadoOferta = computed(() => estadoOferta(this.oferta()?.vence_en, this.ahoraMs()));

  funcionId = this.route.snapshot.paramMap.get('funcionId')!;

  cargando = signal(true);
  procesando = signal(false);
  errorMensaje = signal<string | null>(null);
  errorEsDeButacas = signal(false);

  funcion = signal<Funcion | null>(null);
  butacasSeleccionadas = computed(() => this.estadoCompra.butacasSeleccionadas());
  butacaIds = computed(() => this.estadoCompra.butacaIds());
  recargoVipPct = signal(40);

  // Candy Bar
  productos = signal<any[]>([]);
  /** Productos agrupados por categoría, en el orden que define el panel (ya vienen ordenados). */
  productosPorCategoria = computed(() => {
    const grupos: { categoria: string; productos: any[] }[] = [];
    for (const p of this.productos()) {
      const nombre = p.categorias_producto?.nombre ?? 'Otros';
      const g = grupos.find((x) => x.categoria === nombre);
      if (g) g.productos.push(p);
      else grupos.push({ categoria: nombre, productos: [p] });
    }
    return grupos;
  });
  combos = signal<any[]>([]);
  /** Contenido de cada combo (combo_productos); null mientras la tabla no exista. */
  contenidoCombos = signal<ContenidoCombos | null>(null);
  // Compartido con EstadoCompraService: sobrevive a volver al mapa si una butaca se ocupó.
  carrito = this.estadoCompra.carrito;

  // Cupones
  cupon = signal<CuponData | null>(null);
  codigoCuponInput = '';
  mensajeCuponError = signal<string | null>(null);

  // Crédito de Cuenta
  usarCredito = signal(false);
  /** Viene de la reubicación de una función cancelada (?reubicar=<compraId>): el crédito se activa solo. */
  reubicar = this.route.snapshot.queryParamMap.get('reubicar');

  // Recompensas de Fidelización
  recompensasDisponibles = signal<Recompensa[]>([]);
  recompensaSeleccionada = signal<Recompensa | null>(null);

  // Cálculos reactivos de precio
  precioVigenteUnitario = computed(() => {
    const f = this.funcion();
    if (!f) return 3500;
    return this.funcionesService.precioVigente(f as any);
  });

  esPreventa = computed(() => {
    const f = this.funcion();
    if (!f) return false;
    return !!(f.precio_preventa && f.fin_preventa && new Date(f.fin_preventa) > new Date());
  });

  butacasVip = computed(() => {
    return this.butacasSeleccionadas().filter((b) => b.tipo === 'vip');
  });

  butacasNormales = computed(() => {
    return this.butacasSeleccionadas().filter((b) => b.tipo !== 'vip');
  });

  /** Totales informativos (la base recalcula el total real en confirmar_compra). Ver core/utils/precios.ts. */
  totales = computed(() => {
    const c = this.cupon();
    return calcularTotales({
      unitario: this.precioVigenteUnitario(),
      recargoVipPct: this.recargoVipPct(),
      cantidadNormales: this.butacasNormales().length,
      cantidadVip: this.butacasVip().length,
      items: this.carrito(),
      descuentoRecompensa: this.descuentoRecompensa(),
      porcentajeCupon: c ? c.porcentaje : null,
      creditoDisponible: this.usarCredito() ? Number(this.auth.usuarioActual()?.credito_cuenta || 0) : 0,
    });
  });

  subtotalEntradas = computed(() => this.totales().subtotalEntradas);

  subtotalCandy = computed(() => this.totales().subtotalCandy);

  subtotalBruto = computed(() => this.totales().subtotalBruto);

  // Descuento Recompensa
  descuentoRecompensa = computed(() => {
    const r = this.recompensaSeleccionada();
    if (!r) return 0;

    if (r.tipo === 'entrada') {
      return this.precioVigenteUnitario();
    } else if (r.tipo === 'producto') {
      const item = this.carrito().find((c) => c.tipo === 'producto' && c.id === r.producto_id);
      return item ? item.precio : 0;
    }
    return 0;
  });

  avisoProductoRecompensaFaltante = computed(() => {
    const r = this.recompensaSeleccionada();
    if (!r || r.tipo !== 'producto') return null;

    const item = this.carrito().find((c) => c.tipo === 'producto' && c.id === r.producto_id);
    if (!item) {
      return `Para canjear "${r.nombre}" debés agregar este producto al carrito.`;
    }
    return null;
  });

  descuentoCupon = computed(() => this.totales().descuentoCupon);

  saldoAntesDeCredito = computed(() => this.totales().saldoAntesDeCredito);

  creditoAplicado = computed(() => this.totales().creditoAplicado);

  totalPagar = computed(() => this.totales().totalPagar);

  totalDescuentos = computed(() => this.totales().totalDescuentos);

  // Validación de Restricción de Edad
  peliculaRestringida = computed(() => {
    const edad = this.funcion()?.peliculas?.restriccion_edad;
    return edad != null && edad > 0;
  });

  esAnonimo = computed(() => {
    return !this.auth.usuarioActual();
  });

  async ngOnInit(): Promise<void> {
    if (!this.funcionId) {
      this.router.navigate(['/peliculas']);
      return;
    }

    await this.cargarDatos();

    // Función cancelada por el cine: se muestra el aviso y no se redirige al mapa
    if (this.funcion()?.cancelada) return;

    if (this.auth.usuarioActual()) {
      // Saldo de crédito actualizado (una cancelación del cine pudo acreditar después de iniciar sesión)
      try { await this.auth.refrescarPerfil(); } catch (e) { console.warn('No se pudo releer el perfil:', e); }
    }
    if (this.reubicar && Number(this.auth.usuarioActual()?.credito_cuenta || 0) > 0) this.usarCredito.set(true);

    if (this.estadoCompra.cantidadButacas() === 0) {
      this.router.navigate(['/compra', this.funcionId, 'butacas'], { queryParamsHandling: 'preserve' });
      return;
    }
  }

  ngOnDestroy(): void {
    if (this.intervaloOferta) clearInterval(this.intervaloOferta);
  }

  async cargarDatos(): Promise<void> {
    this.cargando.set(true);
    try {
      const [funcData, recargoPct, prods, cmbs, recomps] = await Promise.all([
        this.funcionesService.obtenerPorId(this.funcionId),
        this.compraService.obtenerRecargoVipPct(),
        this.candyService.listarProductos(),
        this.candyService.listarCombos(),
        this.recompensasService.listarRecompensasActivas(),
      ]);
      this.candyService.contenidoCombos().then((m) => this.contenidoCombos.set(m));

      this.funcion.set(funcData);
      if (funcData?.cancelada) return;
      if (this.auth.usuarioActual()) {
        this.espera.misListas().then((l) => {
          const of = l.find((e) => e.funcion_id === this.funcionId && e.estado === 'notificada') ?? null;
          this.teniaOferta = !!of;
          this.oferta.set(of);
          if (of && !this.intervaloOferta) this.intervaloOferta = setInterval(() => this.ahoraMs.set(Date.now()), 1000);
        }).catch(() => {});
      }
      this.recargoVipPct.set(recargoPct);
      this.productos.set(prods || []);
      this.combos.set(cmbs || []);
      this.recompensasDisponibles.set(recomps || []);

      // Recompensa elegida desde "Puntos y crédito" del perfil: se preselecciona acá
      const elegidaId = this.estadoCompra.recompensaElegidaId();
      if (elegidaId) {
        const elegida = (recomps || []).find((r) => r.id === elegidaId);
        const puntos = this.auth.usuarioActual()?.puntos_fidelizacion || 0;
        if (elegida && puntos >= elegida.puntos_costo) {
          this.recompensaSeleccionada.set(elegida);
        } else {
          this.estadoCompra.limpiarRecompensaElegida();
        }
      }

      if (funcData?.sala_id) {
        const [todasButacas, ocupadasIds] = await Promise.all([
          this.butacasService.listarPorSala(funcData.sala_id),
          this.butacasService.listarButacasOcupadas(this.funcionId),
        ]);
        if (this.estadoCompra.cantidadButacas() === 0) {
          const { descartadas } = await this.estadoCompra.rehidratar(this.funcionId, todasButacas, ocupadasIds);
          if (descartadas.length > 0) {
            const nombres = descartadas.map(b => `${b.fila}${b.numero}`).join(', ');
            this.toastService.aviso(`Las butacas ${nombres} ya fueron compradas y se quitaron de tu selección.`);
          }
        } else {
          // Revalidar que las que ya tenía elegidas sigan libres
          const ocupadasSet = new Set(ocupadasIds);
          const descarte: any[] = [];
          for (const b of this.estadoCompra.butacasSeleccionadas()) {
            if (ocupadasSet.has(b.id)) {
              descarte.push(b);
              this.estadoCompra.quitarButaca(b.id);
            }
          }
          if (descarte.length > 0) {
            const nombres = descarte.map(b => `${b.fila}${b.numero}`).join(', ');
            this.toastService.error(`Las butacas ${nombres} fueron compradas por otra persona.`);
          }
        }
      }

      const usuario = this.auth.usuarioActual();
      if (usuario) {
        const cuponAuto = await this.cuponesService.obtenerCuponAutomatico(
          usuario.id,
          usuario.fecha_nacimiento
        );
        if (cuponAuto) {
          this.cupon.set(cuponAuto);
        }
      }
    } catch (err) {
      console.error('Error al inicializar checkout:', err);
    } finally {
      this.cargando.set(false);
    }
  }

  agregarProducto(p: any): void {
    this.carrito.update((c) => {
      const existente = c.find((i) => i.tipo === 'producto' && i.id === p.id);
      if (existente) {
        return c.map((i) =>
          i.tipo === 'producto' && i.id === p.id ? { ...i, cantidad: i.cantidad + 1 } : i
        );
      }
      return [
        ...c,
        { tipo: 'producto', id: p.id, nombre: p.nombre, precio: Number(p.precio), cantidad: 1 },
      ];
    });
  }

  contenidoCombo(cmb: any): string | null {
    return this.contenidoCombos()?.porId.get(cmb.id) ?? null;
  }

  agregarCombo(cmb: any): void {
    this.carrito.update((c) => {
      const existente = c.find((i) => i.tipo === 'combo' && i.id === cmb.id);
      if (existente) {
        return c.map((i) =>
          i.tipo === 'combo' && i.id === cmb.id ? { ...i, cantidad: i.cantidad + 1 } : i
        );
      }
      return [
        ...c,
        { tipo: 'combo', id: cmb.id, nombre: cmb.nombre, precio: Number(cmb.precio), cantidad: 1 },
      ];
    });
  }

  modificarCantidad(index: number, delta: number): void {
    this.carrito.update((c) => {
      const item = c[index];
      const nuevaCantidad = item.cantidad + delta;
      if (nuevaCantidad <= 0) {
        return c.filter((_, i) => i !== index);
      }
      return c.map((it, i) => (i === index ? { ...it, cantidad: nuevaCantidad } : it));
    });
  }

  quitarItem(index: number): void {
    this.carrito.update((c) => c.filter((_, i) => i !== index));
  }

  async aplicarCuponManual(): Promise<void> {
    this.mensajeCuponError.set(null);
    const codigo = this.codigoCuponInput.trim();
    if (!codigo) return;

    const cuponEncontrado = await this.cuponesService.buscarCuponPorCodigo(codigo);
    if (!cuponEncontrado) {
      this.mensajeCuponError.set('El cupón ingresado no existe o no se encuentra activo.');
      return;
    }

    this.cupon.set(cuponEncontrado);
    this.codigoCuponInput = '';
  }

  removerCupon(): void {
    this.cupon.set(null);
    this.mensajeCuponError.set(null);
  }

  seleccionarRecompensa(r: Recompensa | null): void {
    this.recompensaSeleccionada.set(r);
  }

  async confirmarCompra(): Promise<void> {
    this.errorMensaje.set(null);
    this.errorEsDeButacas.set(false);

    if (this.esAnonimo() && this.peliculaRestringida()) {
      this.errorMensaje.set(
        'Esta película cuenta con restricción de edad. Debés iniciar sesión para confirmar tu compra.'
      );
      return;
    }

    if (this.funcion()?.cancelada) return;

    if (!this.pwa.estaConectado()) {
      this.errorMensaje.set('Sin conexión no se puede confirmar la compra. Conectate y volvé a intentarlo.');
      return;
    }

    this.procesando.set(true);

    try {
      // 1. Revalidar contra la base que las butacas elegidas sigan libres antes del pago
      if (await this.volverAlMapaSiHayButacasTomadas(false)) return;

      if (this.estadoCompra.cantidadButacas() === 0) {
        this.toastService.error('No tenés butacas seleccionadas.');
        this.router.navigate(['/compra', this.funcionId, 'butacas'], { queryParamsHandling: 'preserve' });
        return;
      }

      const itemsRpc: ItemCompraRpc[] = this.carrito().map((it) => ({
        tipo: it.tipo,
        id: it.id,
        cantidad: it.cantidad,
      }));

      const compraId = await this.compraService.confirmarCompra({
        funcionId: this.funcionId,
        butacaIds: this.estadoCompra.butacaIds(),
        sesionId: this.estadoCompra.sesionId,
        items: itemsRpc,
        cuponCodigo: this.cupon()?.codigo || null,
        usarCredito: this.usarCredito(),
        recompensaId: this.recompensaSeleccionada()?.id || null,
      });

      if (this.esAnonimo()) {
        // El comprobante del invitado (obtener_comprobante_invitado) no trae los productos del candy
        // y compra_productos no se puede leer sin sesión: se guardan acá para la confirmación y el PDF.
        this.estadoCompra.guardarProductosInvitado({
          compraId,
          items: this.carrito().map((it) => ({ nombre: it.nombre, cantidad: it.cantidad })),
        });
      }

      this.estadoCompra.limpiarTodo();
      if (this.recompensaSeleccionada()) this.estadoCompra.limpiarRecompensaElegida();
      this.router.navigate(['/compra/confirmacion', compraId]);
    } catch (e: any) {
      console.error('Error al confirmar compra con RPC:', e);
      const msg = e.message || 'Error inesperado al procesar la compra.';
      const msgMin = msg.toLowerCase();

      // Reserva de la lista de espera vencida: mensaje claro y vuelta al mapa
      if (this.teniaOferta && esReservaVencida(msg)) {
        this.toastService.error('Se venció tu tiempo: las butacas reservadas pasaron a la siguiente persona de la lista de espera.');
        await this.volverAlMapaSiHayButacasTomadas(false);
        return;
      }

      // confirmar_compra rechazó porque alguna butaca ya se vendió (otra compra confirmó antes):
      // recargar ocupadas, quitar solo las tomadas, conservar el resto y el candy, avisar y volver al mapa.
      if (
        msgMin.includes('ya fue vendida') ||
        msgMin.includes('vendida') ||
        msgMin.includes('reservada') ||
        msgMin.includes('no disponible') ||
        msgMin.includes('ocupada')
      ) {
        await this.volverAlMapaSiHayButacasTomadas(true);
        return;
      }

      // Cualquier otro error de la RPC se muestra tal cual, en español, sin alert()
      this.errorMensaje.set(msg);
    } finally {
      this.procesando.set(false);
    }
  }

  /**
   * Recarga las butacas ocupadas de la función y quita de la selección solo las que ya se vendieron.
   * Si hay alguna (o si la base ya rechazó la compra: `rechazadaPorLaBase`), avisa con un toast y
   * vuelve al mapa conservando el resto de la selección y el carrito del candy.
   * Devuelve true si redirigió al mapa.
   */
  private async volverAlMapaSiHayButacasTomadas(rechazadaPorLaBase: boolean): Promise<boolean> {
    let afectadas: Butaca[] = [];
    try {
      const ocupadas = new Set(await this.butacasService.listarButacasOcupadas(this.funcionId));
      afectadas = this.estadoCompra.butacasSeleccionadas().filter((b) => ocupadas.has(b.id));
      afectadas.forEach((b) => this.estadoCompra.quitarButaca(b.id));
    } catch (e) {
      if (!rechazadaPorLaBase) throw e;
      console.warn('No se pudieron recargar las butacas ocupadas:', e);
    }
    if (afectadas.length === 0 && !rechazadaPorLaBase) return false;

    const nombres = afectadas.map((b) => `${b.fila}${b.numero}`).join(', ');
    const quedan = this.estadoCompra.cantidadButacas();
    const resto = quedan > 0 ? ` Conservamos ${quedan === 1 ? 'tu otra butaca' : `tus otras ${quedan} butacas`}.` : '';
    this.toastService.error(
      afectadas.length === 1
        ? `La butaca ${nombres} ya fue comprada por otra persona. Elegí otra en el mapa.${resto}`
        : afectadas.length > 1
        ? `Las butacas ${nombres} ya fueron compradas por otra persona. Elegí otras en el mapa.${resto}`
        : 'Una de tus butacas ya fue comprada por otra persona. Revisá el mapa y elegí otra.'
    );
    this.router.navigate(['/compra', this.funcionId, 'butacas'], { queryParamsHandling: 'preserve' });
    return true;
  }

  volverAlMapa(): void {
    this.router.navigate(['/compra', this.funcionId, 'butacas'], { queryParamsHandling: 'preserve' });
  }
}
