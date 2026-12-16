/** Estado local compartido del carrito. Persiste solo identificadores/cantidades, se sincroniza entre pestañas y nunca almacena precios, direcciones o credenciales. */
import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';
import { CartItem, CHECKOUT_LIMITS } from '@trade-e/contracts';
import { readCart } from './cart-state';
const storageKey = 'trade-e:cart:v1';

/** Carrito de visitante que sobrevive al acceso y salida de sesión; la API cotiza y reserva por separado. */
@Injectable({ providedIn: 'root' })
export class CartService {
  private readonly state = signal<CartItem[]>([]);
  readonly items = this.state.asReadonly();
  readonly count = computed(() => this.items().reduce((n, i) => n + i.quantity, 0));
  readonly storageWarning = signal('');
  /** Recupera datos válidos y retira el listener al destruir la aplicación. */
  constructor() {
    try {
      this.state.set(readCart(localStorage.getItem(storageKey)));
    } catch {
      this.warn();
    }
    const sync = (event: StorageEvent): void => {
      if (event.storageArea === localStorage && (event.key === storageKey || event.key === null))
        this.state.set(readCart(event.newValue));
    };
    window.addEventListener('storage', sync);
    inject(DestroyRef).onDestroy(() => window.removeEventListener('storage', sync));
  }
  /** @param productId Publicación actual. @param available Disponibilidad visible, orientativa. @returns Mensaje accesible del resultado; no reserva inventario. */
  add(productId: string, available: number): string {
    const existing = this.items().find((i) => i.productId === productId);
    if (
      (!existing && this.items().length >= CHECKOUT_LIMITS.lines) ||
      (existing?.quantity ?? 0) >= Math.min(available, CHECKOUT_LIMITS.quantity)
    )
      return 'No puedes añadir más unidades de este producto.';
    this.save(
      existing
        ? this.items().map((i) => (i === existing ? { ...i, quantity: i.quantity + 1 } : i))
        : [...this.items(), { productId, quantity: 1 }],
    );
    return 'Añadido al carrito.';
  }
  /** @param productId Línea existente. @param quantity Cantidad entera 1–99; cero elimina. @returns Si el cambio era válido. */
  quantity(productId: string, quantity: number): boolean {
    if (!Number.isInteger(quantity) || quantity < 0 || quantity > CHECKOUT_LIMITS.quantity)
      return false;
    this.save(
      quantity === 0
        ? this.items().filter((i) => i.productId !== productId)
        : this.items().map((i) => (i.productId === productId ? { ...i, quantity } : i)),
    );
    return true;
  }
  /** Quita únicamente las cantidades confirmadas; conserva añadidos posteriores de otra pestaña. @param purchased Líneas que el servidor aceptó. */
  consume(purchased: CartItem[]): void {
    this.save(
      this.items().flatMap((i) => {
        const remaining =
          i.quantity - (purchased.find((p) => p.productId === i.productId)?.quantity ?? 0);
        return remaining > 0 ? [{ ...i, quantity: remaining }] : [];
      }),
    );
  }
  /** Mantiene la interfaz utilizable en memoria si el navegador bloquea la persistencia. */
  private save(items: CartItem[]): void {
    this.state.set(items);
    try {
      localStorage.setItem(storageKey, JSON.stringify(items));
    } catch {
      this.warn();
    }
  }
  private warn(): void {
    this.storageWarning.set(
      'El navegador no permite guardar el carrito. Se conservará solo durante esta visita.',
    );
  }
}
