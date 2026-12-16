# Modelo de datos de Trade-E

PostgreSQL 17, esquema trade_e. Las migraciones son SQL comentado y versionado; los datos iniciales están en seeds/demo.json. La API accede mediante trade_e_app y las tareas de estructura mediante trade_e_owner.

## Entidades y relaciones

```mermaid
erDiagram
  users ||--o| stores : posee
  users ||--o{ sessions : inicia
  stores ||--o{ products : publica
  stores ||--o{ media_assets : conserva
  categories ||--o{ products : clasifica
  users ||--o{ orders : compra
  orders ||--|{ suborders : contiene
  stores ||--o{ suborders : prepara
  suborders ||--|{ order_items : incluye
  products ||--o{ order_items : identifica
  orders ||--o| payments : resuelve
```

La relación de una tienda por usuario se limita con unicidad. La regla de que ese usuario sea vendedor la valida la API; una clave foránea simple no verifica un perfil. La compra de fase 5 exige al menos un subpedido y un artículo por grupo mediante su caso de uso transaccional; las claves foráneas por sí solas no obligan a crear hijos.

| Tabla        | Responsabilidad y campos relevantes                                                                                                                     |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| users        | UUID como clave primaria, email normalizado único, display_name, password_hash derivado y role con valores buyer/seller/admin.                          |
| stores       | UUID, seller_id único, nombre, ciudad, retiro ficticio, active para pausar compras y version para cambios administrativos.                              |
| categories   | Código de categoría como clave primaria y nombre único compartido.                                                                                      |
| products     | UUID, tienda/categoría, nombre, descripción, imagen, precio en centavos BOB, stock físico, reserved, published, moderated y version.                    |
| media_assets | UUID, tienda propietaria, tipo raster, bytes de hasta 2 MiB, huella SHA-256 y fecha. La combinación tienda/huella evita copias idénticas propias.       |
| sessions     | token_hash como clave primaria, usuario asociado y vencimiento; el token original solo existe en la cookie.                                             |
| orders       | UUID, comprador, clave de idempotencia por comprador, huella del cuerpo, moneda BOB, total en centavos y fecha.                                         |
| suborders    | UUID, pedido y tienda únicos como combinación, copia del nombre de tienda, modalidad, preparación, contacto, ubicación o retiro y desglose de importes. |
| order_items  | UUID, subpedido, producto y tienda vinculados mediante claves compuestas; nombre y precio copiados, cantidad y total calculado.                         |
| payments     | order_id como clave primaria, importe coincidente con el pedido, resultado único del pago y fecha de resolución.                                        |

## Integridad y estado

- Los identificadores UUID se generan en la aplicación o en los datos ficticios; no requieren secuencias.
- Los importes se guardan como enteros en centavos. Se comprueba que precios y cantidades sean positivos; los totales de artículos y subpedidos se calculan como columnas generadas.
- Las existencias y reservas no pueden ser negativas y las reservas no superan las existencias físicas.
- La combinación de pedido y tienda evita subpedidos repetidos. La clave por comprador evita reutilizar la idempotencia para crear duplicados.
- Las claves compuestas de la migración 002 impiden asociar un producto con un subpedido de otra tienda.
- El pago referencia la combinación de identificador e importe del pedido, por lo que PostgreSQL rechaza un importe distinto.
- Las modalidades de entrega restringen datos, cargos ficticios y estados compatibles. La API controla propiedad, resolución única de pago y pasos de preparación por tienda/modalidad.
- Los pedidos guardan copias de datos comerciales; retirar una publicación no borra el historial. Las referencias comerciales usan ON DELETE RESTRICT.
- No hay triggers ni procedimientos almacenados. Las sumas entre tablas, las reservas y las resoluciones pertenecen al repositorio transaccional de compra de la fase 5.

## Índices

