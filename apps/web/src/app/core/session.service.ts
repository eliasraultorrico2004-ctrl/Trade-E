/** Estado de identidad compartido por la cabecera y los guardas. No lee, guarda ni interpreta el token de sesión. */
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { catchError, map, Observable, of, tap, throwError } from 'rxjs';
import { LoginRequest, RegisterRequest, SessionResponse, SessionUser } from '@trade-e/contracts';

/** Sesión pública obtenida siempre desde la API; los errores de red no se confunden con una denegación de acceso. */
@Injectable({ providedIn: 'root' })
export class SessionService {
  private readonly http = inject(HttpClient);
  private readonly identity = signal<SessionUser | null>(null);
  readonly user = this.identity.asReadonly();

  /** @returns Identidad actual o null para una cookie ausente o vencida; propaga fallos de infraestructura. */
  restore(): Observable<SessionUser | null> {
    return this.http.get<SessionResponse>('/api/auth/me').pipe(
      map((response) => response.user),
      tap((user) => this.identity.set(user)),
      catchError((error: HttpErrorResponse) => {
        if (error.status === 401) {
          this.identity.set(null);
          return of(null);
        }
        return throwError(() => error);
      }),
    );
  }
  /**
   * @param input Credenciales transitorias del formulario.
   * @returns Identidad autenticada; la cookie se establece fuera del JavaScript de Angular.
   */
  login(input: LoginRequest): Observable<SessionUser> {
    return this.http.post<SessionResponse>('/api/auth/login', input).pipe(
      map((response) => response.user),
      tap((user) => this.identity.set(user)),
    );
  }
  /** @param input Datos transitorios de una cuenta compradora de demostración. @returns Identidad con sesión creada en servidor; nunca se persiste la contraseña en Angular. */
  register(input: RegisterRequest): Observable<SessionUser> {
    return this.http.post<SessionResponse>('/api/auth/register', input).pipe(
      map((response) => response.user),
      tap((user) => this.identity.set(user)),
    );
  }
  /** @returns Confirmación de revocación de la sesión antes de limpiar la identidad visual. */
  logout(): Observable<void> {
    return this.http.post<void>('/api/auth/logout', {}).pipe(tap(() => this.identity.set(null)));
  }
}
