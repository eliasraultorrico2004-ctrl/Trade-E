/** Registro público con sesión inmediata de comprador. Valida datos ficticios, confirma contraseña y conserva el retorno seguro al flujo de compra. */
import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { SessionService } from '../../core/session.service';
import { authDestination } from '../../core/auth-navigation';

/** Formulario sin selección de rol ni almacenamiento de credenciales; el servidor limita el registro a buyer. */
@Component({
  selector: 'app-register-page',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './register.page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RegisterPage {
  private readonly api = inject(SessionService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly returnUrl = inject(ActivatedRoute).snapshot.queryParamMap.get('returnUrl');
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly form = inject(FormBuilder).nonNullable.group({
    name: ['', [Validators.required, Validators.maxLength(100)]],
    email: ['', [Validators.required, Validators.email, Validators.maxLength(254)]],
    password: ['', [Validators.required, Validators.minLength(12), Validators.maxLength(128)]],
    confirmation: ['', Validators.required],
  });
  /** Valida coincidencia antes de transmitir; una cuenta duplicada no se reemplaza ni cambia su contraseña. */
  protected submit(): void {
    if (this.busy()) return;
    this.form.markAllAsTouched();
    const value = this.form.getRawValue();
    if (this.form.invalid || !value.name.trim() || value.password !== value.confirmation) {
      this.error.set(
        'Completa los datos y escribe dos veces la misma contraseña de 12 a 128 caracteres.',
      );
      return;
    }
    this.busy.set(true);
    this.error.set('');
    this.api
      .register({ name: value.name.trim(), email: value.email.trim(), password: value.password })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (user) => {
          this.clearPasswords();
          this.busy.set(false);
          void this.router.navigateByUrl(authDestination(user.role, this.returnUrl));
        },
        error: (error: HttpErrorResponse) => {
          this.clearPasswords();
          this.busy.set(false);
          this.error.set(
            error.status === 409
              ? 'Este correo ya está registrado. Accede con tu cuenta.'
              : error.status === 429
                ? 'Demasiados intentos. Espera un minuto para volver a intentar.'
                : error.status === 400
                  ? 'Revisa el nombre, correo y longitud de contraseña.'
                  : 'No pudimos confirmar el registro. Si la cuenta llegó a crearse, puedes acceder con el correo y la contraseña elegidos.',
          );
        },
      });
  }
  /** Elimina ambos controles de contraseña al completar la petición, sea satisfactoria o fallida. */
  private clearPasswords(): void {
    this.form.controls.password.reset();
    this.form.controls.confirmation.reset();
  }
}
