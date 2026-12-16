/** Comunicación tipada con el catálogo y el panel propio. Todas las rutas son de mismo origen y el navegador gestiona la cookie HttpOnly. */
import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import {
  CatalogOptions,
  CatalogProduct,
  CatalogQuery,
  ImageReference,
  ImageUpload,
  ProductPage,
  ProductUpdate,
  ProductWrite,
  SellerCatalog,
  SellerProduct,
  StoreDetails,
  StoreSummary,
} from '@trade-e/contracts';

/** Servicio HTTP sin inventario local; cada lectura y edición se resuelve en el servidor. */
@Injectable({ providedIn: 'root' })
export class CatalogService {
  private readonly http = inject(HttpClient);
  /** @returns Categorías y tiendas activas para filtros y formularios. */
  options(): Observable<CatalogOptions> {
    return this.http.get<CatalogOptions>('/api/catalog/options');
  }
  /**
   * @param query Criterios serializables de URL.
   * @returns Página pública filtrada.
   */
  products(query: CatalogQuery): Observable<ProductPage> {
    return this.http.get<ProductPage>('/api/products', { params: this.params(query) });
  }
  /**
   * @param id Publicación pública.
   * @returns Ficha visible o error 404.
   */
  product(id: string): Observable<CatalogProduct> {
    return this.http.get<CatalogProduct>(`/api/products/${id}`);
  }
  /** @returns Tiendas activas sin identidades de sus vendedores. */
  stores(): Observable<{ items: StoreSummary[] }> {
    return this.http.get<{ items: StoreSummary[] }>('/api/stores');
  }
  /**
   * @param id Tienda pública.
   * @returns Información y punto ficticio de retiro.
   */
  store(id: string): Observable<StoreDetails> {
    return this.http.get<StoreDetails>(`/api/stores/${id}`);
  }
  /**
   * @param query Filtros propios sin selector de propietario.
   * @returns Publicaciones de la tienda de sesión.
   */
  sellerProducts(query: CatalogQuery): Observable<SellerCatalog> {
    return this.http.get<SellerCatalog>('/api/seller/products', { params: this.params(query) });
  }
  /**
   * @param id Publicación propia.
   * @returns Campos editables y revisión vigente.
   */
  sellerProduct(id: string): Observable<SellerProduct> {
    return this.http.get<SellerProduct>(`/api/seller/products/${id}`);
  }
  /**
   * @param input Campos editables sin identificador de tienda.
   * @returns Publicación creada.
   */
  create(input: ProductWrite): Observable<SellerProduct> {
    return this.http.post<SellerProduct>('/api/seller/products', input);
  }
  /**
   * @param id Publicación propia.
   * @param input Campos y revisión esperada.
   * @returns Publicación actualizada o conflicto 409.
   */
  update(id: string, input: ProductUpdate): Observable<SellerProduct> {
    return this.http.put<SellerProduct>(`/api/seller/products/${id}`, input);
  }
  /**
   * @param input Imagen raster acotada, convertida a base64 por el formulario.
   * @returns Referencia interna persistida.
   */
  upload(input: ImageUpload): Observable<ImageReference> {
    return this.http.post<ImageReference>('/api/seller/images', input);
  }
  /**
   * @param query Filtros sin valores vacíos.
   * @returns Parámetros codificados por HttpClient.
   */
  private params(query: CatalogQuery): HttpParams {
    let params = new HttpParams();
    for (const [key, value] of Object.entries(query))
      if (value !== undefined && value !== '') params = params.set(key, value);
    return params;
  }
}
