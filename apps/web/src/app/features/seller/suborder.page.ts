/** Detalle operativo propio. El próximo paso viene del servidor y la mutación incluye el estado observado para no avanzar dos etapas por una carrera de pestañas. */
import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { BehaviorSubject, catchError, combineLatest, of, switchMap, tap } from 'rxjs';
import { FULFILLMENT_LABELS, SellerSuborder } from '@trade-e/contracts';
import { OperationsService } from '../../core/operations.service';
import { SuborderDetailComponent } from '../../shared/suborder-detail.component';

/** Consulta entrega e instantáneas de la tienda actual y permite únicamente su siguiente etapa pagada. */
@Component({
  selector: 'app-seller-suborder',
  imports: [DatePipe, RouterLink, SuborderDetailComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: ` <a class="back-link" routerLink="/vendedor/pedidos">← Pedidos entrantes</a>
    <h1 tabindex="-1">Preparar subpedido</h1>
    @if (loading()) {
      <p role="status">Consultando subpedido…</p>
    }
    @if (error()) {
      <p class="error-message" role="alert">{{ error() }}</p>
    }
    @if (notice()) {
      <p class="info-note" role="status">{{ notice() }}</p>
    }
    <button
      class="button secondary"
      type="button"
      (click)="reload()"
      [disabled]="busy() || loading()"
    >
      Actualizar estado
    </button>
    @if (suborder(); as sub) {
      <p class="order-reference">
        Subpedido: {{ sub.id }}<br />Pedido general: {{ sub.orderId }} ·
        {{ sub.createdAt | date: 'dd/MM/yyyy HH:mm' }}
      </p>
      <app-suborder-detail [suborder]="sub" />
      @if (sub.nextStatus; as next) {
        <div class="panel checkout-total">
          <p>
            El avance es de demostración y no genera un envío real. Marca únicamente el siguiente
            paso.
          </p>
          <button class="button" type="button" [disabled]="busy()" (click)="advance()">
            {{ busy() ? 'Guardando…' : 'Marcar: ' + labels[next] }}
          </button>
        </div>
      } @else {
        <p class="info-note">
          {{
            sub.paymentStatus === 'pending'
              ? 'Espera la aprobación del comprador para preparar. No puedes resolver el pago desde esta cuenta.'
              : sub.paymentStatus !== 'approved'
                ? 'El pago terminó sin aprobación; este subpedido no se prepara.'
                : 'Este subpedido completó su preparación y entrega.'
          }}
        </p>
      }
    }`,
})
export class SellerSuborderPage {
  private readonly api = inject(OperationsService);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly refresh = new BehaviorSubject(0);
  protected readonly suborder = signal<SellerSuborder | null>(null);
  protected readonly loading = signal(true);
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly notice = signal('');
  protected readonly labels = FULFILLMENT_LABELS;
  /** Cancela la carga anterior al navegar entre subpedidos propios. */
  constructor() {
    combineLatest([this.route.paramMap, this.refresh])
      .pipe(
        tap(() => {
          this.loading.set(true);
          this.suborder.set(null);
          this.error.set('');
        }),
        switchMap(([params]) =>
          this.api.suborder(params.get('suborderId') ?? '').pipe(
            catchError((error: HttpErrorResponse) => {
              this.error.set(
                error.status === 404
                  ? 'El subpedido no existe o no pertenece a tu tienda.'
                  : error.status === 401
                    ? 'Tu sesión venció. Accede de nuevo como vendedor.'
                    : 'No pudimos consultar el subpedido.',
              );
              return of(null);
            }),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((sub) => {
        this.suborder.set(sub);
        this.loading.set(false);
      });
  }
  /** Actualiza desde el servidor después de otra pestaña, un conflicto o un error de red. */
  protected reload(): void {
    if (!this.busy()) this.refresh.next(this.refresh.value + 1);
  }
  /** Avanza desde una instantánea capturada; un reintento del mismo paso no produce un salto adicional. */
  protected advance(): void {
    const sub = this.suborder();
    if (this.busy() || !sub?.nextStatus) return;
    this.busy.set(true);
    this.error.set('');
    this.notice.set('');
    this.api
      .advance(sub.id, { expectedStatus: sub.status, nextStatus: sub.nextStatus })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (updated) => {
          this.busy.set(false);
          if (this.route.snapshot.paramMap.get('suborderId') === sub.id) {
            this.suborder.set(updated);
            this.notice.set('Estado guardado: ' + this.labels[updated.status] + '.');
          }
        },
        error: (error: HttpErrorResponse) => {
          this.busy.set(false);
          this.error.set(
            error.status === 409
              ? 'El estado o el pago cambió. Actualiza antes de continuar.'
              : error.status === 401
                ? 'Tu sesión venció. Accede de nuevo.'
                : 'No pudimos confirmar el avance. Actualiza para comprobar el estado antes de reintentar.',
          );
        },
      });
  }
}
