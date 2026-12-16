/** Guarda de supervisión administrativa. Comprueba la cookie con el servidor; cada endpoint administrativo repite la autorización. */
import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { catchError, map, of } from 'rxjs';
import { SessionService } from './session.service';
/** Conserva ruta de retorno al acceso y rechaza perfiles de comprador/vendedor. */
export const adminGuard: CanActivateFn = (_route, state) => {
  const router = inject(Router);
  return inject(SessionService)
    .restore()
    .pipe(
      map((user) =>
        !user
          ? router.createUrlTree(['/acceso'], { queryParams: { returnUrl: state.url } })
          : user.role === 'admin'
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
