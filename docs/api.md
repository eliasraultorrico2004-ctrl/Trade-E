# API HTTP de Trade-E

Origen directo local: http://127.0.0.1:3000. Desde Angular se utiliza /api bajo http://localhost:4200 mediante proxy. Incluye registro/sesiones, catálogo, compra simulada y operación de vendedor/administrador hasta la fase 6.

## Convenciones

- Cuerpos y respuestas JSON, salvo cierre de sesión 204 e imágenes raster servidas como bytes.
- Las mutaciones requieren Origin igual a WEB_ORIGIN; el predeterminado es http://localhost:4200. Un origen distinto o ausente produce 403.
- Credenciales y cookies no se incluyen en registros ni en respuestas de error.
- Errores con estructura estable: code y message en español.
- Datos inválidos: 400; sin sesión: 401; perfil insuficiente: 403; ruta inexistente: 404; contenido no JSON: 415; exceso de intentos: 429; error interno: 500; falta de disponibilidad de base en readiness: 503.
- La autorización obtiene identidad, perfil y tienda desde la sesión; los encabezados enviados por el cliente no asignan permisos.
- Los conflictos de revisión o inventario responden 409; archivos que exceden el límite de contenido pueden producir 400 de esquema o 413 de tamaño.

## Rutas

| Método y ruta           | Acceso y entrada                                                                         | Respuesta y efectos                                                                                                                            |
| ----------------------- | ---------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| GET /api/health/live    | Público, sin parámetros.                                                                 | 200 con status=ok y demoMode=true. No consulta PostgreSQL.                                                                                     |
| GET /api/health/ready   | Público, sin parámetros.                                                                 | 200 con status=ok tras SELECT 1, o 503 sin detalles privados.                                                                                  |
| GET /api/platform       | Público, sin parámetros.                                                                 | 200 con nombre, país BO, moneda BOB, modo demo, tiendas activas y cantidad de productos publicados de tiendas activas. No expone propietarios. |
| POST /api/auth/login    | Público, Origin válido y cuerpo con email y password. No admite propiedades adicionales. | 200 con user público y cookie de sesión; inserta una sesión derivada de credenciales válidas. Errores 400, 401, 403, 415 o 429.                |
| GET /api/auth/me        | Cookie de sesión vigente.                                                                | 200 con user, o 401. Consulta sesión y perfil persistidos.                                                                                     |
| POST /api/auth/logout   | Origin válido; cookie opcional. Sin cuerpo requerido.                                    | 204 y cookie expirada; elimina únicamente la sesión actual si existe. Es idempotente.                                                          |
| GET /api/seller/context | Cookie vigente de un vendedor con tienda.                                                | 200 con identidad y storeId de su tienda; 401 o 403 en otro caso. No implementa gestión de productos.                                          |
| GET /api/admin/context  | Cookie vigente de administrador.                                                         | 200 con identidad administrativa; 401 o 403 en otro caso. No implementa moderación todavía.                                                    |

## Catálogo, tienda y publicaciones

| Método y ruta                | Acceso y entrada                                                                        | Respuesta y efectos                                                                                                  |
| ---------------------------- | --------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| GET /api/catalog/options     | Público, sin parámetros.                                                                | Categorías y tiendas activas para los filtros.                                                                       |
| GET /api/products            | Público; filtros descritos debajo.                                                      | Página con items, total, page y pageSize. Excluye borradores y tiendas pausadas.                                     |
| GET /api/products/:id        | Público, UUID válido.                                                                   | Ficha con nombre, descripción, imagen, precio, disponibilidad, categoría y tienda; 404 si está oculta.               |
| GET /api/stores              | Público.                                                                                | items con tiendas activas.                                                                                           |
| GET /api/stores/:id          | Público, UUID válido.                                                                   | Tienda activa, pickupPoint y productCount de sus publicaciones; 404 si no está disponible.                           |
| GET /api/seller/products     | Vendedor; filtros opcionales sin store.                                                 | Página propia con store, stock, reserved, published y version, incluidos borradores.                                 |
| GET /api/seller/products/:id | Vendedor propietario, UUID válido.                                                      | Ficha privada propia, o 404 sin revelar si existe en otra tienda.                                                    |
| POST /api/seller/products    | Vendedor y Origin permitido; ProductWrite.                                              | 201 con publicación de la tienda de sesión, reserved=0 y version=1.                                                  |
| PUT /api/seller/products/:id | Vendedor propietario; ProductWrite más expectedVersion.                                 | 200 con publicación y revisión siguiente; 409 si cambió la revisión o stock no cubre reservas.                       |
| POST /api/seller/images      | Vendedor y Origin permitido; contentType y base64.                                      | 201 con imagePath; persiste o reutiliza bytes iguales de esa tienda. Hasta 2 MiB y veinte solicitudes por IP/minuto. |
| GET /api/media/:id           | Público para imágenes vinculadas a productos visibles; propietario para sus borradores. | Bytes PNG, JPEG o WebP con el tipo correspondiente, o 404 para cualquier otro acceso.                                |

