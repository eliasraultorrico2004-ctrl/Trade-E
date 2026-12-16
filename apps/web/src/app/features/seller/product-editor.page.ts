/** Formulario tipado de publicación propia. Incluye vista previa, carga raster acotada y protección contra revisiones antiguas. */
import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  FormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { BehaviorSubject, catchError, combineLatest, forkJoin, of, switchMap, tap } from 'rxjs';
import {
  CATALOG_LIMITS,
  PRODUCT_ILLUSTRATIONS,
  CategorySummary,
  ImageUpload,
  ProductWrite,
} from '@trade-e/contracts';
import { CatalogService } from '../../core/catalog.service';
import { editablePrice, priceToCents } from '../../shared/money';

/**
 * @param control Entrada decimal.
 * @returns Error si el importe no representa centavos positivos dentro del límite.
 */
function priceValidator(control: AbstractControl): ValidationErrors | null {
  const cents = priceToCents(String(control.value ?? ''));
  return cents === null || cents < 1 ? { money: true } : null;
}
/**
 * Rechaza entradas de existencias decimales antes de enviarlas a la API.
 * @param control Existencias.
 * @returns Error para cantidades no enteras.
 */
function integerValidator(control: AbstractControl): ValidationErrors | null {
  return Number.isInteger(control.value) ? null : { integer: true };
}

/**
 * @param control Texto de nombre o descripción.
 * @returns Error si el contenido solo contiene espacios.
 */
function nonBlankValidator(control: AbstractControl): ValidationErrors | null {
  return String(control.value ?? '').trim() ? null : { required: true };
}

