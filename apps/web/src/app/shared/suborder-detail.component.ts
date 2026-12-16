/** Presentación histórica común para comprador, vendedor y supervisión. Recibe únicamente el subpedido autorizado por la API y no realiza mutaciones. */
import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { FULFILLMENT_LABELS, Suborder } from '@trade-e/contracts';
/** Detalle de artículos, estado y entrega sin consultar la publicación actual ni revelar otras tiendas. */
@Component({
  selector: 'app-suborder-detail',
  imports: [CurrencyPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: ` <section class="panel checkout-store">
    <h2>{{ suborder().storeName }}</h2>
    <p>{{ labels[suborder().status] }}</p>
    @for (item of suborder().items; track item.productId) {
      <div class="summary-line">
        <p>
          {{ item.quantity }} × {{ item.name }}<br /><small
            >{{ item.priceCents / 100 | currency: 'BOB' : 'Bs ' : '1.2-2' }} por unidad</small
          >
        </p>
        <strong>{{ item.totalCents / 100 | currency: 'BOB' : 'Bs ' : '1.2-2' }}</strong>
      </div>
    }
    <p>Contacto: {{ suborder().contactName }}</p>
    @if (suborder().delivery === 'ship') {
      <p>
        Envío de prueba: {{ suborder().city }} · {{ suborder().address }} ·
        {{ suborder().contactPhone }}
      </p>
    } @else {
      <p>Retiro de prueba: {{ suborder().pickupPoint }}</p>
    }
    <p>Entrega: {{ suborder().deliveryFeeCents / 100 | currency: 'BOB' : 'Bs ' : '1.2-2' }}</p>
    <p class="summary-line">
      <span>Total de esta tienda</span
      ><strong>{{ suborder().totalCents / 100 | currency: 'BOB' : 'Bs ' : '1.2-2' }}</strong>
    </p>
  </section>`,
})
export class SuborderDetailComponent {
  readonly suborder = input.required<Suborder>();
  protected readonly labels = FULFILLMENT_LABELS;
}
