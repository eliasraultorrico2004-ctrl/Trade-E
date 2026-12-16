/** Listado público de tiendas activas, con navegación a su catálogo y recuperación ante errores. */
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { StoreSummary } from '@trade-e/contracts';
import { CatalogService } from '../../core/catalog.service';

/** Presenta las tiendas sin exponer las identidades administrativas de sus propietarios. */
@Component({
  selector: 'app-stores-page',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<section class="page-heading">
      <div>
        <p class="eyebrow">Conoce quién está detrás</p>
        <h1 tabindex="-1">Distintas tiendas, nuevas ideas</h1>
      </div>
    </section>
    @if (loading()) {
      <p role="status">Cargando tiendas…</p>
    } @else if (error()) {
      <div class="empty-state">
        <p role="alert">{{ error() }}</p>
        <button type="button" class="button" (click)="load()">Reintentar</button>
      </div>
    } @else {
      <div class="store-grid section-block">
        @for (store of stores(); track store.id) {
          <article class="store-card">
            <span class="store-initial" aria-hidden="true">{{ store.name.charAt(0) }}</span>
            <h2>{{ store.name }}</h2>
            <p>{{ store.city }}</p>
            <span class="badge">Tienda de demostración</span
            ><a class="button secondary" [routerLink]="['/tiendas', store.id]"
              >Explorar productos</a
            >
          </article>
        } @empty {
          <p>No hay tiendas disponibles por el momento.</p>
        }
      </div>
    }`,
})
export class StoresPage {
  private readonly api = inject(CatalogService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly stores = signal<StoreSummary[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  /** Consulta las tiendas al entrar a la página. */
  constructor() {
    this.load();
  }
  /** Recupera las tiendas y representa el estado de conexión sin conservar una lista obsoleta como resultado nuevo. */
  protected load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.api
      .stores()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (result) => {
          this.stores.set(result.items);
          this.loading.set(false);
        },
        error: () => {
          this.error.set('No pudimos cargar las tiendas.');
          this.loading.set(false);
        },
      });
  }
}
