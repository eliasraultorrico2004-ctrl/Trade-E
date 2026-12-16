/** Contratos de operación de fase 6. Separan lectura administrativa y subpedidos propios; nunca conceden perfiles desde un cuerpo del navegador. */
import type { FulfillmentStatus, PaymentStatus, Suborder } from './checkout.js';
import type { StoreSummary } from './index.js';

/** Registro público limitado a comprador. No admite role, tienda ni estado de cuenta. */
export interface RegisterRequest {
  name: string;
  email: string;
  password: string;
}
/** Página operativa acotada, con total estable dentro de una sentencia. */
export interface OperationPage<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}
/** Etiquetas comunes de seguimiento, sin duplicar traducciones en paneles y detalle del comprador. */
export const FULFILLMENT_LABELS: Record<FulfillmentStatus, string> = {
  awaiting_payment: 'Esperando pago',
  ready_to_prepare: 'Pendiente de preparación',
  preparing: 'En preparación',
  shipped: 'Enviado',
  ready_for_pickup: 'Listo para retirar',
  delivered: 'Entregado',
  picked_up: 'Retirado',
  cancelled: 'Cancelado',
};
/** Secuencias válidas tras pago aprobado; el servidor rechaza saltos y retrocesos. */
export const FULFILLMENT_PATHS: Record<'ship' | 'pickup', readonly FulfillmentStatus[]> = {
  ship: ['ready_to_prepare', 'preparing', 'shipped', 'delivered'],
  pickup: ['ready_to_prepare', 'preparing', 'ready_for_pickup', 'picked_up'],
};
/** Resumen propio sin identidad del comprador, importe general ni otras tiendas. */
export interface SellerSuborderSummary {
  id: string;
  orderId: string;
  createdAt: string;
  delivery: 'ship' | 'pickup';
  status: FulfillmentStatus;
  paymentStatus: PaymentStatus;
  totalCents: number;
  nextStatus: FulfillmentStatus | null;
}
/** Detalle de la única tienda autorizada, con contacto de entrega e instantáneas de sus artículos. */
export interface SellerSuborder extends Suborder {
  orderId: string;
  createdAt: string;
  paymentStatus: PaymentStatus;
  nextStatus: FulfillmentStatus | null;
}
/** Avance explícito desde el estado observado; repetir exactamente un avance es inocuo. */
export interface AdvanceSuborder {
  expectedStatus: FulfillmentStatus;
  nextStatus: FulfillmentStatus;
}
/** Tienda supervisada, con revisión para no sobrescribir una activación concurrente. */
export interface AdminStore extends StoreSummary {
  pickupPoint: string;
  active: boolean;
  version: number;
}
/** Publicación administrativa sin imágenes ni datos privados de cuenta. La retirada administrativa prevalece sobre published. */
export interface AdminProduct {
  id: string;
  name: string;
  storeId: string;
  storeName: string;
  priceCents: number;
  stock: number;
  reserved: number;
  published: boolean;
  moderated: boolean;
  version: number;
}
/** Activación/pausa optimista; ninguna operación administrativa cambia perfiles o inventario. */
export interface StoreActivation {
  active: boolean;
  expectedVersion: number;
}
/** Retirada reversible de la venta. Restaurar respeta published del vendedor y active de la tienda. */
export interface ProductModeration {
  moderated: boolean;
  expectedVersion: number;
}
