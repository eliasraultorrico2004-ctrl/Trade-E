# Rediseño visual previo a fase 7

Estado: aplicado en la aplicación Angular después de completar fase 6, a petición del usuario. La referencia confirmada es [BTO Digital España](https://btodigital.es/), revisada visualmente en navegador: cabecera oscura, blanco/negro con azul eléctrico, tipografía geométrica, titulares amplios, luz ambiental y botones redondeados. La composición, los textos, el símbolo de Trade-E y las luces CSS son propios del proyecto.

Este cambio actualiza presentación y navegación de Trade-E. La validación ampliada de fase 7 continúa pendiente; el prototipo archivado de fase 2 conserva su apariencia inicial.

## Dirección y sistema visual

| Elemento         | Aplicación actual                                                                                                                        |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Marca            | Símbolo geométrico T, nombre Trade-E y favicon vectorial original.                                                                       |
| Negro de marca   | #07090F en cabecera, portada, sección de experiencia y pie.                                                                              |
| Azul de acción   | #1454F5 para acciones principales, estados activos y acentos.                                                                            |
| Texto de lectura | #111521; texto secundario #5D6679.                                                                                                       |
| Superficies      | Blanco con bordes #DFE4EE y fondos suaves #F0F4FC.                                                                                       |
| Tipografía       | Manrope variable servida localmente, base de 16 px; controles de entrada de 16 px. Fuentes de sistema alternativas y font-display: swap. |
| Composición      | Ancho máximo de 1320 px, márgenes adaptables, secciones amplias y jerarquía de titulares.                                                |
| Acciones         | Botones redondeados, foco visible y áreas principales de al menos 44 px.                                                                 |
| Movimiento       | Luces CSS suaves, transiciones cortas y desactivación mediante prefers-reduced-motion.                                                   |

La interfaz utiliza superficies de lectura claras de manera consistente, con regiones de marca oscuras. color-scheme se fija en light para conservar también la presentación legible de controles nativos; no se añade un selector de tema.

## Pantallas y responsabilidades

- La portada sustituye el bloque ilustrado inicial por una composición de texto centrado y luz azul dibujada con gradientes CSS. Los elementos decorativos no capturan clics ni forman parte del árbol accesible.
- Cuatro accesos por categoría llevan a filtros reales del catálogo: audio, periféricos, soportes y organización. Los iconos originales de navegación son decorativos; los enlaces conservan nombre textual.
- La selección de portada consulta cuatro publicaciones públicas con el orden inicial del catálogo. No representa productos más vendidos, reseñas, descuentos ni recomendaciones personales. Muestra su propia carga, error/reintento y ausencia de publicaciones, independientemente de la lectura de tiendas.
- Las tiendas y los conteos siguen obteniéndose de la API. No se fijan cantidades ficticias como métricas de ventas.
- La tarjeta compartida incorpora una etiqueta de categoría y diferencia el enlace de detalle del botón de añadir. Conserva precio, disponibilidad, tienda y la acción de carrito existentes. Las imágenes comerciales y las ilustraciones guardadas permanecen vinculadas a sus rutas originales.
- Catálogo, fichas, acceso/registro, carrito, entrega/pago y paneles utilizan la nueva tipografía, superficies, espaciados y controles compartidos. Los avisos de demostración y el significado de los estados se conservan visibles.
- El pie reúne una invitación al catálogo, enlaces reales y el recordatorio de productos, pagos y entregas ficticios.

## Navegación y adaptación

La cabecera permanece visible al desplazar la página. Hasta 1100 px, la navegación se convierte en un menú desplegable con botón Menú/Cerrar, aria-controls y aria-expanded. Los enlaces ocultos usan display:none y no reciben foco. Elegir un destino cierra el menú; Escape lo cierra y devuelve foco al botón. La activación de una ruta también limpia su apertura y conserva la restauración de foco del título.

La portada ocupa el ancho completo mediante una regla :has del contenedor main; cada sección recupera la misma retícula interior. El catálogo pasa de tres columnas a dos y una; la selección de inicio de cuatro a dos y una. Categorías usan cuatro o dos columnas. Formularios y paneles se apilan antes de perder espacio útil. El menú puede desplazarse verticalmente si sus enlaces de perfil superan el alto disponible.

## Archivos relevantes

| Archivo                                             | Propósito y relaciones                                                                                                               |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| apps/web/src/styles.css                             | Fuente única de tokens, tipografía, retículas, controles, estados, puntos de adaptación y movimiento reducido de toda la aplicación. |
| apps/web/src/app/app.component.html y .ts           | Cabecera/pie comunes, contador real del carrito y estado local del menú, junto con la sesión y el enfoque de títulos existentes.     |
| apps/web/src/app/features/home/home.page.html y .ts | Composición de portada, categorías, lectura independiente de selección y tiendas; libera suscripciones al abandonar la página.       |
| apps/web/src/app/shared/category-icon.component.ts  | Iconos de navegación vectoriales originales, sin editar imágenes persistidas de los productos.                                       |
| apps/web/src/app/shared/product-card.component.ts   | Tarjeta pública reutilizada por portada, catálogo y tienda, con categoría/detalle y carrito compartidos.                             |
| apps/web/src/index.html                             | Color del navegador, favicon y precarga de la fuente local.                                                                          |
| apps/web/public/favicon.svg                         | Símbolo de la pestaña, sin dependencia de servicios externos.                                                                        |
| apps/web/public/assets/fonts/                       | Binario Manrope original, licencia intacta y documento de procedencia con SHA-256.                                                   |

La fuente procede del [repositorio oficial de Google Fonts](https://github.com/google/fonts/tree/main/ofl/manrope); la licencia se distribuye junto al binario. La aplicación no necesita solicitudes a servicios de fuentes, bibliotecas de iconos o scripts de animación externos. No se añaden paquetes npm, endpoints, migraciones o escrituras de catálogo como parte del rediseño.

## Verificación y límites

Se ejecutaron compilación de contratos/API/Angular de producción, análisis estático/tipos y formato. La suite existente de 68 pruebas continúa pasando. No se añadieron pruebas que repitan reglas CSS; la presentación y la navegación se verificaron en navegador.

Recorridos revisados: portada, accesos por categoría, selección pública, añadir/quitar en carrito, cierre de menú con Escape y retorno de foco, acceso, entrega, resumen y pago ficticio aprobado, productos y detalle de subpedido del vendedor, tiendas/publicaciones administrativas y supervisión de pedido. Las vistas revisadas a 320 px no presentan desbordamiento horizontal; se revisaron también paneles administrativos a 768 px y la portada de escritorio. No aparecieron errores de consola durante el recorrido.

La revisión privada utilizó cuentas, tienda, publicación y pedido temporales propios, eliminados al terminar. La base conserva las cinco cuentas, tres tiendas y dieciocho productos de referencia. El carrito del navegador de prueba se vació y la sesión temporal se cerró.

Esta revisión utiliza tamaños de navegador, no dispositivos físicos. No constituye una auditoría completa de accesibilidad, de rendimiento o de todos los estados de error; esos trabajos siguen dentro de fase 7. La preferencia de movimiento reducido está implementada en CSS; no se modificaron las preferencias del sistema del usuario para probarla.
