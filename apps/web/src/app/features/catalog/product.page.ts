/** Ficha de producto persistida. Cancela cargas al cambiar de identificador y distingue indisponibilidad de errores de conexión. */
import { CurrencyPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { BehaviorSubject, catchError, combineLatest, of, switchMap, tap } from 'rxjs';
import { CatalogProduct } from '@trade-e/contracts';
import { CatalogService } from '../../core/catalog.service';
import { AddToCartComponent } from '../../shared/add-to-cart.component';

/** Presenta precio, disponibilidad, vendedor y entrega; añadir al carrito solo modifica la selección local. */
@Component({
  selector: 'app-product-page',
  imports: [RouterLink, CurrencyPipe, AddToCartComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: ` <a routerLink="/catalogo" class="back-link">← Volver al catálogo</a>
    @if (loading()) {
      <p class="empty-state" role="status">Cargando producto…</p>
    } @else if (error()) {
      <section class="empty-state">
        <h1 tabindex="-1">Producto no disponible</h1>
        <p role="alert">{{ error() }}</p>
        <button class="button secondary" (click)="retry()" type="button">Reintentar</button
        ><a routerLink="/catalogo" class="button">Explorar catálogo</a>
      </section>
    } @else if (product(); as item) {
      <section class="product-detail">
        <div class="detail-image">
          <img
            [src]="item.imagePath"
            [alt]="item.name"
            width="500"
            height="400"
            (error)="fallback($event)"
          />
        </div>
        <div class="detail-copy">
          <p class="eyebrow">{{ item.category.name }}</p>
          <h1 tabindex="-1">{{ item.name }}</h1>
          <p>{{ item.description }}</p>
          <strong class="price detail-price">{{
            item.priceCents / 100 | currency: 'BOB' : 'Bs ' : '1.2-2'
          }}</strong><span class="badge" [class.sold-out]="item.available === 0">{{
            item.available > 0 ? item.available + ' unidades disponibles' : 'Agotado'
          }}</span>
          <p>
            Vendido por <a [routerLink]="['/tiendas', item.store.id]">{{ item.store.name }}</a> ·
            {{ item.store.city }}
          </p>
          <div class="info-note">
            Envío de prueba: Bs 15 por tienda · Retiro gratuito.<br />Productos y entregas de
            demostración.
          </div>
          <a class="button secondary" [routerLink]="['/tiendas', item.store.id]"
            >Explorar esta tienda</a
          >
          <app-add-to-cart [productId]="item.id" [available]="item.available" />
        </div>
      </section>
    }`,
})
export class ProductPage {
  private readonly api = inject(CatalogService);
  private readonly route = inject(ActivatedRoute);
  private readonly refresh = new BehaviorSubject(0);
  protected readonly product = signal<CatalogProduct | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  /** Carga la ficha al entrar o cambiar el recurso y libera la suscripción al destruir la página. */
  constructor() {
    combineLatest([this.route.paramMap, this.refresh])
      .pipe(
        tap(() => {
          this.loading.set(true);
          this.error.set(null);
        }),
        switchMap(([params]) =>
          this.api.product(params.get('productId') ?? '').pipe(
            catchError((error: HttpErrorResponse) => {
              this.error.set(
                error.status === 404
                  ? 'El producto se retiró de la venta o su tienda está pausada.'
                  : 'No pudimos consultar el producto. Intenta de nuevo.',
              );
              return of(null);
            }),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((product) => {
        this.product.set(product);
        this.loading.set(false);
      });
  }
  /** Solicita nuevamente la ficha actual. */
  protected retry(): void {
    this.refresh.next(this.refresh.value + 1);
  }
  /** @param event Error de imagen; usa una ilustración una sola vez para evitar reintentos recursivos. */
  protected fallback(event: Event): void {
    const image = event.target as HTMLImageElement;
    if (!image.dataset['fallback']) {
      image.dataset['fallback'] = '1';
      image.src = '/assets/products/organizacion.svg';
    }
  }
}
