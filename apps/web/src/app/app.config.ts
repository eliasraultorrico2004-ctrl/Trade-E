/** Proveedores raíz: navegación y HTTP de mismo origen. No se habilitan conexiones directas a PostgreSQL. */
import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { provideRouter, withInMemoryScrolling } from '@angular/router';
import { registerLocaleData } from '@angular/common';
import localeBo from '@angular/common/locales/es-BO';
import { LOCALE_ID } from '@angular/core';
import { routes } from './app.routes';

/** Configuración de la aplicación sin módulos globales de negocio ni almacenes de estado adicionales. */
export const appConfig: ApplicationConfig = {
  providers: [
    { provide: LOCALE_ID, useValue: 'es-BO' },
    provideBrowserGlobalErrorListeners(),
    provideHttpClient(),
    provideRouter(routes, withInMemoryScrolling({ scrollPositionRestoration: 'enabled' })),
  ],
};

// La moneda se formatea para Bolivia sin descargar recursos de idioma en tiempo de ejecución.
registerLocaleData(localeBo);
