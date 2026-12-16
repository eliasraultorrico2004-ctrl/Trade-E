/** Detalle histórico privado y simulación explícita de pago. Lee el pedido de la API al navegar; no deriva decisiones de la URL ni simula cobros reales. */
import { CurrencyPipe, DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { BehaviorSubject, catchError, combineLatest, of, switchMap, tap } from 'rxjs';
import { FulfillmentStatus, OrderDetails, PaymentDecision } from '@trade-e/contracts';
import { CheckoutService } from '../../core/checkout.service';

/** Consulta del comprador y tres resoluciones de pago; bloquea envíos duplicados y refresca el estado tras conflictos. */
@Component({
  selector: 'app-order-page',
  imports: [RouterLink, CurrencyPipe, DatePipe],
  templateUrl: './order.page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OrderPage {
  private readonly api = inject(CheckoutService);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly refresh = new BehaviorSubject(0);
  protected readonly order = signal<OrderDetails | null>(null);
  protected readonly loading = signal(true);
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly notice = signal('');
  protected readonly labels: Record<FulfillmentStatus, string> = {
    awaiting_payment: 'Esperando pago',
    ready_to_prepare: 'Pendiente de preparación',
    preparing: 'En preparación',
    shipped: 'Enviado',
    ready_for_pickup: 'Listo para retirar',
    delivered: 'Entregado',
    picked_up: 'Retirado',
    cancelled: 'Cancelado',
  };
  /** Cancela lecturas de otra compra al cambiar de ruta; la mutación conserva siempre su identificador original. */
  constructor() {
    combineLatest([this.route.paramMap, this.refresh])
      .pipe(
        tap(() => {
          this.loading.set(true);
          this.order.set(null);
          this.error.set('');
        }),
        switchMap(([params]) =>
          this.api.order(params.get('orderId') ?? '').pipe(
            catchError((error: HttpErrorResponse) => {
              this.error.set(
                error.status === 404
                  ? 'El pedido no existe o no pertenece a tu cuenta.'
                  : error.status === 401
                    ? 'Tu sesión venció. Accede de nuevo para consultar el pedido.'
                    : 'No pudimos consultar el pedido.',
              );
              return of(null);
            }),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((order) => {
        this.order.set(order);
        this.loading.set(false);
      });
  }
  /** Consulta el resultado persistido, incluso después de una respuesta de pago perdida. */
  protected retry(): void {
    if (!this.busy()) this.refresh.next(this.refresh.value + 1);
  }
  /** @param decision Resultado explícito de la demostración. Un 409 recupera el estado definitivo y evita seguir ofreciendo otro pago. */
  protected resolve(decision: PaymentDecision): void {
    const order = this.order();
    if (!order || this.busy() || order.paymentStatus !== 'pending') return;
    this.busy.set(true);
    this.error.set('');
    this.notice.set('');
    this.api
      .resolve(order.id, decision)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (updated) => {
          this.busy.set(false);
          if (this.route.snapshot.paramMap.get('orderId') === order.id) {
            this.order.set(updated);
            this.notice.set(
              decision === 'approved'
                ? 'Pago simulado aprobado. La compra quedó confirmada.'
                : 'La compra terminó y las unidades reservadas se liberaron.',
            );
          }
        },
        error: (error: HttpErrorResponse) => {
          this.busy.set(false);
          if (error.status === 409) {
            this.notice.set('El pago ya se resolvió. Se muestra su estado actual.');
            this.retry();
          } else {
            this.error.set(
              error.status === 401
                ? 'Tu sesión venció. Accede de nuevo antes de resolver el pago.'
                : 'No pudimos comprobar el resultado. Actualiza el estado antes de volver a intentarlo.',
            );
          }
        },
      });
  }
}
