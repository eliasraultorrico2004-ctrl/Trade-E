/** Ofrece recuperación de navegación para rutas inexistentes, sin sugerir funcionalidades aún no implementadas. */
import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';

/** Página de error 404 del enrutador de interfaz; no sustituye el estado HTTP del alojamiento futuro. */
@Component({
  selector: 'app-not-found-page',
  imports: [RouterLink],
  template: `<section class="text-page">
    <p class="eyebrow">Página no encontrada</p>
    <h1 tabindex="-1">Volvamos a empezar</h1>
    <p>La dirección que abriste no está disponible.</p>
    <a routerLink="/" class="button">Ir al inicio</a>
  </section>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NotFoundPage {}
