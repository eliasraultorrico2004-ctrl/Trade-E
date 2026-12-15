/** Arranca Angular con la configuración compartida; comunica fallos de inicio sin datos privados. */
import { bootstrapApplication } from '@angular/platform-browser';
import { AppComponent } from './app/app.component';
import { appConfig } from './app/app.config';

bootstrapApplication(AppComponent, appConfig).catch((error: unknown) => {
  console.error('No se pudo iniciar la interfaz de Trade-E.', error);
});
