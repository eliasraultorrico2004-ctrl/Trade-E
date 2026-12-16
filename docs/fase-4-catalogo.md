# Fase 4: catálogo y publicaciones por vendedor

Estado: implementada sobre Angular, API y PostgreSQL. El carrito, la reserva de compras y la resolución de pagos corresponden a la fase 5.

Este documento conserva la validación al cierre de fase 4. Las compras incorporadas después se describen en [fase 5](fase-5-compra.md); el estado actual está en el README.

## Funciones disponibles

| Requisito     | Resultado                                                                                                                                            |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| RF-01         | Catálogo público y tiendas activas conectados a PostgreSQL.                                                                                          |
| RF-02         | Búsqueda por nombre sin distinguir tildes o mayúsculas; filtros de categoría, tienda y precio; orden por precio y paginación.                        |
| RF-03         | Ficha de producto con imagen, descripción, importe, disponibilidad y vendedor; catálogo individual de tienda y punto ficticio de retiro.             |
| RF-10         | Panel propio para crear y editar publicaciones, cambiar existencias, cargar una imagen principal y publicar o retirar de la venta.                   |
| Base de RF-05 | Acceso y cierre de sesión Angular conectados a las sesiones existentes para poder operar el panel. El registro público sigue pendiente de la fase 6. |

El acceso se adelantó porque el panel requiere una sesión real de vendedor. No se incluye un selector de rol ni un cambio de tienda en el navegador.

## Navegación implementada

- /catalogo: catálogo y filtros persistidos en parámetros de URL.
- /productos/:productId: ficha pública.
- /tiendas: tiendas activas.
- /tiendas/:storeId: detalle y catálogo fijo de una tienda.
- /acceso: acceso de cuentas precargadas.
- /sin-permiso: recuperación de navegación para perfiles insuficientes.
- /vendedor/productos: listado privado paginado y búsqueda de publicaciones.
- /vendedor/productos/nuevo: alta propia.
- /vendedor/productos/:productId/editar: edición y revisión actual.

Una sesión ausente redirige al acceso conservando la dirección del panel. La API vuelve a comprobar el perfil y la tienda en todas las rutas privadas; el guarda de Angular solo organiza la navegación.

## Lectura pública y filtros

