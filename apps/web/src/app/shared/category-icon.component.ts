/** Iconos vectoriales originales de navegación, dibujados como trazos y sin sustituir las imágenes comerciales guardadas en el catálogo. */
import { ChangeDetectionStrategy, Component, input } from '@angular/core';
/** Recibe la categoría conocida y presenta un gráfico decorativo; el enlace contenedor aporta el nombre accesible. */
@Component({
  selector: 'app-category-icon',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<svg
    viewBox="0 0 64 64"
    fill="none"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    @switch (kind()) {
      @case ('audio') {
        <path
          d="M12 36v-8a20 20 0 0 1 40 0v8M15 32h4v21h-4a6 6 0 0 1-6-6v-9a6 6 0 0 1 6-6zm34 0h-4v21h4a6 6 0 0 0 6-6v-9a6 6 0 0 0-6-6z"
        />
      }
      @case ('perifericos') {
        <rect x="7" y="19" width="50" height="30" rx="6" />
        <path
          d="M15 27h1m7 0h1m7 0h1m7 0h1m7 0h1M15 35h1m7 0h1m7 0h1m7 0h1m7 0h1M22 42h20M32 19v-8"
        />
      }
      @case ('soportes') {
        <path
          d="M12 40h40l-5-27H17l-5 27zm-5 0v8a4 4 0 0 0 4 4h42a4 4 0 0 0 4-4v-8M25 46h14M23 20h18"
        />
      }
      @default {
        <path d="M9 49h46M15 49V26h34v23M24 26V12h16v14M24 35h16M24 41h16M20 17h-6v9m36-9h-6" />
      }
    }
  </svg>`,
})
export class CategoryIconComponent {
  readonly kind = input.required<string>();
}
