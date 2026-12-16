/** Página pública del carrito persistido: recotiza al editar y cancela respuestas antiguas. La API sigue siendo la autoridad de precios y disponibilidad. */
import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toObservable, takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { catchError, of, switchMap, tap } from 'rxjs';
import { CartQuote, CHECKOUT_LIMITS } from '@trade-e/contracts';
import { CartService } from '../../core/cart.service';
import { CheckoutService } from '../../core/checkout.service';

/** Agrupa líneas por vendedor y permite resolver agotados/retirados antes de ir a entrega; todavía no reserva. */
@Component({
  selector: 'app-cart-page',
  imports: [RouterLink, CurrencyPipe],
  templateUrl: './cart.page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CartPage {
  protected readonly cart = inject(CartService);
  private readonly api = inject(CheckoutService);
  protected readonly quote = signal<CartQuote | null>(null);
  protected readonly loading = signal(false);
  protected readonly error = signal('');
  protected readonly canContinue = computed(() => {
    const q = this.quote();
    return (
      !!q &&
      !q.unavailable.length &&
      q.subtotalCents <= CHECKOUT_LIMITS.totalCents &&
      q.stores.every((s) => s.items.every((i) => i.quantity <= i.available))
    );
  });
  /** Reactiva la cotización cuando cambian cantidades y descarta peticiones obsoletas. */
  constructor() {
    toObservable(this.cart.items)
      .pipe(
        tap(() => {
          this.quote.set(null);
          this.error.set('');
          this.loading.set(this.cart.items().length > 0);
        }),
        switchMap((items) =>
          items.length
            ? this.api.quote(items).pipe(
                catchError(() => {
                  this.error.set('No pudimos actualizar el carrito. Reintenta antes de continuar.');
                  return of(null);
                }),
              )
            : of(null),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((q) => {
        this.quote.set(q);
        this.loading.set(false);
      });
  }
  /** @param id Línea editada. @param event Valor de un control numérico; se rechazan decimales y cantidades fuera de rango. */
  protected quantity(id: string, event: Event): void {
    const element = event.target as HTMLInputElement;
    if (
      !element.value.trim() ||
      Number(element.value) < 1 ||
      !this.cart.quantity(id, Number(element.value))
    ) {
      this.error.set('La cantidad debe ser un entero entre 1 y 99.');
      element.value = String(this.cart.items().find((i) => i.productId === id)?.quantity ?? 1);
    }
  }
  /** Fuerza una nueva consulta sin cambiar cantidades ni reservar. */
  protected retry(): void {
    const first = this.cart.items()[0];
    if (first) this.cart.quantity(first.productId, first.quantity);
  }
}
