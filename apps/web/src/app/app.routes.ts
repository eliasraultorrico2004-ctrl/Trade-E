/** Rutas efectivamente implementadas; las rutas comerciales de la fase 2 se añadirán por funcionalidad. */
import { Routes } from '@angular/router';
import { sellerGuard } from './core/seller.guard';

/** Carga diferida de páginas para mantener independientes sus responsabilidades. */
export const routes: Routes = [
  {
    path: '',
    title: 'Trade-E · Tu espacio, a tu manera',
    loadComponent: () => import('./features/home/home.page').then((module) => module.HomePage),
  },
  {
    path: 'catalogo',
    title: 'Catálogo · Trade-E',
    loadComponent: () =>
      import('./features/catalog/catalog.page').then((module) => module.CatalogPage),
  },
  {
    path: 'productos/:productId',
    title: 'Producto · Trade-E',
    loadComponent: () =>
      import('./features/catalog/product.page').then((module) => module.ProductPage),
  },
  {
    path: 'tiendas',
    title: 'Tiendas · Trade-E',
    loadComponent: () =>
      import('./features/catalog/stores.page').then((module) => module.StoresPage),
  },
  {
    path: 'tiendas/:storeId',
    title: 'Tienda · Trade-E',
    loadComponent: () =>
      import('./features/catalog/catalog.page').then((module) => module.CatalogPage),
  },
  {
    path: 'acceso',
    title: 'Acceso · Trade-E',
    loadComponent: () => import('./features/auth/login.page').then((module) => module.LoginPage),
  },
  {
    path: 'sin-permiso',
    title: 'Acceso limitado · Trade-E',
    loadComponent: () =>
      import('./features/auth/forbidden.page').then((module) => module.ForbiddenPage),
  },
  {
    path: 'vendedor/productos/nuevo',
    title: 'Nuevo producto · Trade-E',
    canActivate: [sellerGuard],
    loadComponent: () =>
      import('./features/seller/product-editor.page').then((module) => module.ProductEditorPage),
  },
  {
    path: 'vendedor/productos/:productId/editar',
    title: 'Editar producto · Trade-E',
    canActivate: [sellerGuard],
    loadComponent: () =>
      import('./features/seller/product-editor.page').then((module) => module.ProductEditorPage),
  },
  {
    path: 'vendedor/productos',
    title: 'Mis productos · Trade-E',
    canActivate: [sellerGuard],
    loadComponent: () =>
      import('./features/seller/products.page').then((module) => module.SellerProductsPage),
  },
  {
    path: 'demostracion',
    title: 'La demostración · Trade-E',
    loadComponent: () => import('./features/about/about.page').then((module) => module.AboutPage),
  },
  {
    path: '**',
    title: 'Página no encontrada · Trade-E',
    loadComponent: () =>
      import('./features/not-found/not-found.page').then((module) => module.NotFoundPage),
  },
];
