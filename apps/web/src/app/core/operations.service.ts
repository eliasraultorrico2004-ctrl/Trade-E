/** Cliente HTTP operativo. Separa endpoints administrativos y de vendedor; sus formularios nunca eligen identidad o tienda propietaria. */
import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import {
  AdminProduct,
  AdminStore,
  AdvanceSuborder,
  FulfillmentStatus,
  OperationPage,
  OrderDetails,
  OrderList,
  ProductModeration,
  SellerSuborder,
  SellerSuborderSummary,
  StoreActivation,
} from '@trade-e/contracts';

/** Adaptador tipado para paneles de operación y lectura de pedidos generales. La API verifica todos los permisos. */
@Injectable({ providedIn: 'root' })
export class OperationsService {
  private readonly http = inject(HttpClient);
  /** @param page Página desde uno. @param status Preparación opcional. @returns Subpedidos propios sin otras tiendas. */
  suborders(
    page: number,
    status?: FulfillmentStatus,
  ): Observable<OperationPage<SellerSuborderSummary>> {
    let params = new HttpParams().set('page', page);
    if (status) params = params.set('status', status);
    return this.http.get<OperationPage<SellerSuborderSummary>>('/api/seller/suborders', { params });
  }
  /** @param id Subpedido propio. @returns Artículos y entrega de la tienda autenticada. */
  suborder(id: string): Observable<SellerSuborder> {
    return this.http.get<SellerSuborder>(`/api/seller/suborders/${id}`);
  }
  /** @param id Subpedido propio. @param input Paso observado y destino inmediato. @returns Estado confirmado por servidor. */
  advance(id: string, input: AdvanceSuborder): Observable<SellerSuborder> {
    return this.http.patch<SellerSuborder>(`/api/seller/suborders/${id}/status`, input);
  }
  /** @param page Página administrativa. @returns Tiendas sin datos de cuentas. */
  stores(page: number): Observable<OperationPage<AdminStore>> {
    return this.http.get<OperationPage<AdminStore>>('/api/admin/stores', { params: { page } });
  }
  /** @param id Tienda. @param input Estado/revisión. @returns Tienda actualizada. */
  activate(id: string, input: StoreActivation): Observable<AdminStore> {
    return this.http.patch<AdminStore>(`/api/admin/stores/${id}/activation`, input);
  }
  /** @param page Página. @param q Búsqueda literal. @param store Tienda opcional. @returns Publicaciones administrativas. */
  products(page: number, q: string, store?: string): Observable<OperationPage<AdminProduct>> {
    let params = new HttpParams().set('page', page).set('q', q);
    if (store) params = params.set('store', store);
    return this.http.get<OperationPage<AdminProduct>>('/api/admin/products', { params });
  }
  /** @param id Publicación. @param input Retirada y revisión. @returns Publicación moderada sin tocar inventario. */
  moderate(id: string, input: ProductModeration): Observable<AdminProduct> {
    return this.http.patch<AdminProduct>(`/api/admin/products/${id}/moderation`, input);
  }
  /** @param page Página de supervisión. @returns Resúmenes de todos los compradores, sin contactos. */
  orders(page: number): Observable<OrderList> {
    return this.http.get<OrderList>('/api/admin/orders', { params: { page } });
  }
  /** @param id Pedido general. @returns Lectura administrativa; no ofrece pago en nombre del comprador. */
  order(id: string): Observable<OrderDetails> {
    return this.http.get<OrderDetails>(`/api/admin/orders/${id}`);
  }
}