Las claves primarias y las restricciones únicas crean sus propios índices. Los índices adicionales cubren tienda y categoría de productos, precio de publicaciones activas, sesiones por usuario o vencimiento, subpedidos por tienda/estado y artículos por producto.

El índice de precio de publicaciones es parcial: solo contiene productos publicados. La condición de tienda activa se resuelve mediante la relación de tienda. No se crean índices especializados de búsqueda textual antes de disponer de consultas y mediciones del catálogo.

Las claves foráneas tienen índices de consulta con su columna inicial cubierta. Los campos redundantes de tienda en claves compuestas refuerzan integridad; no crean un sistema de permisos por sí mismos.

La 004 añade orders_buyer_created_idx (buyer_id, created_at DESC, id DESC) para el historial privado de veinte compras por página. La paginación por desplazamiento puede variar al insertar compras entre consultas; no representa una instantánea del historial completo.

## Permisos

trade_e_app no es superusuario, no crea bases y no es propietario de las tablas. Puede leer usuarios, tiendas, categorías y productos, y leer, insertar o eliminar sesiones. La 003 concede INSERT y UPDATE de columnas de catálogo y SELECT/INSERT en media_assets. La 004 agrega SELECT/INSERT de pedidos, subpedidos, artículos y pagos, UPDATE de reserved, UPDATE de status/resolved_at de pagos y UPDATE de status de subpedidos. No concede UPDATE de propiedad o identidades, ni DELETE de productos, imágenes o compras. Los contactos y precios históricos no tienen permisos de actualización.

La 005 concede UPDATE únicamente de stores.active porque PostgreSQL exige permiso UPDATE sobre alguna columna para tomar FOR SHARE. La reserva solo bloquea la tienda. La fase 6 expone cambios de active exclusivamente al administrador.

La 006 habilita el registro con INSERT únicamente de users.id/email/display_name/password_hash y fija role por defecto a buyer. El backend no recibe permiso de insertar o actualizar role. Añade stores.version con UPDATE para la activación administrativa optimista y products.moderated con UPDATE para retiradas independientes de published. La API restringe esas acciones a admin; el vendedor no puede enviar moderated en ProductWrite/ProductUpdate.

La API fija la tienda desde la sesión y aplica ese propietario en cada lectura o escritura privada. PostgreSQL limita columnas, pero ese permiso de rol no distingue por sí solo a los vendedores: la separación por recurso se comprueba en la API y en sus pruebas.

La lectura de password_hash está limitada al backend para comprobar acceso. Nunca se serializa hacia el navegador. El propietario conserva la administración de migraciones y cargas iniciales; su URL no se utiliza para arrancar la API.

No hay políticas RLS porque la conexión de base está reservada al servidor. La [arquitectura](../docs/fase-3-arquitectura.md) documenta esta decisión y los filtros de propiedad requeridos en futuros módulos.

## Migraciones y carga

1. Iniciar el clúster local y preparar el rol/base con scripts/database.mjs setup.
2. Ejecutar npm run db:migrate. Cada archivo se aplica una sola vez y su SHA-256 se registra en public.schema_migrations.
3. Ejecutar npm run db:seed. Inserta los datos ficticios conservando registros con identificadores ya existentes.
4. Ejecutar npm run db:check para confirmar conteos y rol de ejecución.

Las migraciones existentes no se editan después de aplicarlas. Una diferencia de checksum detiene la tarea para evitar que dos instalaciones interpreten el mismo nombre como estructuras distintas. Se utiliza un bloqueo de transacción para impedir aplicaciones simultáneas.

La 001 crea el modelo y sus permisos iniciales; la 002 refuerza la propiedad de artículos por tienda; la 003 añade catálogo e imágenes; la 004 habilita compras e índice de historial; la 005 habilita el bloqueo de tiendas al reservar; la 006 habilita registro y moderación con revisión de tiendas. No existen comandos de borrado, reinicio de datos o eliminación de clúster en las utilidades de estas fases.