/** Editor común para altas y modificaciones; las reservas y la versión no son campos editables. */
@Component({
  selector: 'app-product-editor-page',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './product-editor.page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProductEditorPage {
  private readonly api = inject(CatalogService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly refresh = new BehaviorSubject(0);
  protected readonly limits = CATALOG_LIMITS;
  protected readonly illustrations = PRODUCT_ILLUSTRATIONS;
  protected readonly categories = signal<CategorySummary[]>([]);
  protected readonly id = signal<string | null>(null);
  protected readonly version = signal(1);
  protected readonly reserved = signal(0);
  protected readonly moderated = signal(false);
  protected readonly loading = signal(true);
  protected readonly loaded = signal(false);
  protected readonly busy = signal(false);
  protected readonly uploading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly imageError = signal<string | null>(null);
  protected readonly conflict = signal(false);
  protected readonly form = inject(FormBuilder).nonNullable.group({
    name: ['', [nonBlankValidator, Validators.maxLength(CATALOG_LIMITS.name)]],
    description: ['', [nonBlankValidator, Validators.maxLength(CATALOG_LIMITS.description)]],
    categoryId: ['', Validators.required],
    imagePath: ['/assets/products/audio.svg', Validators.required],
    price: ['', priceValidator],
    stock: [
      0,
      [
        Validators.required,
        Validators.min(0),
        Validators.max(CATALOG_LIMITS.stock),
        integerValidator,
      ],
    ],
    published: false,
  });

  /** Carga referencias y la revisión actual. La selección de imagen se conserva al cambiar de categoría si ya es una carga propia. */
  constructor() {
    combineLatest([this.route.paramMap, this.refresh])
      .pipe(
        tap(([params]) => {
          this.id.set(params.get('productId'));
          this.loading.set(true);
          this.error.set(null);
          this.conflict.set(false);
        }),
        switchMap(() =>
          forkJoin({
            options: this.api.options(),
            product: this.id() ? this.api.sellerProduct(this.id()!) : of(null),
          }).pipe(
            catchError((error: HttpErrorResponse) => {
              this.failure(error);
              return of(null);
            }),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((data) => {
        this.loading.set(false);
        if (!data) {
          this.loaded.set(false);
          return;
        }
        this.loaded.set(true);
        this.categories.set(data.options.categories);
        const product = data.product;
        this.reserved.set(product?.reserved ?? 0);
        this.moderated.set(product?.moderated ?? false);
        this.version.set(product?.version ?? 1);
        this.form.setValue(
          {
            name: product?.name ?? '',
            description: product?.description ?? '',
            categoryId: product?.category.id ?? data.options.categories[0]?.id ?? '',
            imagePath: product?.imagePath ?? '/assets/products/audio.svg',
            price: product ? editablePrice(product.priceCents) : '',
            stock: product?.stock ?? 0,
            published: product?.published ?? false,
          },
          { emitEvent: false },
        );
        this.form.controls.stock.setValidators([
          Validators.required,
          Validators.min(this.reserved()),
          Validators.max(CATALOG_LIMITS.stock),
          integerValidator,
        ]);
        this.form.controls.stock.updateValueAndValidity();
        this.form.markAsPristine();
      });
    this.form.controls.categoryId.valueChanges.pipe(takeUntilDestroyed()).subscribe((category) => {
      if (this.form.controls.imagePath.value.startsWith('/assets/products/')) {
        const path = `/assets/products/${category}.svg`;
        if ((PRODUCT_ILLUSTRATIONS as readonly string[]).includes(path))
          this.form.controls.imagePath.setValue(path);
      }
    });
  }

  /** Valida el formulario y envía exclusivamente los campos editables y, en edición, la revisión esperada. */
  protected save(): void {
    if (this.busy() || this.uploading() || this.loading()) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const values = this.form.getRawValue();
    const priceCents = priceToCents(values.price);
    if (priceCents === null) return;
    const input: ProductWrite = {
      name: values.name.trim(),
      description: values.description.trim(),
      categoryId: values.categoryId,
      imagePath: values.imagePath,
      priceCents,
      stock: values.stock,
      published: values.published,
    };
    this.busy.set(true);
    this.error.set(null);
    this.conflict.set(false);
    const request = this.id()
      ? this.api.update(this.id()!, { ...input, expectedVersion: this.version() })
      : this.api.create(input);
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.form.markAsPristine();
        this.busy.set(false);
        void this.router.navigate(['/vendedor/productos'], { queryParams: { saved: '1' } });
      },
      error: (error: HttpErrorResponse) => {
        this.busy.set(false);
        this.failure(error);
      },
    });
  }

  /**
   * Comprueba tamaño y tipo antes de leer un archivo; el servidor vuelve a validar sus bytes.
   * @param event Selección nativa de archivo. No conserva el nombre ni el archivo en almacenamiento del navegador.
   */
  protected upload(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    this.imageError.set(null);
    if (
      !['image/png', 'image/jpeg', 'image/webp'].includes(file.type) ||
      file.size > CATALOG_LIMITS.imageBytes
    ) {
      this.imageError.set('Selecciona PNG, JPEG o WebP de hasta 2 MiB.');
      return;
    }
    this.uploading.set(true);
    this.form.controls.imagePath.disable();
    const reader = new FileReader();
    this.destroyRef.onDestroy(() => {
      if (reader.readyState === FileReader.LOADING) reader.abort();
    });
    reader.onerror = () => {
      this.uploading.set(false);
      this.form.controls.imagePath.enable();
      this.imageError.set('No pudimos leer el archivo.');
    };
    reader.onload = () => {
      const text = String(reader.result);
      const base64 = text.slice(text.indexOf(',') + 1);
      this.api
        .upload({ contentType: file.type as ImageUpload['contentType'], base64 })
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: (image) => {
            this.form.controls.imagePath.enable();
            this.form.controls.imagePath.setValue(image.imagePath);
            this.form.markAsDirty();
            this.uploading.set(false);
          },
          error: (error: HttpErrorResponse) => {
            this.form.controls.imagePath.enable();
            this.uploading.set(false);
            if (error.status === 401 || error.status === 403) this.failure(error);
            else
              this.imageError.set(
                'No pudimos cargar la imagen. Comprueba el formato y vuelve a intentar.',
              );
          },
        });
    };
    reader.readAsDataURL(file);
  }
  /** Recarga explícitamente la versión del servidor, sustituyendo los campos actuales del formulario. */
  protected reload(): void {
    this.refresh.next(this.refresh.value + 1);
  }
  /**
   * @param name Control solicitado por la plantilla.
   * @returns Si corresponde presentar un mensaje de validación.
   */
  protected invalid(name: keyof typeof this.form.controls): boolean {
    const control = this.form.controls[name];
    return control.touched && control.invalid;
  }
  /** @param error Fallo HTTP; preserva el formulario en conflictos y recupera el acceso si la cookie ya no sirve. */
  private failure(error: HttpErrorResponse): void {
    if (error.status === 401) {
      void this.router.navigate(['/acceso'], { queryParams: { returnUrl: this.router.url } });
      return;
    }
    if (error.status === 403) {
      void this.router.navigate(['/sin-permiso']);
      return;
    }
    this.conflict.set(error.status === 409);
    this.error.set(
      error.status === 409
        ? 'El producto cambió o sus reservas impiden guardar estas existencias. Recarga los datos actuales antes de volver a guardar.'
        : error.status === 404
          ? 'La publicación no está disponible para tu cuenta.'
          : error.status === 400
            ? 'Revisa los campos y la imagen de la publicación.'
            : 'No pudimos completar la operación. Intenta de nuevo.',
    );
  }
}
