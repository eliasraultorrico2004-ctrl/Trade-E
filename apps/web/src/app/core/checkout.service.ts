/** Cliente HTTP de compra. No calcula precios autoritativos ni interpreta cookies; conserva solo una clave de recuperación en sessionStorage. */
import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import {
  CartItem,
  CartQuote,
  CreateOrder,
  OrderDetails,
  OrderList,
  PaymentDecision,
} from '@trade-e/contracts';
const pendingKey = 'trade-e:confirmation:v1';

/** Adapta los contratos de compra para las páginas de carrito, entrega y pago. */
@Injectable({ providedIn: 'root' })
export class CheckoutService {
  private readonly http = inject(HttpClient);
  private key: string | null = null;
  /** @param items Carrito sin importes. @returns Revisión pública; no reserva. */
  quote(items: CartItem[]): Observable<CartQuote> {
    return this.http.post<CartQuote>('/api/cart/quote', { items });
  }
  /** @param input Confirmación con huella y clave repetible. @returns Pedido reservado. */
  create(input: CreateOrder): Observable<OrderDetails> {
    return this.http.post<OrderDetails>('/api/orders', input);
  }
  /** @param id Pedido propio. @returns Detalle histórico y pago. */
  order(id: string): Observable<OrderDetails> {
    return this.http.get<OrderDetails>(`/api/orders/${id}`);
  }
  /** @param page Página desde uno. @returns Compras del usuario de la cookie. */
  orders(page: number): Observable<OrderList> {
    return this.http.get<OrderList>('/api/orders', { params: { page } });
  }
  /** @param key Clave de una confirmación cuya respuesta pudo perderse. @returns Pedido propio o 404 si todavía no existe. */
  recover(key: string): Observable<OrderDetails> {
    return this.http.get<OrderDetails>(`/api/orders/confirmation/${key}`);
  }
  /** @param id Pedido propio. @param decision Resultado definitivo de prueba. @returns Pedido actualizado; no hay cobro. */
  resolve(id: string, decision: PaymentDecision): Observable<OrderDetails> {
    return this.http.post<OrderDetails>(`/api/orders/${id}/payment`, { decision });
  }
  /** @returns Clave pendiente, sin generar otra; no contiene datos del comprador. */
  pending(): string | null {
    try {
      this.key ??= sessionStorage.getItem(pendingKey);
    } catch {
      /* NOTE: la memoria permite reintentar cuando el navegador bloquea almacenamiento. */
    }
    return this.key && /^[a-f0-9-]{36}$/.test(this.key) ? this.key : null;
  }
  /** @returns Clave estable hasta una respuesta definitiva; persiste antes de enviar para recuperar tras recarga. */
  confirmationKey(): string {
    this.key = this.pending() ?? crypto.randomUUID();
    try {
      sessionStorage.setItem(pendingKey, this.key);
    } catch {
      /* NOTE: no se persisten contactos ni el cuerpo de la petición. */
    }
    return this.key;
  }
  /** Olvida una confirmación respondida definitivamente; no altera pedidos del servidor. */
  finish(): void {
    this.key = null;
    try {
      sessionStorage.removeItem(pendingKey);
    } catch {
      /* Sin efecto fuera de esta visita. */
    }
  }
}
