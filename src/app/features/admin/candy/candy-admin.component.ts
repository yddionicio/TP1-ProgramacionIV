import { Component, OnInit, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import {
  AdminService,
  ProductoCandy,
  ComboCandy,
  CategoriaProducto,
} from '../../../core/services/admin.service';
import { PrecioArsPipe } from '../../../core/pipes/precio-ars.pipe';

import { ToastService } from '../../../core/services/toast.service';
import { DialogoConfirmacionComponent } from '../../../core/componentes/dialogo-confirmacion/dialogo-confirmacion.component';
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
  guardando = signal(false);

  tabActivo = signal<'productos' | 'combos'>('productos');

  productos = signal<ProductoCandy[]>([]);
  combos = signal<ComboCandy[]>([]);
  categorias = signal<CategoriaProducto[]>([]);

  // Filtros
  busqueda = signal('');
  filtroCategoriaId = signal<number | null>(null);

  productosFiltrados = computed(() => {
    let list = this.productos();
    const q = this.busqueda().toLowerCase().trim();
    const catId = this.filtroCategoriaId();

    if (catId !== null) {
      list = list.filter((p) => p.categoria_id === catId);
    }
    if (q) {
      list = list.filter(
        (p) =>
          p.nombre.toLowerCase().includes(q) ||
          p.descripcion?.toLowerCase().includes(q)
      );
    }
    return list;
  });

  combosFiltrados = computed(() => {
    let list = this.combos();
    const q = this.busqueda().toLowerCase().trim();
    if (q) {
      list = list.filter(
        (c) =>
          c.nombre.toLowerCase().includes(q) ||
          c.descripcion?.toLowerCase().includes(q)
      );
    }
    return list;
  });

  // Modal Producto
  modalProductoAbierto = signal(false);
  productoEnEdicion = signal<ProductoCandy | null>(null);
  formProdNombre = '';
  formProdPrecio = 3500;
  formProdCategoriaId: number | null = null;
  formProdDescripcion = '';
  formProdImagenUrl = '';

  // Modal Combo
  modalComboAbierto = signal(false);
  comboEnEdicion = signal<ComboCandy | null>(null);
  formComboNombre = '';
  formComboPrecio = 6500;
  formComboDescripcion = '';
  formComboImagenUrl = '';

  // Confirmación eliminación
  itemAEliminar = signal<{ tipo: 'producto' | 'combo'; id: string; nombre: string } | null>(null);

  async ngOnInit(): Promise<void> {
    await this.cargarTodo();
  }

  async cargarTodo(): Promise<void> {
    this.cargando.set(true);
    try {
      const [prods, cmbs, cats] = await Promise.all([
        this.adminService.listarProductosCandy(),
        this.adminService.listarCombosCandy(),
        this.adminService.listarCategoriasCandy(),
      ]);
      this.productos.set(prods);
      this.combos.set(cmbs);
      this.categorias.set(cats);
    } catch (err) {
      console.error('Error al cargar candy bar:', err);
    } finally {
      this.cargando.set(false);
    }
  }

  // --- Manejo Modal Producto ---
  abrirModalProducto(p?: ProductoCandy): void {
    if (p) {
      this.productoEnEdicion.set(p);
      this.formProdNombre = p.nombre;
      this.formProdPrecio = p.precio;
      this.formProdCategoriaId = p.categoria_id ?? null;
      this.formProdDescripcion = p.descripcion || '';
      this.formProdImagenUrl = p.imagen_url || '';
    } else {
      this.productoEnEdicion.set(null);
      this.formProdNombre = '';
      this.formProdPrecio = 3500;
      this.formProdCategoriaId = this.categorias()[0]?.id ?? null;
      this.formProdDescripcion = '';
      this.formProdImagenUrl = '';
    }
    this.modalProductoAbierto.set(true);
  }

  cerrarModalProducto(): void {
    this.modalProductoAbierto.set(false);
  }

  async guardarProducto(): Promise<void> {
    if (!this.formProdNombre.trim()) return;
    this.guardando.set(true);
    try {
      await this.adminService.guardarProductoCandy({
        id: this.productoEnEdicion()?.id,
        nombre: this.formProdNombre.trim(),
        precio: Number(this.formProdPrecio) || 0,
        categoria_id: this.formProdCategoriaId,
        descripcion: this.formProdDescripcion.trim(),
        imagen_url: this.formProdImagenUrl.trim() || 'https://placehold.co/300x300/14141C/00E5FF?text=Candy',
      });
      this.cerrarModalProducto();
      const prods = await this.adminService.listarProductosCandy();
      this.productos.set(prods);
    } catch (err) {
      console.error('Error al guardar producto:', err);
      this.toast.error('Error al guardar el producto.');
    } finally {
      this.guardando.set(false);
    }
  }

  // --- Manejo Modal Combo ---
  abrirModalCombo(c?: ComboCandy): void {
    if (c) {
      this.comboEnEdicion.set(c);
      this.formComboNombre = c.nombre;
      this.formComboPrecio = c.precio;
      this.formComboDescripcion = c.descripcion || '';
      this.formComboImagenUrl = c.imagen_url || '';
    } else {
      this.comboEnEdicion.set(null);
      this.formComboNombre = '';
      this.formComboPrecio = 7500;
      this.formComboDescripcion = '';
      this.formComboImagenUrl = '';
    }
    this.modalComboAbierto.set(true);
  }

  cerrarModalCombo(): void {
    this.modalComboAbierto.set(false);
  }

  async guardarCombo(): Promise<void> {
    if (!this.formComboNombre.trim()) return;
    this.guardando.set(true);
    try {
      await this.adminService.guardarComboCandy({
        id: this.comboEnEdicion()?.id,
        nombre: this.formComboNombre.trim(),
        precio: Number(this.formComboPrecio) || 0,
        descripcion: this.formComboDescripcion.trim(),
        imagen_url: this.formComboImagenUrl.trim() || 'https://placehold.co/300x300/14141C/FFB800?text=Combo',
      });
      this.cerrarModalCombo();
      const cmbs = await this.adminService.listarCombosCandy();
      this.combos.set(cmbs);
    } catch (err) {
      console.error('Error al guardar combo:', err);
      this.toast.error('Error al guardar el combo.');
    } finally {
      this.guardando.set(false);
    }
  }

  // --- Eliminación ---
  confirmarEliminar(tipo: 'producto' | 'combo', id: string, nombre: string): void {
    this.itemAEliminar.set({ tipo, id, nombre });
  }

  async ejecutarEliminar(): Promise<void> {
    const item = this.itemAEliminar();
    if (!item) return;

    try {
      if (item.tipo === 'producto') {
        await this.adminService.eliminarProductoCandy(item.id);
        this.productos.set(this.productos().filter((p) => p.id !== item.id));
      } else {
        await this.adminService.eliminarComboCandy(item.id);
        this.combos.set(this.combos().filter((c) => c.id !== item.id));
      }
      this.itemAEliminar.set(null);
    } catch (err) {
      console.error('Error al eliminar ítem:', err);
      this.toast.error('No se pudo eliminar el ítem. Puede tener compras asociadas.');
    }
  }
}
