/** Catálogo y página de tienda con filtros reflejados en la URL. switchMap cancela peticiones anteriores y evita resultados fuera de orden. */
import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { BehaviorSubject, catchError, combineLatest, forkJoin, of, switchMap, tap } from 'rxjs';
import { CatalogOptions, CatalogQuery, ProductPage, StoreDetails } from '@trade-e/contracts';
import { CatalogService } from '../../core/catalog.service';
import { ProductCardComponent } from '../../shared/product-card.component';
import { editablePrice, priceToCents } from '../../shared/money';

/** Una página para explorar todo el catálogo o una tienda fija, con paginación accesible. */
@Component({
  selector: 'app-catalog-page',
  imports: [ReactiveFormsModule, RouterLink, ProductCardComponent],
  templateUrl: './catalog.page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CatalogPage {
  private readonly api = inject(CatalogService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly refresh = new BehaviorSubject(0);
  protected readonly filters = inject(FormBuilder).nonNullable.group({
    q: '',
    category: '',
    store: '',
    min: '',
    max: '',
    sort: 'default',
  });
  protected readonly options = signal<CatalogOptions>({ categories: [], stores: [] });
  protected readonly result = signal<ProductPage | null>(null);
  protected readonly store = signal<StoreDetails | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly filterError = signal<string | null>(null);
  protected readonly fixedStore = signal('');

  /** Restaura criterios al retroceder o compartir una URL y cancela consultas al abandonar la página. */
  constructor() {
    combineLatest([this.route.paramMap, this.route.queryParamMap, this.refresh])
      .pipe(
        tap(([params, query]) => {
          this.fixedStore.set(params.get('storeId') ?? '');
          this.store.set(null);
          this.loading.set(true);
          this.error.set(null);
          this.filterError.set(null);
          this.filters.setValue(
            {
              q: query.get('q') ?? '',
              category: query.get('category') ?? '',
              store: query.get('store') ?? '',
              min: query.has('minPriceCents')
                ? editablePrice(Number(query.get('minPriceCents')))
                : '',
              max: query.has('maxPriceCents')
                ? editablePrice(Number(query.get('maxPriceCents')))
                : '',
              sort: query.get('sort') ?? 'default',
            },
            { emitEvent: false },
          );
        }),
        switchMap(([, params]) => {
          const query: CatalogQuery = {};
          for (const key of [
            'q',
            'category',
            'store',
            'minPriceCents',
            'maxPriceCents',
            'sort',
            'page',
            'pageSize',
          ] as const) {
            const value = params.get(key);
            if (value !== null) Object.assign(query, { [key]: value });
          }
          if (this.fixedStore()) query.store = this.fixedStore();
          return forkJoin({
            products: this.api.products(query),
            options: this.api.options(),
            store: this.fixedStore() ? this.api.store(this.fixedStore()) : of(null),
          }).pipe(
            catchError((error: HttpErrorResponse) => {
              this.error.set(
                error.status === 404
                  ? 'Esta tienda no está disponible.'
                  : error.status === 400
                    ? 'Revisa los filtros de la dirección o límpialos para continuar.'
                    : 'No pudimos cargar el catálogo. Intenta de nuevo.',
              );
              return of(null);
            }),
          );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((data) => {
        this.loading.set(false);
        if (data) {
          this.result.set(data.products);
          this.options.set(data.options);
          this.store.set(data.store);
        }
      });
  }

  /** Valida el intervalo y reinicia la paginación conservando los filtros en el historial del navegador. */
  protected applyFilters(): void {
    const value = this.filters.getRawValue();
    const min = value.min.trim() ? priceToCents(value.min) : undefined;
    const max = value.max.trim() ? priceToCents(value.max) : undefined;
    if (min === null || max === null || (min !== undefined && max !== undefined && min > max)) {
      this.filterError.set('Escribe precios válidos y un máximo igual o mayor al mínimo.');
      return;
    }
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {
        q: value.q.trim() || undefined,
        category: value.category || undefined,
        store: this.fixedStore() ? undefined : value.store || undefined,
        minPriceCents: min,
        maxPriceCents: max,
        sort: value.sort === 'default' ? undefined : value.sort,
      },
    });
  }
  /** Elimina todos los criterios, manteniendo la tienda cuando forma parte de la ruta. */
  protected clear(): void {
    void this.router.navigate([], { relativeTo: this.route, queryParams: {} });
  }
  /** @param page Página solicitada; los filtros actuales se mantienen en la URL. */
  protected paginate(page: number): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { page },
      queryParamsHandling: 'merge',
    });
  }
  /** Reintenta sin perder los criterios actuales. */
  protected retry(): void {
    this.refresh.next(this.refresh.value + 1);
  }
}