## Catálogo e imágenes de la fase 4

La condición de UPDATE incluye versión esperada, propietario y stock suficiente para las reservas actuales. Al guardar, version aumenta en uno; las reservas y resoluciones de fase 5 también la incrementan, invalidando formularios anteriores. La edición de vendedor nunca acepta reserved, aunque el rol backend necesita escribirlo para comprar.

media_assets conserva bytes raster para el volumen limitado de la demostración. Su índice único por store_id y digest también cubre la clave foránea de tienda. Una imagen sin publicación visible solo se sirve al propietario mediante la API; la tabla no es un almacén público de acceso directo.

Las imágenes cargadas y no guardadas en productos se conservan como borradores. La limpieza y el traslado a almacenamiento de objetos, si el volumen lo requiere, no forman parte de esta versión. No se modifica la integridad histórica de pedidos al retirar una publicación.

## Transacciones de la fase 5

La creación obtiene un bloqueo asesor por comprador/clave, consulta idempotencia, bloquea tiendas con FOR SHARE y productos con FOR UPDATE en orden UUID, valida todas las condiciones y guarda pedido, subpedidos, artículos, reservas y pago en una conexión. La resolución bloquea el pago propio y después los productos en orden UUID; mueve stock/reserved y cambia estados atómicamente. Los errores revierten la operación completa. El detalle y las reglas están en [fase 5](../docs/fase-5-compra.md).

El historial almacena nombres y precios copiados sin modificarlos por una edición posterior del catálogo. Aprobación disminuye stock y reserved; rechazo/cancelación solo disminuye reserved. Repetir una resolución idéntica conserva fecha y contadores. Las reservas no caducan automáticamente. El estado general se calcula desde pago y estados de subpedidos; no se guarda un estado general redundante.

## Registro, preparación y moderación de fase 6

El registro deriva contraseña fuera de la transacción y crea comprador/sesión juntos; el conflicto de email no modifica la identidad existente. La unicidad normalizada resuelve registros concurrentes. Solo se guarda el hash del token de sesión y la derivación scrypt de contraseña.

stores.version comienza en uno y aumenta al activar/pausar con la versión esperada. La escritura bloquea la tienda y coordina con FOR SHARE de una compra concurrente. products.moderated comienza en false y prevalece sobre published: una edición propia no lo cambia. La retirada/restauración incrementa products.version y compite con edición e inventario; si la revisión cambia, la API devuelve 409. El catálogo público y la cotización exigen NOT moderated, además de publicación y actividad.

La preparación exige tienda de sesión y pago approved. Una transacción bloquea primero el pago con FOR SHARE y después el subpedido propio con FOR UPDATE, en el mismo orden relativo que la resolución de pago. Comprueba el paso inmediato de la modalidad y actualiza solo suborders.status. No escribe artículos, importes, contactos o inventario. Repetir un mismo avance no salta otra etapa. El índice existente suborders_store_status_idx cubre tienda/estado; no se añaden tablas de historial de transiciones ni nuevas relaciones.

Las lecturas de vendedor solo seleccionan su subpedido; la supervisión administrativa permite consultar el pedido completo. La actividad de tienda y la moderación restringen compras nuevas, no pagos/reservas aceptadas o preparación. El estado general se sigue derivando de pago/subpedidos y muestra entrega parcial o completada al avanzar.

## Datos ficticios iniciales y cuentas registradas

Tres tiendas: Andes Studio, Nexo Digital y Mesa Norte. Cuatro categorías y seis productos por tienda, con un producto agotado para comprobar el estado vacío de disponibilidad. Los importes provienen de la selección ficticia de la fase 2 y no son precios de mercado.

Cinco cuentas: comprador, administrador y un vendedor por tienda. La contraseña se genera en .env y se deriva individualmente al cargar las cuentas; nunca está en seeds/demo.json. Repetir la carga no rota contraseñas ni sobrescribe cambios de inventario.
