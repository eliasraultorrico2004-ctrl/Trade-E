/**
 * Contratos públicos compartidos por Angular y la API de Trade-E.
 * Contiene únicamente datos transportables; nunca incluye hashes ni secretos.
 * Las validaciones de entrada y los permisos siguen siendo responsabilidad de la API.
 */

export * from './catalog.js';
export * from './checkout.js';
export * from './operations.js';

/** Perfiles admitidos; el servidor obtiene el valor desde la sesión persistida. */
export type UserRole = 'buyer' | 'seller' | 'admin';

/** Identidad pública de una sesión; storeId solo existe para el perfil vendedor. */
export interface SessionUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  storeId: string | null;
}

/** Datos de acceso; no deben registrarse en logs ni conservarse en el navegador. */
export interface LoginRequest {
  email: string;
  password: string;
}

/** Respuesta de acceso o consulta de sesión, sin exponer el token de la cookie. */
export interface SessionResponse {
  user: SessionUser;
}

/** Tienda pública de la portada; no expone la cuenta interna del vendedor. */
export interface StoreSummary {
  id: string;
  name: string;
  city: string;
}

/** Información inicial del modo demostración y sus tiendas activas. */
export interface PlatformInfo {
  name: 'Trade-E';
  country: 'BO';
  currency: 'BOB';
  demoMode: true;
  stores: StoreSummary[];
  productCount: number;
}

/** Error público uniforme; los detalles de infraestructura quedan en el servidor. */
export interface ApiError {
  code: string;
  message: string;
}
