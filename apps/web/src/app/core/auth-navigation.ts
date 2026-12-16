/** Selección pura del retorno tras acceso/registro. Solo conserva rutas locales conocidas del perfil autenticado y descarta destinos externos. */
import { UserRole } from '@trade-e/contracts';
const uuid = '[a-f0-9-]{36}';
const paths: Record<UserRole, RegExp> = {
  buyer: new RegExp(`^/(?:compra|compras(?:/${uuid})?)(?:\\?[^#]*)?$`),
  seller: new RegExp(
    `^/vendedor/(?:productos(?:/(?:nuevo|${uuid}/editar))?|pedidos(?:/${uuid})?)(?:\\?[^#]*)?$`,
  ),
  admin: new RegExp(`^/administracion/(?:tiendas|productos|pedidos(?:/${uuid})?)(?:\\?[^#]*)?$`),
};
const defaults: Record<UserRole, string> = {
  buyer: '/catalogo',
  seller: '/vendedor/productos',
  admin: '/administracion/tiendas',
};
/** @param role Perfil obtenido de API. @param requested Ruta transitoria de una guarda. @returns Retorno interno permitido, aviso de perfil insuficiente o página inicial del perfil. */
export function authDestination(role: UserRole, requested: string | null): string {
  if (requested && paths[role].test(requested)) return requested;
  if (requested && Object.values(paths).some((pattern) => pattern.test(requested)))
    return '/sin-permiso';
  return defaults[role];
}