### Parámetros de listado

- q: nombre, hasta cien caracteres; búsqueda literal sin distinguir tildes y mayúsculas.
- category: identificador de categoría.
- store: UUID de tienda, solo en catálogo público. El catálogo privado nunca admite un propietario elegido por el cliente.
- minPriceCents y maxPriceCents: enteros enviados como cadenas en la URL, entre cero y 100000000; el mínimo no puede superar el máximo.
- sort: default, price-asc o price-desc; siempre hay desempate estable por identificador.
- page: entero desde uno, máximo 1000000.
- pageSize: entero de uno a treinta; predeterminado nueve.

Una página vacía conserva el total global filtrado. Un producto agotado continúa publicado con available=0; una publicación retirada no se presenta públicamente.

### Cuerpo de escritura y validaciones

ProductWrite contiene exactamente name, description, categoryId, imagePath, priceCents, stock y published. Todos son obligatorios; se rechazan propiedades adicionales, incluidas tienda y reservas. name y description deben contener texto después de eliminar espacios exteriores, con máximos de 140 y 2000 caracteres.

priceCents es un entero entre uno y 100000000; stock es un entero entre cero y 1000000. published es booleano. La categoría debe existir. imagePath corresponde a una de las ilustraciones locales permitidas o a una imagen persistida de la misma tienda.

Al modificar, expectedVersion debe coincidir con version de la última lectura. La respuesta incrementa version. El stock se valida contra las reservas de la fila actual dentro de la escritura; el cliente nunca puede cambiar reserved. No existe una ruta DELETE de publicaciones.

La carga de imágenes acepta contentType igual a image/png, image/jpeg o image/webp y base64 canónico. Se verifica la firma de bytes y el tamaño; no se aceptan SVG cargados ni rutas externas. Los bytes se sirven por una ruta interna y no se insertan en el JSON de cada producto. La operación no realiza redimensionado ni decodificación completa del archivo en servidor.

## Ejemplos de contratos

Acceso con datos de prueba; el valor mostrado es un marcador, no una contraseña utilizable:

```json
{
  "email": "comprador@trade-e.example",
  "password": "<DEMO_PASSWORD de tu archivo .env>"
}
```

Respuesta pública de sesión, con un identificador ficticio de ejemplo:

```json
{
  "user": {
    "id": "10000000-0000-4000-8000-000000000001",
    "name": "Comprador de prueba",
    "email": "comprador@trade-e.example",
    "role": "buyer",
    "storeId": null
  }
}
```

Error de autenticación:

```json
{
  "code": "AUTH_REQUIRED",
  "message": "Inicia sesión para continuar."
}
```

La cookie se llama trade_e_session, dura ocho horas y utiliza HttpOnly, SameSite=Strict y ruta /api. Secure se habilita cuando el origen de la interfaz utiliza HTTPS. El token original no está en la respuesta JSON ni se persiste en localStorage.

## Transacciones y excepciones

El acceso deriva la contraseña antes de escribir una sesión. El cierre elimina una sesión por su hash y puede repetirse. La información pública utiliza consultas parametrizadas o SQL fijo sin datos de usuario.

El helper withTransaction reserva una conexión del pool, abre BEGIN, confirma COMMIT cuando el callback finaliza y revierte ROLLBACK si falla. Lo utilizan el catálogo y las operaciones de reserva y resolución de pagos. Una prueba provoca un fallo después de escribir detalles y reservas para comprobar que no queda un pedido parcial.

