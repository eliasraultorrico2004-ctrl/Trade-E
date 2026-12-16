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
        Los productos, precios y entregas forman parte de una demostración. No se realizan cobros ni
        entregas reales.
      </p>
      <p>
        Si accedes como vendedor, las publicaciones que guardas se conservan. Utiliza datos
        ficticios e imágenes de prueba.
      </p>
      <p>
        Como comprador puedes combinar tiendas, elegir entrega y probar un pago aprobado o
        rechazado. Las compras se conservan en Mis compras. Una compra pendiente reserva unidades
        hasta que resuelvas o canceles el pago.
      </p>
      <a class="button" href="/diseno/prototipo.html">Abrir prototipo navegable</a>
    </section>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AboutPage {}
