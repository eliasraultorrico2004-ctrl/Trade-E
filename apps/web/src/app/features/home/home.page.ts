/** Portada inicial conectada a la API. Mantiene estados visuales mediante señales y libera suscripciones al destruirse. */
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CatalogProduct, PlatformInfo } from '@trade-e/contracts';
import { PlatformService } from '../../core/platform.service';
import { RouterLink } from '@angular/router';
import { CatalogService } from '../../core/catalog.service';
import { ProductCardComponent } from '../../shared/product-card.component';
import { CategoryIconComponent } from '../../shared/category-icon.component';

/** Portada editorial con categorías del alcance, selección pública real y tiendas activas. Los fallos de productos y tiendas se representan independientemente. */
@Component({
  selector: 'app-home-page',
  imports: [RouterLink, ProductCardComponent, CategoryIconComponent],
  templateUrl: './home.page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HomePage {
  private readonly platform = inject(PlatformService);
  private readonly catalog = inject(CatalogService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly info = signal<PlatformInfo | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly products = signal<CatalogProduct[]>([]);
  protected readonly productsLoading = signal(true);
  protected readonly productsError = signal('');
  protected readonly categories = [
    { id: 'audio', name: 'Audio', description: 'Dale volumen a tus ideas.' },
    { id: 'perifericos', name: 'Periféricos', description: 'Cada movimiento cuenta.' },
    { id: 'soportes', name: 'Soportes', description: 'Tu mejor punto de vista.' },
    { id: 'organizacion', name: 'Organización', description: 'Más espacio para crear.' },
  ];

  /** Solicita datos al crear la página; no mantiene una sesión ni modifica recursos. */
  constructor() {
    this.loadInfo();
    this.loadProducts();
  }

  /** Lee cuatro publicaciones con el orden público del catálogo; no inventa ventas, descuentos ni recomendaciones personales. */
  protected loadProducts(): void {
    this.productsLoading.set(true);
    this.productsError.set('');
    this.catalog
      .products({ pageSize: '4', sort: 'default' })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (page) => {
          this.products.set(page.items);
          this.productsLoading.set(false);
        },
        error: () => {
          this.productsLoading.set(false);
          this.productsError.set(
            'No pudimos cargar la selección. Puedes reintentar o explorar el catálogo.',
          );
        },
      });
  }

  /** Reintenta la consulta conservando errores comprensibles y sin mostrar detalles internos del servidor. */
  protected loadInfo(): void {
    this.loading.set(true);
    this.error.set(null);
    this.platform
      .getInfo()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (info) => {
          this.info.set(info);
          this.loading.set(false);
        },
        error: () => {
          this.error.set('No pudimos cargar las tiendas. Intenta de nuevo.');
          this.loading.set(false);
        },
      });
  }
}
