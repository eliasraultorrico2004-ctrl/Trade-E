/** Panel administrativo de tiendas y moderación. El modo viene de datos estáticos de ruta; las revisiones evitan sobrescribir cambios de otra pestaña. */
import { CurrencyPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { BehaviorSubject, catchError, combineLatest, map, of, switchMap, tap } from 'rxjs';
import { AdminProduct, AdminStore, OperationPage } from '@trade-e/contracts';
import { OperationsService } from '../../core/operations.service';
import { AdminNavigationComponent } from '../../shared/admin-navigation.component';

/** Supervisa visibilidad: nunca edita precios, roles o pagos y conserva pedidos anteriores a una pausa/retirada. */
@Component({
  selector: 'app-admin-catalog',
  imports: [CurrencyPipe, ReactiveFormsModule, RouterLink, AdminNavigationComponent],
  templateUrl: './catalog.page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminCatalogPage {
  private readonly api = inject(OperationsService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly refresh = new BehaviorSubject(0);
  protected readonly productView = this.route.snapshot.data['view'] === 'products';
  protected readonly stores = signal<OperationPage<AdminStore> | null>(null);
  protected readonly products = signal<OperationPage<AdminProduct> | null>(null);
  protected readonly filteredStore = signal(false);
  protected readonly loading = signal(true);
  protected readonly busyId = signal<string | null>(null);
  protected readonly error = signal('');
  protected readonly notice = signal('');
  protected readonly searchForm = inject(FormBuilder).nonNullable.group({ q: '' });
  /** Lee páginas por URL y cancela respuestas obsoletas; una lectura fallida no conserva botones con revisiones antiguas. */
  constructor() {
    combineLatest([this.route.queryParamMap, this.refresh])
      .pipe(
        tap(() => {
          this.loading.set(true);
          this.error.set('');
          this.stores.set(null);
          this.products.set(null);
        }),
        switchMap(([params]) => {
          const rawPage = params.get('page') ?? '1';
          const page = /^[1-9][0-9]{0,4}$/.test(rawPage) ? Number(rawPage) : 1;
          const q = params.get('q') ?? '';
          const store = params.get('store') ?? undefined;
          this.filteredStore.set(!!store);
          this.searchForm.controls.q.setValue(q, { emitEvent: false });
          const load = this.productView
            ? this.api.products(page, q, store).pipe(
                tap((data) => this.products.set(data)),
                map(() => undefined),
              )
            : this.api.stores(page).pipe(
                tap((data) => this.stores.set(data)),
                map(() => undefined),
              );
          return load.pipe(
            catchError((error: HttpErrorResponse) => {
              this.error.set(
                error.status === 401
                  ? 'Tu sesión venció. Accede de nuevo como administrador.'
                  : 'No pudimos consultar los datos administrativos.',
              );
              return of(undefined);
            }),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe(() => this.loading.set(false));
  }
  /** Actualiza la búsqueda de publicaciones y vuelve a la primera página. */
  protected search(): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { q: this.searchForm.controls.q.value.trim() || null, page: 1 },
      queryParamsHandling: 'merge',
    });
  }
  /** @param page Página solicitada conservando filtros. */
  protected paginate(page: number): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { page },
      queryParamsHandling: 'merge',
    });
  }
  /** Recupera revisiones tras un conflicto o un fallo de conexión. */
  protected reload(): void {
    if (!this.busyId()) this.refresh.next(this.refresh.value + 1);
  }
  /** @param store Estado observado; pausar no cancela pedidos ni impide al vendedor prepararlos. */
  protected activate(store: AdminStore): void {
    if (this.busyId()) return;
    this.busyId.set(store.id);
    this.error.set('');
    this.notice.set('');
    this.api
      .activate(store.id, { active: !store.active, expectedVersion: store.version })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (updated) => {
          this.busyId.set(null);
          this.notice.set(
            updated.active
              ? 'Tienda activada.'
              : 'Tienda pausada. Los pedidos existentes se conservan.',
          );
          this.reload();
        },
        error: (error: HttpErrorResponse) => this.failure(error),
      });
  }
  /** @param product Publicación observada; restaurar respeta publicación del vendedor y actividad de tienda. */
  protected moderate(product: AdminProduct): void {
    if (this.busyId()) return;
    this.busyId.set(product.id);
    this.error.set('');
    this.notice.set('');
    this.api
      .moderate(product.id, { moderated: !product.moderated, expectedVersion: product.version })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (updated) => {
          this.busyId.set(null);
          this.notice.set(
            updated.moderated
              ? 'Publicación retirada por administración. Los pedidos aceptados se conservan.'
              : 'Retirada administrativa levantada. La visibilidad respeta el estado de publicación y la tienda.',
          );
          this.reload();
        },
        error: (error: HttpErrorResponse) => this.failure(error),
      });
  }
  /** Informa de respuestas inciertas sin repetir una acción con revisión nueva automáticamente. */
  private failure(error: HttpErrorResponse): void {
    this.busyId.set(null);
    this.error.set(
      error.status === 409
        ? 'Los datos cambiaron. Recarga para revisar su estado actual.'
        : error.status === 401
          ? 'Tu sesión venció. Accede de nuevo como administrador.'
          : 'No pudimos confirmar el cambio. Recarga antes de volver a intentarlo.',
    );
  }
}
