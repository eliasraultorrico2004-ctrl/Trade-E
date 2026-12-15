/** Rutas efectivamente implementadas; las rutas comerciales de la fase 2 se añadirán por funcionalidad. */
import { Routes } from '@angular/router';

/** Carga diferida de páginas para mantener independientes sus responsabilidades. */
export const routes: Routes = [
  {
    path: '',
    title: 'Trade-E · Tu espacio, a tu manera',
    loadComponent: () => import('./features/home/home.page').then((module) => module.HomePage),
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
