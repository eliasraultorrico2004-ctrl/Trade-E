# API HTTP de Trade-E

Origen directo local: http://127.0.0.1:3000. Desde Angular se utiliza /api bajo http://localhost:4200 mediante proxy. Incluye la base de sesiones y el catálogo de la fase 4. La creación de pedidos y los pagos simulados se incorporarán en la fase 5.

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

El helper withTransaction reserva una conexión del pool, abre BEGIN, confirma COMMIT cuando el callback finaliza y revierte ROLLBACK si falla. Su comportamiento de reversión está probado, pero todavía no se usa para crear compras.

Los esquemas HTTP siguen el enfoque de [validación de Fastify](https://fastify.dev/docs/latest/Reference/Validation-and-Serialization/). La documentación detallada de nuevas rutas deberá añadirse al implementar cada módulo.
