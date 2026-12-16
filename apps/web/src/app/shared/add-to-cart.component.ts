/** Acción reutilizada en ficha y tarjetas. Informa del cambio sin mover foco ni navegar y usa el carrito local compartido. */
import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { CartService } from '../core/cart.service';
/** Recibe disponibilidad orientativa; añadir no garantiza stock hasta que el servidor confirma la compra. */
@Component({
  selector: 'app-add-to-cart',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<button class="button" type="button" [disabled]="available() === 0" (click)="add()">
      {{ available() === 0 ? 'Agotado' : 'Añadir al carrito' }}</button
    ><span class="cart-feedback" role="status">{{ notice() }}</span>`,
})
export class AddToCartComponent {
  readonly productId = input.required<string>();
  readonly available = input.required<number>();
  private readonly cart = inject(CartService);
  protected readonly notice = signal('');
  /** Añade una unidad e informa si se alcanzó el máximo o el stock mostrado. */
  protected add(): void {
    this.notice.set(this.cart.add(this.productId(), this.available()));
  }
}
