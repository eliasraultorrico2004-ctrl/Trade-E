/** Navegación administrativa compartida por supervisión de tiendas, publicaciones y pedidos. Los destinos están protegidos por guarda y API. */
import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
/** Enlaces sin estado privado ni selección de perfil. */
@Component({
  selector: 'app-admin-navigation',
  imports: [RouterLink, RouterLinkActive],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<nav class="operations-nav" aria-label="Administración">
    <a routerLink="/administracion/tiendas" routerLinkActive="active" ariaCurrentWhenActive="page"
      >Tiendas</a
    ><a
      routerLink="/administracion/productos"
      routerLinkActive="active"
      ariaCurrentWhenActive="page"
      >Publicaciones</a
    ><a routerLink="/administracion/pedidos" routerLinkActive="active" ariaCurrentWhenActive="page"
      >Pedidos generales</a
    >
  </nav>`,
})
export class AdminNavigationComponent {}
