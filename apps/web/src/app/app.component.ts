/** Contenedor de navegación, aviso de demostración y páginas. No contiene estado del catálogo ni de compra. */
import { DOCUMENT } from '@angular/common';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  inject,
  Injector,
} from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';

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

  /** Sitúa el foco después del renderizado para anunciar el contenido de la ruta recién abierta. */
  protected focusPageTitle(): void {
    afterNextRender(() => this.document.querySelector<HTMLElement>('main h1')?.focus(), {
      injector: this.injector,
    });
  }
}
