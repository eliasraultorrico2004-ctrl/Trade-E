/** Reglas puras de compra: normalización para idempotencia y validación de entrega. Los contratos HTTP acotan primero tipos y longitudes. */
import { createHash } from 'node:crypto';
import {
  CartItem,
  CreateOrder,
  DELIVERY_CITIES,
  FulfillmentStatus,
  PaymentStatus,
} from '@trade-e/contracts';
import { ApiFailure } from '../../core/failure.js';

/** @param value Datos transportables normalizados. @returns Huella determinista; no es una firma de autorización. */
export function fingerprint(value: unknown): string {
  return createHash('sha256').update(JSON.stringify(value)).digest('hex');
}

/** @param items Líneas validadas por esquema. @returns Copia ordenada sin duplicados. @throws 400 si se repite un producto. */
export function normalizeItems(items: CartItem[]): CartItem[] {
  const sorted = items
    .map((i) => ({ productId: i.productId.toLowerCase(), quantity: i.quantity }))
    .sort((a, b) => a.productId.localeCompare(b.productId));
  if (new Set(sorted.map((i) => i.productId)).size !== sorted.length)
    throw new ApiFailure(400, 'DUPLICATE_ITEM', 'Cada producto debe aparecer una sola vez.');
  return sorted;
}

/**
 * Normaliza espacios y orden para que repetir el mismo contenido recupere la compra.
 * @param input Confirmación ya validada estructuralmente.
 * @returns Datos canónicos; no contiene importes elegidos por el cliente.
 * @throws 400 por contacto vacío, teléfono inválido, campos incompatibles o tiendas duplicadas.
 */
export function normalizeOrder(input: CreateOrder): CreateOrder {
  const deliveries = input.deliveries
    .map((d) => ({
      storeId: d.storeId.toLowerCase(),
      method: d.method,
      contactName: d.contactName.trim(),
      contactPhone: d.contactPhone.trim(),
      city: d.city.trim(),
      address: d.address.trim(),
    }))
    .sort((a, b) => a.storeId.localeCompare(b.storeId));
  for (const d of deliveries) {
    if (
      !d.contactName ||
      (d.method === 'ship' &&
        (!/^[+]?[0-9 ()-]{7,20}$/.test(d.contactPhone) ||
          !d.address ||
          !(DELIVERY_CITIES as readonly string[]).includes(d.city))) ||
      (d.method === 'pickup' && (d.contactPhone || d.city || d.address))
    ) {
      throw new ApiFailure(
        400,
        'INVALID_DELIVERY',
        'Revisa el contacto y los datos de entrega de cada tienda.',
      );
    }
  }
  if (new Set(deliveries.map((d) => d.storeId)).size !== deliveries.length)
    throw new ApiFailure(400, 'DUPLICATE_STORE', 'Selecciona una entrega por tienda.');
  return {
    idempotencyKey: input.idempotencyKey.toLowerCase(),
    items: normalizeItems(input.items),
    fingerprint: input.fingerprint,
    deliveries,
  };
}

/** @param payment Pago persistido. @param states Estados de los subpedidos. @returns Estado general derivado, sin almacenar una segunda fuente de verdad. */
export function orderStatus(payment: PaymentStatus, states: FulfillmentStatus[]): string {
  if (payment === 'pending') return 'Pendiente de pago';
  if (payment !== 'approved') return 'Cancelado';
  const completed = states.filter((s) => s === 'delivered' || s === 'picked_up').length;
  if (completed === states.length && states.length) return 'Completado';
  if (completed) return 'Entrega parcial';
  return states.every((s) => s === 'ready_to_prepare') ? 'Pendiente de preparación' : 'En proceso';
}
