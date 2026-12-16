/** Recuperación de navegación cuando una identidad autenticada carece del perfil requerido. */
import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';

/** Vista sin datos privados que ofrece salida hacia una zona pública. */
@Component({
  selector: 'app-forbidden-page',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<section class="text-page">
    <p class="eyebrow">Acceso limitado</p>
    <h1 tabindex="-1">Esta sección requiere una cuenta de vendedor</h1>
    <p>Tu cuenta puede seguir explorando los productos y las tiendas.</p>
    <a routerLink="/catalogo" class="button">Explorar catálogo</a
    ><a routerLink="/acceso">Acceder con otra cuenta</a>
  </section>`,
})
export class ForbiddenPage {}
