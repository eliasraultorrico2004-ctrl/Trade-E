/** Contratos de carrito, entrega, pedidos y pago ficticio. Todos los importes son enteros en centavos BOB; la API vuelve a calcularlos al reservar. */
export const CHECKOUT_LIMITS = { lines: 50, quantity: 99, totalCents: 1_000_000_000 } as const;
export const DELIVERY_CITIES = ['La Paz', 'Cochabamba', 'Santa Cruz de la Sierra'] as const;
export const SHIPPING_FEE_CENTS = 1500;

/** Único contenido persistido del carrito del navegador: referencias y cantidades, sin precios ni datos personales. */
export interface CartItem {
  productId: string;
  quantity: number;
}
/** Línea pública recalculada; available no representa una reserva. */
export interface QuotedItem extends CartItem {
  name: string;
  priceCents: number;
  available: number;
}
/** Agrupación de compra y punto de retiro obtenidos de una tienda activa. */
export interface QuotedStore {
  storeId: string;
  name: string;
  pickupPoint: string;
  items: QuotedItem[];
  subtotalCents: number;
}
/** Revisión pública. La huella detecta cambios en nombres, precios y puntos de retiro; no autoriza ni fija precios. */
export interface CartQuote {
  stores: QuotedStore[];
  unavailable: string[];
  fingerprint: string;
  subtotalCents: number;
}
/** Entrega por tienda. Los campos de envío deben estar vacíos para retiro y completos para envío. */
export interface DeliveryChoice {
  storeId: string;
  method: 'ship' | 'pickup';
  contactName: string;
  contactPhone: string;
  city: string;
  address: string;
}
/** Petición repetible de confirmación: la misma clave y contenido recuperan el pedido, sin reservar dos veces. */
export interface CreateOrder {
  idempotencyKey: string;
  items: CartItem[];
  fingerprint: string;
  deliveries: DeliveryChoice[];
}
/** Estados finales incompatibles entre sí; pending solo se crea en el servidor. */
export type PaymentStatus = 'pending' | 'approved' | 'rejected' | 'cancelled';
export type PaymentDecision = Exclude<PaymentStatus, 'pending'>;
/** Estados del subpedido; los avances de preparación se implementan en una fase posterior. */
export type FulfillmentStatus =
  | 'awaiting_payment'
  | 'ready_to_prepare'
  | 'preparing'
  | 'shipped'
  | 'ready_for_pickup'
  | 'delivered'
  | 'picked_up'
  | 'cancelled';
/** Copia histórica de un artículo, independiente de la publicación actual. */
export interface OrderItem {
  productId: string;
  name: string;
  priceCents: number;
  quantity: number;
  totalCents: number;
}
/** Parte histórica por tienda; nunca expone otros pedidos o cuentas del vendedor. */
export interface Suborder {
  id: string;
  storeId: string;
  storeName: string;
  delivery: 'ship' | 'pickup';
  status: FulfillmentStatus;
  contactName: string;
  contactPhone: string | null;
  city: string | null;
  address: string | null;
  pickupPoint: string | null;
  subtotalCents: number;
  deliveryFeeCents: number;
  totalCents: number;
  items: OrderItem[];
}
/** Resumen privado del comprador, sin datos de contacto para reducir exposición en listados. */
export interface OrderSummary {
  id: string;
  createdAt: string;
  totalCents: number;
  paymentStatus: PaymentStatus;
  status: string;
}
/** Detalle privado con pago único y subpedidos; la divisa siempre es BOB. */
export interface OrderDetails extends OrderSummary {
  currency: 'BOB';
  resolvedAt: string | null;
  suborders: Suborder[];
}
/** Página privada de veinte compras, ordenada por fecha e identificador. */
export interface OrderList {
  items: OrderSummary[];
  nextPage: number | null;
}
