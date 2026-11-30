import { Component, OnInit, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import {
  AdminService,
  ProductoCandy,
  ComboCandy,
  CategoriaProducto,
  ItemCombo,
} from '../../../core/services/admin.service';
import { PrecioArsPipe } from '../../../core/pipes/precio-ars.pipe';
import { ToastService } from '../../../core/services/toast.service';
import { mensajeErrorAdmin } from '../../../core/utils/mensaje-error';
import { ErroresProducto, esProductoValido, validarProducto } from '../../../core/utils/candy';
import { DialogoConfirmacionComponent } from '../../../core/componentes/dialogo-confirmacion/dialogo-confirmacion.component';

type Tab = 'productos' | 'combos' | 'categorias';

interface ItemEditable {
  producto_id: string;
  cantidad: number;
}

interface ItemAEliminar {
  tipo: 'producto' | 'combo' | 'categoria';
  id: string | number;
  nombre: string;
}

@Component({
  selector: 'app-candy-admin',
  standalone: true,
  imports: [DialogoConfirmacionComponent, CommonModule, FormsModule, PrecioArsPipe],
  templateUrl: './candy-admin.component.html',
  styleUrl: './candy-admin.component.scss',
})
export class CandyAdminComponent implements OnInit {
  private adminService = inject(AdminService);
  private toast = inject(ToastService);

  cargando = signal(true);
  error = signal<string | null>(null);
  guardando = signal(false);

  tabActivo = signal<Tab>('productos');

  productos = signal<ProductoCandy[]>([]);
  combos = signal<ComboCandy[]>([]);
  categorias = signal<CategoriaProducto[]>([]);

  /** Tabla combo_productos (SQL de la 5E). Mientras no exista, el contenido queda pendiente de base. */
  contenidoDisponible = signal(false);
  contenidoDetalle = signal<string | null>(null);
  contenidoCombos = signal<Map<string, ItemCombo[]>>(new Map());

  /** Columna categorias_producto.orden (SQL de la 5E). */
  ordenDisponible = signal(false);
  ordenDetalle = signal<string | null>(null);

  // Filtros
  busqueda = signal('');
  filtroCategoriaId = signal<number | null>(null);

  productosFiltrados = computed(() => {
    let list = this.productos();
    const q = this.busqueda().toLowerCase().trim();
    const catId = this.filtroCategoriaId();
    if (catId !== null) list = list.filter((p) => p.categoria_id === catId);
    if (q) list = list.filter((p) => p.nombre.toLowerCase().includes(q));
    return list;
  });

  combosFiltrados = computed(() => {
    const q = this.busqueda().toLowerCase().trim();
    if (!q) return this.combos();
    return this.combos().filter(
      (c) => c.nombre.toLowerCase().includes(q) || c.descripcion?.toLowerCase().includes(q)
    );
  });

  /** Cantidad de productos por categoría (para avisar antes de borrar). */
  productosPorCategoria = computed(() => {
    const m = new Map<number, number>();
    for (const p of this.productos()) if (p.categoria_id != null) m.set(p.categoria_id, (m.get(p.categoria_id) ?? 0) + 1);
    return m;
  });

  // Modal Producto
  modalProductoAbierto = signal(false);
  productoEnEdicion = signal<ProductoCandy | null>(null);
  intentoProducto = signal(false);
  formProdNombre = '';
  formProdPrecio: number | null = 3500;
  formProdCategoriaId: number | null = null;
  formProdImagenUrl = '';

  // Modal Combo
  modalComboAbierto = signal(false);
  comboEnEdicion = signal<ComboCandy | null>(null);
  formComboNombre = '';
  formComboPrecio: number | null = 7500;
  formComboDescripcion = '';
  formComboItems = signal<ItemEditable[]>([]);
  nuevoItemProductoId: string | null = null;
  nuevoItemCantidad = 1;

  // Modal Categoría
  modalCategoriaAbierto = signal(false);
  categoriaEnEdicion = signal<CategoriaProducto | null>(null);
  formCatNombre = '';

  // Eliminación
  itemAEliminar = signal<ItemAEliminar | null>(null);
  eliminando = signal(false);

  async ngOnInit(): Promise<void> {
    await this.cargarTodo();
  }

  async cargarTodo(): Promise<void> {
    this.cargando.set(true);
    this.error.set(null);
    try {
      const [prods, cmbs, cats, contenido] = await Promise.all([
        this.adminService.listarProductosCandy(),
        this.adminService.listarCombosCandy(),
        this.adminService.listarCategoriasConOrden(),
        this.adminService.listarContenidoCombos(),
      ]);
      this.productos.set(prods);
      this.combos.set(cmbs);
      this.categorias.set(cats.datos);
      this.ordenDisponible.set(cats.existe);
      this.ordenDetalle.set(cats.detalle ?? null);
      this.contenidoDisponible.set(contenido.existe);
      this.contenidoDetalle.set(contenido.detalle ?? null);
      this.contenidoCombos.set(contenido.datos);
    } catch (err: any) {
      console.error('Error al cargar candy bar:', err);
      this.error.set(err?.message ? `No pudimos cargar el candy bar: ${err.message}` : 'No pudimos cargar el candy bar.');
    } finally {
      this.cargando.set(false);
    }
  }

  private async recargarProductos(): Promise<void> {
    this.productos.set(await this.adminService.listarProductosCandy());
  }

  private async recargarContenido(): Promise<void> {
    const c = await this.adminService.listarContenidoCombos();
    this.contenidoDisponible.set(c.existe);
    this.contenidoCombos.set(c.datos);
  }

  private async recargarCategorias(): Promise<void> {
    const c = await this.adminService.listarCategoriasConOrden();
    this.categorias.set(c.datos);
    this.ordenDisponible.set(c.existe);
  }

  // ---------- Productos ----------
  abrirModalProducto(p?: ProductoCandy): void {
    this.productoEnEdicion.set(p ?? null);
    this.formProdNombre = p?.nombre ?? '';
    this.formProdPrecio = p?.precio ?? 3500;
    // Al crear, la primera categoría preseleccionada. Al editar, la del producto (si ya no existe, queda vacía y obliga a elegir)
    this.formProdCategoriaId = p ? (p.categoria_id ?? null) : (this.categorias()[0]?.id ?? null);
    this.intentoProducto.set(false);
    this.formProdImagenUrl = p?.imagen_url ?? '';
    this.modalProductoAbierto.set(true);
  }

  cerrarModalProducto(): void {
    if (this.guardando()) return;
    this.modalProductoAbierto.set(false);
  }

  /** Errores del formulario de producto (la base exige categoría: categoria_id NOT NULL). */
  erroresProducto(): ErroresProducto {
    return validarProducto(
      { nombre: this.formProdNombre, precio: this.formProdPrecio, categoriaId: this.formProdCategoriaId, imagenUrl: this.formProdImagenUrl },
      this.categorias().map((c) => c.id).filter((id): id is number => id !== null && id !== undefined)
    );
  }

  /** Sin categorías no se puede cargar un producto: lleva a crear una. */
  irACrearCategoria(): void {
    this.modalProductoAbierto.set(false);
    this.tabActivo.set('categorias');
    this.abrirModalCategoria();
  }

  async guardarProducto(): Promise<void> {
    this.intentoProducto.set(true);
    if (!esProductoValido(this.erroresProducto()) || this.guardando()) return;
    const url = this.formProdImagenUrl.trim();
    this.guardando.set(true);
    const editando = !!this.productoEnEdicion();
    try {
      await this.adminService.guardarProductoCandy({
        id: this.productoEnEdicion()?.id,
        nombre: this.formProdNombre,
        precio: Number(this.formProdPrecio),
        categoria_id: this.formProdCategoriaId,
        imagen_url: url || null,
      });
      this.modalProductoAbierto.set(false);
      await this.recargarProductos();
      this.toast.exito(editando ? 'Producto actualizado.' : 'Producto creado.');
    } catch (err: any) {
      console.error('Error al guardar producto:', err);
      this.toast.error(mensajeErrorAdmin(err, 'guardar el producto'));
    } finally {
      this.guardando.set(false);
    }
  }

  // ---------- Combos ----------
  contenidoDe(comboId: string | undefined): ItemCombo[] {
    return comboId ? (this.contenidoCombos().get(comboId) ?? []) : [];
  }

  nombreProducto(id: string): string {
    return this.productos().find((p) => p.id === id)?.nombre ?? 'Producto eliminado';
  }

  /** Suma de los precios sueltos del contenido (para mostrar el ahorro del combo). */
  precioSuelto(items: { producto_id: string; cantidad: number }[]): number {
    return items.reduce((t, i) => t + (this.productos().find((p) => p.id === i.producto_id)?.precio ?? 0) * i.cantidad, 0);
  }

  productosDisponiblesParaCombo = computed(() => {
    const usados = new Set(this.formComboItems().map((i) => i.producto_id));
    return this.productos().filter((p) => p.id && !usados.has(p.id));
  });

  abrirModalCombo(c?: ComboCandy): void {
    this.comboEnEdicion.set(c ?? null);
    this.formComboNombre = c?.nombre ?? '';
    this.formComboPrecio = c?.precio ?? 7500;
    this.formComboDescripcion = c?.descripcion ?? '';
    this.formComboItems.set(this.contenidoDe(c?.id).map((i) => ({ producto_id: i.producto_id, cantidad: i.cantidad })));
    this.nuevoItemProductoId = null;
    this.nuevoItemCantidad = 1;
    this.modalComboAbierto.set(true);
  }

  cerrarModalCombo(): void {
    if (this.guardando()) return;
    this.modalComboAbierto.set(false);
  }

  agregarItemCombo(): void {
    const id = this.nuevoItemProductoId;
    const cant = Math.floor(Number(this.nuevoItemCantidad));
    if (!id) return;
    if (!Number.isFinite(cant) || cant < 1 || cant > 20) {
      this.toast.aviso('La cantidad tiene que ser un número entre 1 y 20.');
      return;
    }
    this.formComboItems.update((l) => [...l, { producto_id: id, cantidad: cant }]);
    this.nuevoItemProductoId = null;
    this.nuevoItemCantidad = 1;
  }

  cambiarCantidadItem(idx: number, valor: number): void {
    const cant = Math.max(1, Math.min(20, Math.floor(Number(valor) || 1)));
    this.formComboItems.update((l) => l.map((it, i) => (i === idx ? { ...it, cantidad: cant } : it)));
  }

  quitarItemCombo(idx: number): void {
    this.formComboItems.update((l) => l.filter((_, i) => i !== idx));
  }

  get comboValido(): boolean {
    const precio = Number(this.formComboPrecio);
    return !!this.formComboNombre.trim() && this.formComboPrecio !== null && Number.isFinite(precio) && precio >= 0;
  }

  async guardarCombo(): Promise<void> {
    if (!this.comboValido) {
      this.toast.aviso('Completá el nombre y un precio válido (0 o más).');
      return;
    }
    if (this.contenidoDisponible() && this.formComboItems().length === 0) {
      this.toast.aviso('Agregá al menos un producto al contenido del combo.');
      return;
    }
    this.guardando.set(true);
    const editando = !!this.comboEnEdicion();
    try {
      const guardado = await this.adminService.guardarComboCandy({
        id: this.comboEnEdicion()?.id,
        nombre: this.formComboNombre,
        precio: Number(this.formComboPrecio),
        descripcion: this.formComboDescripcion,
      });
      if (this.contenidoDisponible() && guardado.id) {
        try {
          await this.adminService.guardarContenidoCombo(guardado.id, this.formComboItems());
        } catch (err: any) {
          console.error('Error al guardar el contenido del combo:', err);
          this.toast.error(mensajeErrorAdmin(err, 'guardar el contenido del combo') + ' Los datos del combo sí se guardaron.');
        }
      }
      this.modalComboAbierto.set(false);
      const [cmbs] = await Promise.all([this.adminService.listarCombosCandy(), this.recargarContenido()]);
      this.combos.set(cmbs);
      this.toast.exito(editando ? 'Combo actualizado.' : 'Combo creado.');
    } catch (err: any) {
      console.error('Error al guardar combo:', err);
      this.toast.error(mensajeErrorAdmin(err, 'guardar el combo'));
    } finally {
      this.guardando.set(false);
    }
  }

  // ---------- Categorías ----------
  abrirModalCategoria(c?: CategoriaProducto): void {
    this.categoriaEnEdicion.set(c ?? null);
    this.formCatNombre = c?.nombre ?? '';
    this.modalCategoriaAbierto.set(true);
  }

  cerrarModalCategoria(): void {
    if (this.guardando()) return;
    this.modalCategoriaAbierto.set(false);
  }

  async guardarCategoria(): Promise<void> {
    const nombre = this.formCatNombre.trim();
    if (!nombre) {
      this.toast.aviso('Escribí el nombre de la categoría.');
      return;
    }
    const actual = this.categoriaEnEdicion();
    const repetida = this.categorias().some((c) => c.id !== actual?.id && c.nombre.trim().toLowerCase() === nombre.toLowerCase());
    if (repetida) {
      this.toast.aviso(`Ya existe una categoría llamada "${nombre}".`);
      return;
    }
    this.guardando.set(true);
    try {
      const orden = !actual && this.ordenDisponible() ? this.categorias().length + 1 : undefined;
      await this.adminService.guardarCategoria({ id: actual?.id, nombre, orden });
      this.modalCategoriaAbierto.set(false);
      await Promise.all([this.recargarCategorias(), actual ? this.recargarProductos() : Promise.resolve()]);
      this.toast.exito(actual ? 'Categoría actualizada.' : 'Categoría creada.');
    } catch (err: any) {
      console.error('Error al guardar categoría:', err);
      this.toast.error(mensajeErrorAdmin(err, 'guardar la categoría'));
    } finally {
      this.guardando.set(false);
    }
  }

  /** Mueve una categoría un lugar arriba (-1) o abajo (+1) y renumera el orden de todas. */
  async moverCategoria(idx: number, delta: -1 | 1): Promise<void> {
    if (!this.ordenDisponible()) return;
    const lista = [...this.categorias()];
    const destino = idx + delta;
    if (destino < 0 || destino >= lista.length) return;
    [lista[idx], lista[destino]] = [lista[destino], lista[idx]];
    this.guardando.set(true);
    try {
      const cambios = lista
        .map((c, i) => ({ c, orden: i + 1 }))
        .filter(({ c, orden }) => c.orden !== orden);
      for (const { c, orden } of cambios) await this.adminService.guardarCategoria({ id: c.id, nombre: c.nombre, orden });
      await this.recargarCategorias();
    } catch (err: any) {
      console.error('Error al ordenar categorías:', err);
      this.toast.error(mensajeErrorAdmin(err, 'cambiar el orden'));
      await this.recargarCategorias();
    } finally {
      this.guardando.set(false);
    }
  }

  // ---------- Eliminación ----------
  async pedirEliminar(item: ItemAEliminar): Promise<void> {
    if (item.tipo === 'categoria') {
      try {
        const n = await this.adminService.contarProductosDeCategoria(item.id as number);
        if (n > 0) {
          this.toast.aviso(
            `No se puede borrar "${item.nombre}": tiene ${n} ${n === 1 ? 'producto' : 'productos'}. Pasalos a otra categoría o borralos primero.`
          );
          return;
        }
      } catch (err: any) {
        this.toast.error(mensajeErrorAdmin(err, 'revisar la categoría'));
        return;
      }
    }
    if (item.tipo === 'producto') {
      const combos = this.combos().filter((c) => this.contenidoDe(c.id).some((i) => i.producto_id === item.id));
      if (combos.length) {
        this.toast.aviso(this.mensajeProductoEnCombos(combos.map((c) => c.nombre)));
        return;
      }
    }
    this.itemAEliminar.set(item);
  }

  async ejecutarEliminar(): Promise<void> {
    const item = this.itemAEliminar();
    if (!item) return;
    this.eliminando.set(true);
    try {
      if (item.tipo === 'producto') {
        await this.adminService.eliminarProductoCandy(item.id as string);
        this.productos.update((l) => l.filter((p) => p.id !== item.id));
      } else if (item.tipo === 'combo') {
        await this.adminService.eliminarComboCandy(item.id as string);
        this.combos.update((l) => l.filter((c) => c.id !== item.id));
      } else {
        await this.adminService.eliminarCategoria(item.id as number);
        if (this.filtroCategoriaId() === item.id) this.filtroCategoriaId.set(null);
        await this.recargarCategorias();
      }
      this.toast.exito(`"${item.nombre}" se eliminó.`);
      this.itemAEliminar.set(null);
    } catch (err: any) {
      console.error('Error al eliminar ítem:', err);
      this.toast.error(await this.mensajeErrorEliminar(item, err));
      if (item.tipo === 'producto') await this.recargarContenido().catch(() => {});
      this.itemAEliminar.set(null);
    } finally {
      this.eliminando.set(false);
    }
  }

  private mensajeProductoEnCombos(combos: string[]): string {
    return `Este producto forma parte de ${combos.length === 1 ? 'un combo' : 'uno o más combos'} (${combos.join(', ')}): sacalo de los combos primero.`;
  }

  /** Traduce el rechazo de la base (clave foránea) a un mensaje que explique qué hacer. */
  private async mensajeErrorEliminar(item: ItemAEliminar, err: any): Promise<string> {
    if (err?.code !== '23503') return mensajeErrorAdmin(err, `eliminar "${item.nombre}"`);
    if (item.tipo === 'producto') {
      const combos = await this.adminService.combosDeProducto(item.id as string).catch(() => [] as string[]);
      if (combos.length) return this.mensajeProductoEnCombos(combos);
      return `No se puede borrar "${item.nombre}": tiene ventas registradas y se necesita para el historial de compras.`;
    }
    if (item.tipo === 'combo') return `No se puede borrar "${item.nombre}": tiene ventas registradas y se necesita para el historial de compras.`;
    return `No se puede borrar "${item.nombre}": todavía tiene productos.`;
  }

  etiquetaTipo(t: ItemAEliminar['tipo']): string {
    return t === 'producto' ? 'el producto' : t === 'combo' ? 'el combo' : 'la categoría';
  }
}
