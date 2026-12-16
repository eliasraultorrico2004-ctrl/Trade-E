/** Control de navegación del área de vendedor. La autorización real permanece en cada endpoint del servidor. */
import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { catchError, map, of } from 'rxjs';
import { SessionService } from './session.service';

/** Verifica la cookie con la API antes de abrir un recurso privado, conservando la dirección de retorno. */
export const sellerGuard: CanActivateFn = (_route, state) => {
  const router = inject(Router);
  return inject(SessionService)
    .restore()
    .pipe(
      map((user) =>
        !user
          ? router.createUrlTree(['/acceso'], { queryParams: { returnUrl: state.url } })
          : user.role === 'seller'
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