Los esquemas HTTP siguen el enfoque de [validación de Fastify](https://fastify.dev/docs/latest/Reference/Validation-and-Serialization/). La documentación detallada de nuevas rutas deberá añadirse al implementar cada módulo.

## Carrito, pedidos y pago simulado

| Método y ruta                    | Acceso y entrada                                                 | Respuesta y efectos                                                                                                                                                                    |
| -------------------------------- | ---------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| POST /api/cart/quote             | Público; `{items:[{productId,quantity}]}`. Origin obligatorio.   | 200 con stores, unavailable, fingerprint y subtotalCents. Agrupa precios, disponibilidad y punto de retiro; no reserva. Retirados/inexistentes devuelven solo su UUID en unavailable.  |
| POST /api/orders                 | Comprador; idempotencyKey UUID, items, fingerprint y deliveries. | 201 con OrderDetails, también para confirmación idéntica repetida. Reserva todo y crea pedido, subpedidos y pago pending. 409 CART_CHANGED, INSUFFICIENT_STOCK o IDEMPOTENCY_CONFLICT. |
| GET /api/orders?page=1           | Comprador; página opcional desde 1 hasta 99999.                  | 200 con items y nextPage o null. Hasta 20 compras propias por fecha e identificador descendentes, sin contactos.                                                                       |
| GET /api/orders/:id              | Comprador dueño; UUID.                                           | 200 con id, createdAt, currency BOB, totalCents, paymentStatus, resolvedAt, status general y suborders históricos. 404 también para compras ajenas.                                    |
| GET /api/orders/confirmation/:id | Comprador dueño; UUID de idempotencia.                           | 200 con el pedido de esa confirmación; 404 si no existe para ese comprador. Recupera respuestas perdidas.                                                                              |
| POST /api/orders/:id/payment     | Comprador dueño; `{decision:"approved"}`, rejected o cancelled.  | 200 con pedido actualizado. Aprobación consume stock y libera reserva; rechazo/cancelación solo libera. Misma decisión final idempotente; otra devuelve 409 PAYMENT_RESOLVED.          |

Las rutas privadas devuelven 401 sin sesión y 403 para vendedor/administrador. No aceptan buyerId, propietario, precios ni propiedades adicionales. Los UUID de tienda relacionan entregas con tiendas efectivas del carrito; no otorgan permisos. Los contratos completos están en packages/contracts/src/checkout.ts.

Límites: 1–50 productos distintos, cantidades enteras 1–99 y total máximo 1.000.000.000 centavos (Bs 10.000.000), incluyendo entrega. Confirmación admite hasta 64 KiB; las demás rutas conservan el límite general de 16 KiB. Duplicados, entrega inválida e importe excesivo devuelven 400. Debe existir exactamente una entrega por tienda efectiva.

DeliveryChoice contiene storeId, method (ship o pickup), contactName, contactPhone, city y address. El contacto admite hasta 100 caracteres y no puede quedar vacío tras trim. ship exige teléfono de 7–20 caracteres (dígitos, espacios, paréntesis, guiones y + inicial opcional), dirección no vacía de hasta 250 caracteres y ciudad La Paz, Cochabamba o Santa Cruz de la Sierra. Cada envío cuesta 1500 centavos por tienda. pickup exige contactPhone, city y address como cadenas vacías: el servidor copia el punto de retiro y aplica tarifa cero.

fingerprint compara condiciones visibles de cotización: cantidades, nombres, precios, tienda y retiro. No es una firma de autorización ni fija precios elegidos por el navegador. La API vuelve a leer el catálogo con bloqueo y recalcula todo. La disponibilidad se comprueba por separado para tolerar cambios que aún permitan las unidades pedidas.

La idempotencia es por comprador: mismo UUID y cuerpo normalizado recuperan el mismo pedido incluso resuelto; distinto cuerpo devuelve 409. Se normalizan UUID, orden de líneas/entregas y espacios exteriores de contactos. La resolución afecta al pedido completo, nunca por tienda. No hay cobros, QR bancarios, vencimiento automático, cancelación posterior a aprobación ni reinicio de pagos rechazados; se inicia una compra nueva.

El detalle del bloqueo, el inventario y la recuperación del navegador están en [fase 5](fase-5-compra.md). El rol SQL de ejecución sirve exclusivamente al backend; sus nuevos permisos no son acceso directo para compradores o vendedores.

## Registro y operación de fase 6

| Método y ruta                            | Acceso y entrada                                                         | Respuesta y efectos                                                                                                                                                 |
| ---------------------------------------- | ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| POST /api/auth/register                  | Público y Origin permitido; name, email y password.                      | 201 con SessionResponse y cookie HttpOnly. Crea comprador y sesión atómicamente; 400 por validación, 409 EMAIL_REGISTERED y 429 por límite de 5 intentos/IP/minuto. |
| GET /api/seller/suborders                | Vendedor; page opcional y status opcional.                               | 200 OperationPage de SellerSuborderSummary propios; veinte por página, más recientes primero. Sin contactos, importe general o subpedidos de otras tiendas.         |
| GET /api/seller/suborders/:id            | Vendedor de la tienda del subpedido; UUID.                               | 200 SellerSuborder con sus artículos, importes y contacto histórico, paymentStatus y nextStatus. 404 también para subpedido ajeno.                                  |
| PATCH /api/seller/suborders/:id/status   | Vendedor dueño; expectedStatus y nextStatus.                             | 200 con SellerSuborder avanzado o repetición del mismo paso. 400 INVALID_TRANSITION; 409 PAYMENT_NOT_APPROVED o SUBORDER_CHANGED. No altera inventario ni pagos.    |
| GET /api/admin/stores                    | Administrador; page opcional.                                            | 200 OperationPage de AdminStore: id, name, city, pickupPoint, active y version. Incluye pausadas; sin identidad de vendedor.                                        |
| PATCH /api/admin/stores/:id/activation   | Administrador; active booleano y expectedVersion entero.                 | 200 con AdminStore y revisión incrementada. 404 si no existe; 409 RESOURCE_CHANGED si la revisión quedó antigua. Conserva pedidos anteriores.                       |
| GET /api/admin/products                  | Administrador; page, store UUID y q de hasta 100 caracteres, opcionales. | 200 OperationPage de AdminProduct, incluidos borradores y retirados. Búsqueda literal por nombre sin tildes, con filtro de tienda.                                  |
| PATCH /api/admin/products/:id/moderation | Administrador; moderated booleano y expectedVersion entero.              | 200 AdminProduct y revisión incrementada. 404/409 por recurso/revisión. No cambia published, stock, reservas o copias históricas.                                   |
| GET /api/admin/orders                    | Administrador; page opcional.                                            | 200 OrderList general sin contactos; hasta veinte por página y nextPage o null.                                                                                     |
| GET /api/admin/orders/:id                | Administrador; UUID.                                                     | 200 OrderDetails completo de supervisión; 404 inexistente. No otorga capacidad de resolver pago o preparar en nombre de otro perfil.                                |

Las rutas privadas exigen sesión vigente (401) y su perfil exacto (403). Los cuerpos/query adicionales se rechazan con 400; las mutaciones requieren Origin y JSON. page admite de 1 a 99999 y expectedVersion de 1 a 2147483646. OperationPage contiene items, total, page y pageSize=20; OrderList mantiene su contrato previo. La paginación por desplazamiento puede moverse si se insertan datos entre páginas.

Registro admite nombre no vacío tras trim de hasta 100 caracteres, correo válido de hasta 254 normalizado a minúsculas y contraseña de 12 a 128 caracteres. La confirmación de contraseña se comprueba solo en Angular; no se envía al servidor. La contraseña no se recorta, no se registra ni se devuelve. Se deriva con scrypt antes de abrir la transacción. El rol buyer se impone en API y como valor predeterminado SQL; el rol de ejecución no puede insertar role. No hay registro público de vendedores/administradores, verificación de correo ni recuperación de contraseña.

status/expectedStatus/nextStatus utilizan los valores FulfillmentStatus del contrato compartido. Solo un pago approved habilita los avances: ship sigue ready_to_prepare → preparing → shipped → delivered; pickup sigue ready_to_prepare → preparing → ready_for_pickup → picked_up. No se admiten saltos, retrocesos ni estados de otra modalidad. Repetir el mismo par esperado/siguiente devuelve el estado existente si coincide con ese siguiente; si ya avanzó más, devuelve 409. Un pago pending, rejected o cancelled impide preparar. Una tienda pausada conserva acceso a sus pedidos aceptados.

SellerSuborderSummary contiene id, orderId, createdAt, delivery, status, paymentStatus, totalCents propio y nextStatus (o null). SellerSuborder añade los campos históricos de Suborder, sin buyerId, importe general ni otras tiendas. AdminProduct contiene id, name, storeId, storeName, priceCents, stock, reserved, published, moderated y version. La ficha propia SellerProduct también incorpora moderated de solo lectura para explicar la retirada al vendedor; ProductWrite/ProductUpdate no lo aceptan.

La visibilidad pública ahora exige published=true, moderated=false y tienda activa. La regla se aplica a listados, fichas, conteos, imágenes públicas, cotización y reserva. El propietario sigue pudiendo leer sus borradores/imágenes. Restaurar moderated=false respeta published y active; no los modifica. Una retirada posterior a reservar no invalida el pago ni los subpedidos históricos.

Las acciones de supervisión no sustituyen los endpoints privados del comprador o vendedor. Las lecturas generales son métodos administrativos explícitos de CheckoutRepository; sus rutas exigen admin antes de llamarlos. Los detalles de implementación y validación están en [fase 6](fase-6-operacion.md).
