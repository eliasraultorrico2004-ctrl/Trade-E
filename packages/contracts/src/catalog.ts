/** Contratos de catálogo, edición e imágenes. Los importes se transportan en centavos; la API conserva la autoridad de validación y permisos. */
import type { StoreSummary } from './index.js';

/** Límites propios de la demostración, compartidos con formularios y validadores. */
export const CATALOG_LIMITS = {
  name: 140,
  description: 2000,
  priceCents: 100_000_000,
  stock: 1_000_000,
  imageBytes: 2 * 1024 * 1024,
  pageSize: 9,
  maxPageSize: 30,
} as const;

/** Ilustraciones locales permitidas; no se admiten URLs externas controladas por un vendedor. */
export const PRODUCT_ILLUSTRATIONS = [
  '/assets/products/audio.svg',
  '/assets/products/perifericos.svg',
  '/assets/products/soportes.svg',
  '/assets/products/organizacion.svg',
] as const;

/** Categoría compartida, administrada mediante la carga inicial. */
export interface CategorySummary {
  id: string;
  name: string;
}

/** Ficha pública sin datos de cuenta ni campos de administración de inventario. */
export interface CatalogProduct {
  id: string;
  name: string;
  description: string;
  imagePath: string;
  priceCents: number;
  available: number;
  category: CategorySummary;
  store: StoreSummary;
}

/** Publicación propia con las unidades físicas y reservadas y su revisión de edición. */
export interface SellerProduct extends CatalogProduct {
  stock: number;
  reserved: number;
  published: boolean;
  moderated: boolean;
  version: number;
}

/** Página acotada con conteo total, independiente de la cantidad devuelta. */
export interface ProductPage<T = CatalogProduct> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

/** Criterios enviados en la URL; la API interpreta números sin aceptar coerciones ambiguas. */
export interface CatalogQuery {
  q?: string;
  category?: string;
  store?: string;
  minPriceCents?: string;
  maxPriceCents?: string;
  sort?: 'default' | 'price-asc' | 'price-desc';
  page?: string;
  pageSize?: string;
}

/** Opciones necesarias para los filtros públicos y el formulario del vendedor. */
export interface CatalogOptions {
  categories: CategorySummary[];
  stores: StoreSummary[];
}

/** Datos públicos de una tienda activa, incluido su punto ficticio de retiro. */
export interface StoreDetails extends StoreSummary {
  pickupPoint: string;
  productCount: number;
}

/** Estado operativo de la tienda propia; una pausa no impide editar sus publicaciones. */
export interface SellerStore extends StoreSummary {
  active: boolean;
}

/** Listado paginado propio y contexto obtenido de la sesión, no de un selector de tienda. */
export interface SellerCatalog extends ProductPage<SellerProduct> {
  store: SellerStore;
}

/** Campos editables de una publicación; tienda, reservas y versión inicial no son elegibles por el cliente. */
export interface ProductWrite {
  name: string;
  description: string;
  categoryId: string;
  imagePath: string;
  priceCents: number;
  stock: number;
  published: boolean;
}

/** Revisión esperada para evitar que una pestaña antigua sobrescriba otra edición. */
export interface ProductUpdate extends ProductWrite {
  expectedVersion: number;
}

/** Imagen raster enviada como JSON para conservar la protección de origen y los límites de carga. */
export interface ImageUpload {
  contentType: 'image/png' | 'image/jpeg' | 'image/webp';
  base64: string;
}

/** Referencia de imagen persistida sin incorporar su contenido a las fichas del catálogo. */
export interface ImageReference {
  imagePath: string;
}
