/** Lista privada de publicaciones. La tienda se obtiene del servidor y cada cambio de visibilidad incluye la revisión leída. */
import { CurrencyPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { BehaviorSubject, catchError, combineLatest, of, switchMap, tap } from 'rxjs';
import { SellerCatalog, SellerProduct } from '@trade-e/contracts';
import { CatalogService } from '../../core/catalog.service';

/** Panel de productos con búsqueda, paginación, inventario y retirada reversible de la venta. */
@Component({
  selector: 'app-seller-products-page',
  imports: [RouterLink, ReactiveFormsModule, CurrencyPipe],
  templateUrl: './products.page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SellerProductsPage {
  private readonly api = inject(CatalogService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly refresh = new BehaviorSubject(0);
  protected readonly search = inject(FormBuilder).nonNullable.group({ q: '' });
  protected readonly result = signal<SellerCatalog | null>(null);
  protected readonly loading = signal(true);
  protected readonly busyId = signal<string | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly notice = signal('');

  /** Vuelve a comprobar el catálogo propio al cambiar la búsqueda o terminar una escritura. */
  constructor() {
    combineLatest([this.route.queryParamMap, this.refresh])
      .pipe(
        tap(([params]) => {
          this.loading.set(true);
          this.error.set(null);
          this.search.controls.q.setValue(params.get('q') ?? '', { emitEvent: false });
          if (params.get('saved') === '1' && !this.notice())
            this.notice.set('Publicación guardada.');
        }),
        switchMap(([params]) =>
          this.api
            .sellerProducts({ q: params.get('q') ?? '', page: params.get('page') ?? '1' })
            .pipe(
              catchError((error: HttpErrorResponse) => {
                this.failure(error);
                return of(null);
              }),
            ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((result) => {
        this.result.set(result);
        this.loading.set(false);
      });
  }
  /** Refleja la búsqueda en la dirección y reinicia su página. */
  protected applySearch(): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { q: this.search.controls.q.value.trim() || undefined },
    });
  }
  /** @param page Página propia solicitada. */
  protected paginate(page: number): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { page },
      queryParamsHandling: 'merge',
    });
  }
  /** Recupera datos tras un error sin perder los criterios de búsqueda. */
  protected reload(): void {
    this.refresh.next(this.refresh.value + 1);
  }
  /**
   * Publica o retira de la venta manteniendo intactas las compras históricas.
   * @param product Ficha propia y revisión que acompañarán a la solicitud.
   */
  protected toggle(product: SellerProduct): void {
    if (this.busyId()) return;
    this.busyId.set(product.id);
    this.error.set(null);
    this.notice.set('');
    this.api
      .update(product.id, {
        name: product.name,
        description: product.description,
        categoryId: product.category.id,
        imagePath: product.imagePath,
        priceCents: product.priceCents,
        stock: product.stock,
        published: !product.published,
        expectedVersion: product.version,
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.busyId.set(null);
          this.notice.set(
            product.published
              ? 'Publicación retirada de la venta.'
              : 'Publicación disponible para la venta.',
          );
          this.reload();
        },
        error: (error: HttpErrorResponse) => {
          this.busyId.set(null);
          this.failure(error);
        },
      });
  }
  /** @param error Rechazo HTTP; recupera la sesión cuando vence y evita mostrar detalles internos. */
  private failure(error: HttpErrorResponse): void {
    if (error.status === 401) {
      void this.router.navigate(['/acceso'], { queryParams: { returnUrl: this.router.url } });
      return;
    }
    if (error.status === 403) {
      void this.router.navigate(['/sin-permiso']);
      return;
    }
    this.error.set(
      error.status === 409
        ? 'La publicación cambió. Recarga los datos antes de volver a editar.'
        : 'No pudimos completar la operación. Intenta de nuevo.',
    );
  }
}
