/** Acceso real a las cuentas precargadas mediante cookie HttpOnly. Las contraseñas permanecen solo en el formulario hasta terminar la petición. */
import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { SessionService } from '../../core/session.service';

/** Formulario compartido que habilita el trabajo de vendedor sin permitir seleccionar un rol en el navegador. */
@Component({
  selector: 'app-login-page',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './login.page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LoginPage {
  private readonly session = inject(SessionService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly form = inject(FormBuilder).nonNullable.group({
    email: ['', [Validators.required, Validators.email, Validators.maxLength(254)]],
    password: ['', [Validators.required, Validators.maxLength(128)]],
  });
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);

  /** Envía credenciales una sola vez; admite retornos internos conocidos y conserva los permisos de cada perfil. */
  protected submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    this.session
      .login(this.form.getRawValue())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (user) => {
          this.form.controls.password.reset();
          this.busy.set(false);
          const requested = this.route.snapshot.queryParamMap.get('returnUrl');
          const buyerReturn =
            requested === '/compra' ||
            requested === '/compras' ||
            /^\/compras\/[a-f0-9-]{36}$/.test(requested ?? '');
          const target =
            user.role === 'seller'
              ? requested?.startsWith('/vendedor/productos')
                ? requested
                : '/vendedor/productos'
              : user.role === 'buyer' && buyerReturn
                ? requested!
                : requested?.startsWith('/vendedor/') || buyerReturn
                  ? '/sin-permiso'
                  : '/catalogo';
          void this.router.navigateByUrl(target);
        },
        error: (error: HttpErrorResponse) => {
          this.form.controls.password.reset();
          this.busy.set(false);
          this.error.set(
            error.status === 401
              ? 'Correo o contraseña incorrectos.'
              : error.status === 429
                ? 'Demasiados intentos. Espera un minuto antes de volver a intentar.'
                : 'No pudimos iniciar sesión. Intenta de nuevo.',
          );
        },
      });
  }
}
