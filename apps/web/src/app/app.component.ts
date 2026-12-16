/** Contenedor de navegación, aviso de demostración y páginas. No contiene estado del catálogo ni de compra. */
import { DOCUMENT } from '@angular/common';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  inject,
  Injector,
  signal,
} from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, of } from 'rxjs';
import { SessionService } from './core/session.service';
import { CartService } from './core/cart.service';

/** Shell público: ofrece navegación real y restaura el foco del título al cambiar de página. */
@Component({
  selector: 'app-root',
  imports: [RouterLink, RouterLinkActive, RouterOutlet],
  templateUrl: './app.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AppComponent {
  private readonly document = inject(DOCUMENT);
  private readonly injector = inject(Injector);
  private readonly router = inject(Router);
  protected readonly session = inject(SessionService);
  protected readonly cart = inject(CartService);
  protected readonly notice = signal('');
  protected readonly closing = signal(false);
  protected readonly menuOpen = signal(false);

  /** Recupera la identidad de la cookie sin bloquear la navegación pública cuando la API no responde. */
  constructor() {
    this.session
      .restore()
      .pipe(
        catchError(() => of(null)),
        takeUntilDestroyed(),
      )
      .subscribe();
  }

  /** Revoca la sesión en el servidor antes de abandonar el área privada. */
  protected logout(): void {
    if (this.closing()) return;
    this.closing.set(true);
    this.notice.set('');
    this.session.logout().subscribe({
      next: () => {
        this.closing.set(false);
        void this.router.navigate(['/catalogo']);
      },
      error: () => {
        this.closing.set(false);
        this.notice.set('No pudimos cerrar la sesión. Intenta de nuevo.');
      },
    });
  }

  /** Sitúa el foco después del renderizado para anunciar el contenido de la ruta recién abierta. */
  protected focusPageTitle(): void {
    this.menuOpen.set(false);
    afterNextRender(() => this.document.querySelector<HTMLElement>('main h1')?.focus(), {
      injector: this.injector,
    });
  }

  /** Alterna el menú compacto; aria-expanded y display mantienen sincronizado su estado accesible. */
  protected toggleMenu(): void {
    this.menuOpen.update((open) => !open);
  }

  /**
   * Cierra la navegación tras elegir un destino o al pulsar Escape.
   * @param restoreFocus Si es true, devuelve el foco al botón de menú después de cerrarlo.
   */
  protected closeMenu(restoreFocus = false): void {
    this.menuOpen.set(false);
    if (restoreFocus) this.document.querySelector<HTMLButtonElement>('.menu-toggle')?.focus();
  }
}
