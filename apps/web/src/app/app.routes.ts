/** Rutas implementadas: catálogo, edición de vendedor y compra con pago ficticio. Las guardas no sustituyen los permisos del servidor. */
import { Routes } from '@angular/router';
import { sellerGuard } from './core/seller.guard';
import { buyerGuard } from './core/buyer.guard';

/** Carga diferida de páginas para mantener independientes sus responsabilidades. */
export const routes: Routes = [
  {
    path: 'carrito',
    title: 'Carrito · Trade-E',
    loadComponent: () => import('./features/checkout/cart.page').then((m) => m.CartPage),
  },
  {
    path: 'compra',
    title: 'Entrega y revisión · Trade-E',
    canActivate: [buyerGuard],
    loadComponent: () => import('./features/checkout/checkout.page').then((m) => m.CheckoutPage),
  },
  {
    path: 'compras',
    title: 'Mis compras · Trade-E',
    canActivate: [buyerGuard],
    loadComponent: () => import('./features/checkout/orders.page').then((m) => m.OrdersPage),
  },
  {
    path: 'compras/:orderId',
    title: 'Detalle de compra · Trade-E',
    canActivate: [buyerGuard],
    loadComponent: () => import('./features/checkout/order.page').then((m) => m.OrderPage),
  },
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
