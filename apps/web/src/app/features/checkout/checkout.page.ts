/** Entrega y revisión antes de reservar. El formulario vive en memoria; solo la clave de confirmación sobrevive a una recarga para recuperar respuestas perdidas. */
import { CurrencyPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import {
  CartItem,
  CartQuote,
  CHECKOUT_LIMITS,
  CreateOrder,
  DELIVERY_CITIES,
  DeliveryChoice,
  SHIPPING_FEE_CENTS,
} from '@trade-e/contracts';
import { CartService } from '../../core/cart.service';
import { CheckoutService } from '../../core/checkout.service';
import { SessionService } from '../../core/session.service';

/** Dos pasos explícitos (entrega y resumen) impiden crear un pedido antes de revisar el total. El servidor repite todas las comprobaciones. */
@Component({
  selector: 'app-checkout-page',
  imports: [CurrencyPipe, ReactiveFormsModule, RouterLink],
  templateUrl: './checkout.page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CheckoutPage {
  private readonly api = inject(CheckoutService);
  private readonly cart = inject(CartService);
  private readonly router = inject(Router);
  private readonly session = inject(SessionService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder).nonNullable;
  private readonly items: CartItem[] = this.cart.items().map((i) => ({ ...i }));
  private request: CreateOrder | null = null;
  protected readonly quote = signal<CartQuote | null>(null);
  protected readonly loading = signal(true);
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly reviewing = signal(false);
  protected readonly uncertain = signal(false);
  protected readonly cities = DELIVERY_CITIES;
  protected readonly shippingFee = SHIPPING_FEE_CENTS;
  protected readonly deliveries = this.fb.array<ReturnType<CheckoutPage['deliveryGroup']>>([]);
  protected readonly form = this.fb.group({ deliveries: this.deliveries });

  /** Recupera primero una confirmación pendiente; solo cotiza de nuevo cuando aún no existe un pedido con esa clave. */
  constructor() {
    const key = this.api.pending();
    if (key)
      this.api
        .recover(key)
        .pipe(takeUntilDestroyed())
        .subscribe({
          next: (order) => {
            this.api.finish();
            this.cart.consume(
              order.suborders.flatMap((s) =>
                s.items.map((i) => ({ productId: i.productId, quantity: i.quantity })),
              ),
            );
            void this.router.navigate(['/compras', order.id], { replaceUrl: true });
          },
          error: (error: HttpErrorResponse) => {
            if (error.status === 404) this.load();
            else {
              this.loading.set(false);
              this.error.set(
                'No pudimos comprobar tu confirmación anterior. Consulta Mis compras o reintenta antes de crear otra.',
              );
            }
          },
        });
    else this.load();
  }

  /** Carga condiciones actuales; ante stock insuficiente pide editar el carrito sin crear reservas parciales. */
  private load(): void {
    if (!this.items.length) {
      this.loading.set(false);
      this.error.set('El carrito está vacío.');
      return;
    }
    this.api
      .quote(this.items)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (q) => {
          this.loading.set(false);
          if (
            q.unavailable.length ||
            q.subtotalCents > CHECKOUT_LIMITS.totalCents ||
            q.stores.some((s) => s.items.some((i) => i.quantity > i.available))
          ) {
            this.error.set(
              'El carrito requiere cambios. Revisa productos, cantidades y precios antes de comprar.',
            );
            return;
          }
          this.quote.set(q);
          for (const store of q.stores) this.deliveries.push(this.deliveryGroup(store.storeId));
        },
        error: () => {
          this.loading.set(false);
          this.error.set('No pudimos consultar el carrito. Vuelve al carrito y reintenta.');
        },
      });
  }
  /** Construye un contacto por tienda; los campos condicionales de envío se validan antes del resumen. */
  private deliveryGroup(storeId: string) {
    return this.fb.group({
      storeId: [storeId],
      method: ['pickup' as 'pickup' | 'ship'],
      contactName: [
        this.session.user()?.name ?? '',
        [Validators.required, Validators.maxLength(100)],
      ],
      contactPhone: ['', Validators.maxLength(20)],
      city: [DELIVERY_CITIES[0] as string],
      address: ['', Validators.maxLength(250)],
    });
  }
  /** @returns Copia de entrega con campos de envío vacíos para retiro, según el contrato API. */
  protected choices(): DeliveryChoice[] {
    return this.deliveries
      .getRawValue()
      .map((d) => (d.method === 'pickup' ? { ...d, contactPhone: '', city: '', address: '' } : d));
  }
  /** @returns Total orientativo de productos y tarifa fija por tienda; la API calcula el importe final. */
  protected total(): number {
    return (
      (this.quote()?.subtotalCents ?? 0) +
      this.choices().filter((d) => d.method === 'ship').length * SHIPPING_FEE_CENTS
    );
  }
  /** Valida contactos condicionales y abre una revisión sin reservar unidades. */
  protected review(): void {
    this.form.markAllAsTouched();
    if (
      this.form.invalid ||
      this.choices().some(
        (d) =>
          !d.contactName.trim() ||
          (d.method === 'ship' &&
            (!/^[+]?[0-9 ()-]{7,20}$/.test(d.contactPhone.trim()) ||
              !d.address.trim() ||
              !(DELIVERY_CITIES as readonly string[]).includes(d.city))),
      )
    ) {
      this.error.set(
        'Completa el nombre de contacto de cada tienda y, para envío, teléfono, ciudad y dirección.',
      );
      return;
    }
    if (this.total() > CHECKOUT_LIMITS.totalCents) {
      this.error.set('El total supera el límite de Bs 10.000.000 de la demostración.');
      return;
    }
    this.error.set('');
    this.reviewing.set(true);
  }
  /** Vuelve a entrega antes de enviar una confirmación. Una respuesta incierta debe reintentarse con el mismo cuerpo. */
  protected edit(): void {
    if (!this.uncertain()) this.reviewing.set(false);
  }
  /**
   * Confirma una vez; un fallo de red conserva clave y cuerpo para reintentar de forma segura.
   * El servidor puede haber reservado aunque se pierda la respuesta; recuperar la clave evita duplicar esa compra.
   */
  protected confirm(): void {
    const quote = this.quote();
    if (this.busy() || !this.reviewing() || !quote) return;
    if (!this.request && JSON.stringify(this.items) !== JSON.stringify(this.cart.items())) {
      this.error.set('El carrito cambió en otra pestaña. Vuelve al carrito para revisarlo.');
      return;
    }
    this.request ??= {
      idempotencyKey: this.api.confirmationKey(),
      items: this.items,
      fingerprint: quote.fingerprint,
      deliveries: this.choices(),
    };
    this.busy.set(true);
    this.error.set('');
    this.api
      .create(this.request)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (order) => {
          this.api.finish();
          this.cart.consume(this.items);
          void this.router.navigate(['/compras', order.id], { replaceUrl: true });
        },
        error: (error: HttpErrorResponse) => {
          this.busy.set(false);
          if (error.status === 409 && error.error?.code === 'IDEMPOTENCY_CONFLICT') {
            this.uncertain.set(true);
            this.error.set(
              'Existe otra compra con esta confirmación. Abre Mis compras para recuperarla; recargar esta página también la recuperará.',
            );
          } else if (error.status === 400 || error.status === 409) {
            this.api.finish();
            this.quote.set(null);
            this.error.set(
              error.error?.message ?? 'La compra cambió. Vuelve al carrito para revisarla.',
            );
          } else {
            this.uncertain.set(true);
            this.error.set(
              'No pudimos confirmar la respuesta. Reintenta esta misma confirmación o consulta Mis compras; las unidades podrían estar reservadas.',
            );
          }
        },
      });
  }
}
