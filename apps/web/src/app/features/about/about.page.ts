/** Explica el carácter ficticio de Trade-E sin solicitar información personal ni datos de pago. */
import { ChangeDetectionStrategy, Component } from '@angular/core';

/** Página informativa independiente del catálogo y de los servicios de sesión. */
@Component({
  selector: 'app-about-page',
  template: `
    <section class="text-page">
      <p class="eyebrow">Una experiencia para explorar</p>
      <h1 tabindex="-1">Conoce la demostración</h1>
      <p>Trade-E reúne tiendas ficticias de accesorios tecnológicos y de escritorio en Bolivia.</p>
      <p>
        El prototipo permite explorar compras con varios vendedores, elegir entregas y resolver
        pagos de prueba. No realiza cobros ni entregas reales.
      </p>
      <p>
        Utiliza datos ficticios al recorrerlo. Los cambios del prototipo se pierden al recargar.
      </p>
      <a class="button" href="/diseno/prototipo.html">Abrir prototipo navegable</a>
    </section>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AboutPage {}
