/** Historial propio y lista administrativa de pedidos. El modo proviene de la ruta y selecciona endpoints con permisos independientes, sin almacenar contactos en navegador. */
import { CurrencyPipe, DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { OrderList } from '@trade-e/contracts';
import { CheckoutService } from '../../core/checkout.service';
import { OperationsService } from '../../core/operations.service';
import { AdminNavigationComponent } from '../../shared/admin-navigation.component';

/** Lista privada paginada; no guarda los contactos ni los pedidos en almacenamiento del navegador. */
@Component({
  selector: 'app-orders-page',
  imports: [CurrencyPipe, DatePipe, RouterLink, AdminNavigationComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (admin) {
      <app-admin-navigation />
    }
    <div class="page-heading">
      <div>
        <p class="eyebrow">{{ admin ? 'Supervisión' : 'Tu cuenta' }}</p>
        <h1 tabindex="-1">{{ admin ? 'Pedidos generales' : 'Mis compras' }}</h1>
      </div>
      <a class="button secondary" routerLink="/catalogo">Explorar catálogo</a>
    </div>
    @if (admin) {
      <p>
        Consulta el pedido completo y sus subpedidos. Los pagos los resuelve su comprador y la
        preparación corresponde a cada vendedor.
      </p>
    } @else {
      <p>
        Retoma aquí los pagos pendientes. Las reservas no caducan automáticamente; resuelve o
        cancela las que ya no necesites.
      </p>
    }
    @if (loading()) {
      <p role="status">Cargando compras…</p>
    }
    @if (error()) {
      <p class="error-message" role="alert">{{ error() }}</p>
      <button class="button secondary" type="button" (click)="load(page())">Reintentar</button>
    }
    @if (data(); as list) {
      @for (order of list.items; track order.id) {
        <article class="panel checkout-store">
          <p>
            {{ order.createdAt | date: 'dd/MM/yyyy HH:mm' }} · {{ order.status
            }}{{ order.paymentStatus === 'rejected' ? ' · Pago rechazado' : '' }}
          </p>
          <h2>Compra {{ order.id.slice(0, 8) }}</h2>
          <p class="price">{{ order.totalCents / 100 | currency: 'BOB' : 'Bs ' : '1.2-2' }}</p>
          <a
            class="button"
            [routerLink]="[admin ? '/administracion/pedidos' : '/compras', order.id]"
            >{{
              admin
                ? 'Supervisar pedido'
                : order.paymentStatus === 'pending'
                  ? 'Resolver pago simulado'
                  : 'Ver compra'
            }}</a
          >
        </article>
      } @empty {
        <p class="empty-state">
          {{
            admin
              ? 'No hay pedidos en esta página.'
              : page() === 1
                ? 'Todavía no tienes compras.'
                : 'No hay compras en esta página.'
          }}
        </p>
      }
      <nav class="actions" aria-label="Páginas de compras">
        @if (page() > 1) {
          <button
            class="button secondary"
            type="button"
            [disabled]="loading()"
            (click)="load(page() - 1)"
          >
            Anterior
          </button>
        }
        @if (list.nextPage; as next) {
          <button
            class="button secondary"
            type="button"
            [disabled]="loading()"
            (click)="load(next)"
          >
            Siguiente
          </button>
        }
      </nav>
    }
  `,
})
export class OrdersPage {
  private readonly api = inject(CheckoutService);
  private readonly operations = inject(OperationsService);
  protected readonly admin = inject(ActivatedRoute).snapshot.data['admin'] === true;
  private readonly destroyRef = inject(DestroyRef);
  protected readonly data = signal<OrderList | null>(null);
  protected readonly page = signal(1);
  protected readonly loading = signal(false);
  protected readonly error = signal('');
  /** Solicita la primera página de compras de la sesión. */
  constructor() {
    this.load(1);
  }
  /** @param page Página solicitada; limpia resultados antiguos para evitar actuar sobre una pantalla obsoleta. */
  protected load(page: number): void {
    if (this.loading()) return;
    this.page.set(page);
    this.loading.set(true);
    this.error.set('');
    this.data.set(null);
    (this.admin ? this.operations.orders(page) : this.api.orders(page))
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (list) => {
          this.data.set(list);
          this.loading.set(false);
        },
        error: (error: HttpErrorResponse) => {
          this.loading.set(false);
          this.error.set(
            error.status === 401
              ? 'Tu sesión venció. Accede de nuevo para ver las compras.'
              : 'No pudimos consultar tus compras.',
          );
        },
      });
  }
}
