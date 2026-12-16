/** Validación pura del almacenamiento local del carrito. No confía en JSON previo, pestañas externas ni cantidades fuera de los límites compartidos. */
import { CartItem, CHECKOUT_LIMITS } from '@trade-e/contracts';
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
/** @param raw JSON sin datos personales. @returns Líneas canónicas válidas o carrito vacío si el documento está dañado. */
export function readCart(raw: string | null): CartItem[] {
  try {
    const value: unknown = JSON.parse(raw ?? '[]');
    if (!Array.isArray(value) || value.length > CHECKOUT_LIMITS.lines) return [];
    const result: CartItem[] = [];
    for (const item of value) {
      if (
        !item ||
        typeof item.productId !== 'string' ||
        !uuid.test(item.productId) ||
        !Number.isInteger(item.quantity) ||
        item.quantity < 1 ||
        item.quantity > CHECKOUT_LIMITS.quantity
      )
        return [];
      const id = item.productId.toLowerCase();
      if (result.some((i) => i.productId === id)) return [];
      result.push({ productId: id, quantity: item.quantity });
    }
    return result;
  } catch {
    return [];
  }
}
