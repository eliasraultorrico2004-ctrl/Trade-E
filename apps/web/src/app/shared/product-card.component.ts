/** Tarjeta pública reutilizada en el catálogo general y el de cada tienda. La navegación lleva a fichas persistidas. */
import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CatalogProduct } from '@trade-e/contracts';
import { AddToCartComponent } from './add-to-cart.component';

/** Recibe una ficha pública; delega al carrito local sin modificar el inventario. */
@Component({
  selector: 'app-product-card',
  imports: [RouterLink, CurrencyPipe, AddToCartComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<article class="product-card">
    <a
      class="product-image-link"
      [routerLink]="['/productos', product().id]"
      [attr.aria-label]="'Ver ' + product().name"
      ><span class="product-category">{{ product().category.name }}</span
      ><img
        [src]="product().imagePath"
        [alt]="product().name"
        width="400"
        height="300"
        loading="lazy"
        (error)="fallback($event)"
    /></a>
    <div class="product-card-content">
      <a class="subtle-link" [routerLink]="['/tiendas', product().store.id]">{{
        product().store.name
      }}</a>
      <h3>
        <a [routerLink]="['/productos', product().id]">{{ product().name }}</a>
      </h3>
      <strong class="price">{{
        product().priceCents / 100 | currency: 'BOB' : 'Bs ' : '1.2-2'
      }}</strong><span class="badge" [class.sold-out]="product().available === 0">{{
        product().available > 0 ? 'Disponible · ' + product().available + ' unidades' : 'Agotado'
      }}</span
      ><a class="product-detail-link" [routerLink]="['/productos', product().id]"
        >Ver producto <span aria-hidden="true">↗</span></a
      >
      <app-add-to-cart [productId]="product().id" [available]="product().available" />
    </div>
  </article>`,
})
export class ProductCardComponent {
  readonly product = input.required<CatalogProduct>();
  /** @param event Fallo de decodificación o carga; sustituye una única vez la imagen por una ilustración local. */
  protected fallback(event: Event): void {
    const image = event.target as HTMLImageElement;
    if (!image.dataset['fallback']) {
      image.dataset['fallback'] = 'true';
      image.src = '/assets/products/organizacion.svg';
    }
  }
}
