/** Bandeja propia del vendedor, con filtros y paginación en URL. Nunca recibe tienda o comprador como parámetros de autorización. */
import { CurrencyPipe, DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { BehaviorSubject, catchError, combineLatest, of, switchMap, tap } from 'rxjs';
import {
  FULFILLMENT_LABELS,
  FulfillmentStatus,
  OperationPage,
  SellerSuborderSummary,
} from '@trade-e/contracts';
import { OperationsService } from '../../core/operations.service';

/** Lista resúmenes de una sola tienda; el detalle de entrega se consulta únicamente al abrir el subpedido propio. */
@Component({
  selector: 'app-seller-suborders',
  imports: [CurrencyPipe, DatePipe, ReactiveFormsModule, RouterLink],
  templateUrl: './suborders.page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SellerSubordersPage {
  private readonly api = inject(OperationsService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly refresh = new BehaviorSubject(0);
  protected readonly result = signal<OperationPage<SellerSuborderSummary> | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal('');
  protected readonly labels = FULFILLMENT_LABELS;
  protected readonly statuses = Object.entries(FULFILLMENT_LABELS);
  protected readonly filter = inject(FormBuilder).nonNullable.group({ status: '' });
  /** Cancela lecturas antiguas al cambiar filtros o página y libera la suscripción al salir de la ruta. */
  constructor() {
    combineLatest([this.route.queryParamMap, this.refresh])
      .pipe(
        tap(() => {
          this.loading.set(true);
          this.error.set('');
          this.result.set(null);
        }),
        switchMap(([params]) => {
          const requested = params.get('estado') ?? '';
          const status = Object.hasOwn(this.labels, requested)
            ? (requested as FulfillmentStatus)
            : undefined;
          this.filter.controls.status.setValue(status ?? '', { emitEvent: false });
          const rawPage = params.get('page') ?? '1';
          return this.api
            .suborders(/^[1-9][0-9]{0,4}$/.test(rawPage) ? Number(rawPage) : 1, status)
            .pipe(
              catchError((error: HttpErrorResponse) => {
                this.error.set(
                  error.status === 401
                    ? 'La sesión venció. Accede de nuevo como vendedor.'
                    : 'No pudimos consultar los subpedidos.',
                );
                return of(null);
              }),
            );
        }),
        takeUntilDestroyed(),
      )
      .subscribe((result) => {
        this.result.set(result);
        this.loading.set(false);
      });
  }
  /** Aplica un estado de preparación desde la primera página. */
  protected search(): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { estado: this.filter.controls.status.value || null, page: 1 },
    });
  }
  /** @param page Página solicitada, conservando el filtro actual. */
  protected paginate(page: number): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { page },
      queryParamsHandling: 'merge',
    });
  }
  /** Repite una lectura fallida sin mutaciones. */
  protected reload(): void {
    this.refresh.next(this.refresh.value + 1);
  }
}
