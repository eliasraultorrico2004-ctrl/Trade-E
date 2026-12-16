/** Portada inicial conectada a la API. Mantiene estados visuales mediante señales y libera suscripciones al destruirse. */
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { PlatformInfo } from '@trade-e/contracts';
import { PlatformService } from '../../core/platform.service';
import { RouterLink } from '@angular/router';

/** Página de presentación; el catálogo comercial y sus operaciones pertenecen a la fase 4. */
@Component({
  selector: 'app-home-page',
  imports: [RouterLink],
  templateUrl: './home.page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HomePage {
  private readonly platform = inject(PlatformService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly info = signal<PlatformInfo | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);

  /** Solicita datos al crear la página; no mantiene una sesión ni modifica recursos. */
  constructor() {
    this.loadInfo();
  }

  /** Reintenta la consulta conservando errores comprensibles y sin mostrar detalles internos del servidor. */
  protected loadInfo(): void {
    this.loading.set(true);
    this.error.set(null);
    this.platform
      .getInfo()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (info) => {
          this.info.set(info);
          this.loading.set(false);
        },
        error: () => {
          this.error.set('No pudimos cargar las tiendas. Intenta de nuevo.');
          this.loading.set(false);
        },
      });
  }
}