La búsqueda usa [unaccent de PostgreSQL](https://www.postgresql.org/docs/17/unaccent.html) y comparación de texto literal normalizado. Por ejemplo, AUDIFONOS encuentra Audífonos. Los caracteres de búsqueda no se convierten en SQL ni en comodines.

Todos los valores recibidos son parámetros SQL. El orden se elige entre tres opciones cerradas y utiliza el identificador como desempate. El conteo y la página se obtienen en una misma sentencia para evitar resultados contradictorios entre dos lecturas.

La página inicial contiene nueve productos; el máximo por petición es treinta. Una página fuera del rango conserva el total y devuelve una lista vacía; la interfaz ofrece volver a la primera página. La URL permite compartir filtros y recuperar búsquedas con el historial del navegador.

Las publicaciones retiradas y las tiendas pausadas se excluyen tanto de listados como de fichas públicas. Un producto agotado conserva su ficha y muestra disponibilidad cero.

## Edición e inventario

- La tienda procede de la sesión, nunca del cuerpo o de una cabecera elegida por el cliente.
- La lectura y escritura privada filtran por producto y tienda. Un recurso ajeno recibe el mismo 404 que un recurso inexistente.
- El nombre y la descripción se normalizan eliminando espacios exteriores; no se admite contenido vacío.
- Límites de esta demostración: nombre de 140 caracteres, descripción de 2000, precio entre 1 y 100000000 centavos y existencias enteras entre 0 y 1000000. Son límites técnicos del proyecto.
- La interfaz interpreta coma o punto decimal con hasta dos cifras y sin separadores de miles; la API recibe únicamente centavos enteros.
- La revisión version se incrementa al guardar. expectedVersion es obligatorio al actualizar; si otra edición ya cambió el producto, se devuelve 409 y se conserva el formulario para que el usuario decida recargarlo.
- El UPDATE compara además las reservas actuales con el stock solicitado. No puede guardarse un stock inferior a las unidades reservadas, aunque cambien después de abrir el formulario.
- Las escrituras utilizan una transacción corta y no cambian referencias de pedidos históricos. Retirar una publicación actualiza published; no ejecuta DELETE.

Las futuras operaciones de compra deberán incrementar version cuando modifiquen existencias o reservas para invalidar formularios antiguos. Las transacciones de compra y las pruebas de la última unidad se implementarán en la fase 5.

## Imagen principal

El formulario permite elegir una de cuatro ilustraciones locales o cargar PNG, JPEG o WebP de hasta 2 MiB. La selección se lee mediante FileReader y se envía como JSON base64 al endpoint protegido de imágenes. El servidor comprueba tamaño, codificación y firma del tipo; no acepta SVG cargados ni URLs externas.

Para el volumen de la demostración, los bytes se conservan en la tabla media_assets de PostgreSQL. Su huella SHA-256 permite reutilizar una imagen idéntica de la misma tienda. Esta decisión evita introducir un proveedor externo de almacenamiento durante esta fase.

Una imagen no vinculada o de una publicación retirada solo puede consultarla su vendedor. Pasa a ser pública cuando está vinculada a una publicación visible de una tienda activa. Referenciar una imagen de otra tienda se rechaza, aunque su ruta sea conocida.

Las imágenes no se redimensionan ni se analizan con un decodificador completo en el servidor: se verifican sus cabeceras y el navegador las decodifica. Las tarjetas y la ficha pública presentan una ilustración de respaldo si falla esa carga. Los archivos subidos y no guardados en una publicación permanecen como borradores; la limpieza operativa se definirá posteriormente. No se incluyen galerías ni variantes, de acuerdo con el alcance inicial.

## Código y responsabilidades

| Área                      | Archivos principales                                        |
| ------------------------- | ----------------------------------------------------------- |
| Contratos y límites       | packages/contracts/src/catalog.ts.                          |
| SQL parametrizado         | apps/api/src/modules/catalog/catalog.repository.ts.         |
| Validaciones y medios     | apps/api/src/modules/catalog/catalog.service.ts.            |
| Contratos HTTP y permisos | apps/api/src/modules/catalog/catalog.routes.ts.             |
| Navegación y sesión       | apps/web/src/app/core/session.service.ts y seller.guard.ts. |
| Catálogo y fichas         | apps/web/src/app/features/catalog/.                         |
| Panel y editor            | apps/web/src/app/features/seller/.                          |
| Conversión monetaria      | apps/web/src/app/shared/money.ts.                           |
| Base de datos             | database/migrations/003_catalog.sql.                        |

Las lecturas reactivas usan switchMap para descartar respuestas de búsquedas anteriores, y las suscripciones se liberan con la destrucción del componente. Las señales representan carga, resultado y errores sin duplicar inventario en el navegador. Los formularios reactivos gestionan controles, errores y estados de envío.

## Preparación y uso

Si el proyecto ya está preparado, aplicar la nueva migración antes de arrancar:

```powershell
node scripts/trade-e.mjs db:start
node scripts/trade-e.mjs db:migrate
node scripts/trade-e.mjs dev
```

Para una instalación nueva, setup ya aplica las tres migraciones y carga los datos iniciales. Las contraseñas siguen siendo privadas en .env; no se modifican al actualizar el catálogo.

Abrir http://localhost:4200/catalogo para explorar. Para gestionar productos, acceder con vendedor1@trade-e.example, vendedor2@trade-e.example o vendedor3@trade-e.example y la contraseña local de demostración. El comprador y el administrador no obtienen permisos de edición de vendedor.

## Verificación realizada

- Veintiocho pruebas correctas: integración de la base, catálogo, imágenes y conversión monetaria.
- Aislamiento entre tiendas, rechazo de perfiles insuficientes y de campos de propiedad/reservas inyectados.
- Precio persistido, retirada y republicación; una tienda pausada conserva la gestión propia y desaparece del catálogo público.
- Dos actualizaciones simultáneas de la misma revisión: una responde 200 y la otra 409.
- Stock inferior a las reservas rechazado sin modificar existencias.
- Imágenes persistidas, deduplicación propia, borradores privados, referencia ajena rechazada y contenido incompatible rechazado.
- Revisión real en navegador: búsqueda, ficha, navegación a tienda y acceso anónimo protegido.
- Revisión de catálogo, ficha y editor con ancho de 320 px, y catálogo de tienda a 768 px: sin desbordamiento horizontal en las vistas revisadas.
- Cuenta y tienda temporales en navegador: acceso, creación, edición de precio con coma y stock, carga y decodificación de PNG, retirada, republicación y cierre de sesión. Sus datos se limpiaron después.
- Sin errores de consola durante los recorridos revisados.

Estas comprobaciones no constituyen una auditoría completa de accesibilidad ni verifican compra o pago Angular, que aún no se implementan. La validación visual se realizó mediante navegador de escritorio con tamaños de viewport de referencia, no en dispositivos físicos.

## Cierre

- [x] Catálogo, búsqueda, filtros, orden y paginación.
- [x] Fichas de producto y tienda con datos persistidos.
- [x] Acceso necesario para gestionar publicaciones propias.
- [x] Alta, edición, publicación y retirada reversible.
- [x] Imagen principal y vista previa con permisos y límites.
- [x] Protección de inventario reservado y edición simultánea.
- [x] Migración, contratos, documentación y pruebas actualizados.

El siguiente trabajo es la fase 5: carrito, entregas por tienda, pedidos y subpedidos, reservas y pagos simulados.
