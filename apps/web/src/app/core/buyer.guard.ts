/** Guarda del flujo privado de comprador. La API vuelve a comprobar identidad y propiedad en cada operación. */
import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { catchError, map, of } from 'rxjs';
import { SessionService } from './session.service';
/** Verifica la sesión antes de comprar y conserva una ruta interna para volver tras el acceso. */
export const buyerGuard: CanActivateFn = (_route, state) => {
  const router = inject(Router);
  return inject(SessionService)
    .restore()
    .pipe(
      map((user) =>
        !user
          ? router.createUrlTree(['/acceso'], { queryParams: { returnUrl: state.url } })
          : user.role === 'buyer'
            ? true
            : router.createUrlTree(['/sin-permiso']),
      ),
      catchError(() =>
        of(
          router.createUrlTree(['/acceso'], {
            queryParams: { returnUrl: state.url, unavailable: '1' },
          }),
        ),
      ),
    );
};
