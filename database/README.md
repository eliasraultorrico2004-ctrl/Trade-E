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

La relación de una tienda por usuario se limita con unicidad. La regla de que ese usuario sea vendedor la valida la API; una clave foránea simple no verifica un perfil. La creación de pedidos exigirá al menos un subpedido y un artículo por grupo mediante su caso de uso transaccional; las claves foráneas por sí solas no obligan a crear hijos.

| Tabla        | Responsabilidad y campos relevantes                                                                                                                     |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| users        | UUID como clave primaria, email normalizado único, display_name, password_hash derivado y role con valores buyer/seller/admin.                          |
| stores       | UUID, seller_id único, nombre, ciudad, punto de retiro ficticio y active para pausar nuevas compras.                                                    |
| categories   | Código de categoría como clave primaria y nombre único compartido.                                                                                      |
| products     | UUID, tienda y categoría, nombre, descripción, ruta de imagen, precio en centavos BOB, stock físico, reserved, published y version.                     |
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
- Las modalidades de entrega restringen los datos requeridos, los cargos ficticios y los estados compatibles. La API controlará además cada transición y la propiedad del recurso.
- Los pedidos guardan copias de datos comerciales; retirar una publicación no borra el historial. Las referencias comerciales usan ON DELETE RESTRICT.
- No hay triggers ni procedimientos almacenados. Las sumas entre tablas y las transiciones pertenecen a los servicios transaccionales que se implementarán en la fase 5.

## Índices

Las claves primarias y las restricciones únicas crean sus propios índices. Los índices adicionales cubren tienda y categoría de productos, precio de publicaciones activas, sesiones por usuario o vencimiento, subpedidos por tienda/estado y artículos por producto.

El índice de precio de publicaciones es parcial: solo contiene productos publicados. La condición de tienda activa se resuelve mediante la relación de tienda. No se crean índices especializados de búsqueda textual antes de disponer de consultas y mediciones del catálogo.

Las claves foráneas tienen índices de consulta con su columna inicial cubierta. Los campos redundantes de tienda en claves compuestas refuerzan integridad; no crean un sistema de permisos por sí mismos.

## Permisos

trade_e_app no es superusuario, no crea bases y no es propietario de las tablas. Puede leer usuarios, tiendas, categorías y productos, y leer, insertar o eliminar sesiones. La migración 003 concede INSERT y UPDATE de las columnas necesarias del catálogo y SELECT/INSERT en media_assets. No concede UPDATE de store_id, id o reserved, ni DELETE de productos o imágenes, ni escrituras de pedidos.

La API fija la tienda desde la sesión y aplica ese propietario en cada lectura o escritura privada. PostgreSQL limita columnas, pero ese permiso de rol no distingue por sí solo a los vendedores: la separación por recurso se comprueba en la API y en sus pruebas.

La lectura de password_hash está limitada al backend para comprobar acceso. Nunca se serializa hacia el navegador. El propietario conserva la administración de migraciones y cargas iniciales; su URL no se utiliza para arrancar la API.

No hay políticas RLS porque la conexión de base está reservada al servidor. La [arquitectura](../docs/fase-3-arquitectura.md) documenta esta decisión y los filtros de propiedad requeridos en futuros módulos.

## Migraciones y carga

1. Iniciar el clúster local y preparar el rol/base con scripts/database.mjs setup.
2. Ejecutar npm run db:migrate. Cada archivo se aplica una sola vez y su SHA-256 se registra en public.schema_migrations.
3. Ejecutar npm run db:seed. Inserta los datos ficticios conservando registros con identificadores ya existentes.
4. Ejecutar npm run db:check para confirmar conteos y rol de ejecución.

Las migraciones existentes no se editan después de aplicarlas. Una diferencia de checksum detiene la tarea para evitar que dos instalaciones interpreten el mismo nombre como estructuras distintas. Se utiliza un bloqueo de transacción para impedir aplicaciones simultáneas.

La migración 001 crea el modelo y sus permisos iniciales; la 002 refuerza la propiedad de los artículos por tienda. La 003 añade revisión de edición, búsqueda unaccent, imágenes y permisos por columna para el catálogo. No existen comandos de borrado, reinicio de datos o eliminación de clúster en las utilidades de estas fases.

## Catálogo e imágenes de la fase 4

La condición de UPDATE incluye versión esperada, propietario y stock suficiente para las reservas actuales. Al guardar, version aumenta en uno; los cambios posteriores de inventario comercial también deberán incrementarla. Las columnas de reserva siguen protegidas hasta implementar sus operaciones transaccionales en la fase 5.

media_assets conserva bytes raster para el volumen limitado de la demostración. Su índice único por store_id y digest también cubre la clave foránea de tienda. Una imagen sin publicación visible solo se sirve al propietario mediante la API; la tabla no es un almacén público de acceso directo.

Las imágenes cargadas y no guardadas en productos se conservan como borradores. La limpieza y el traslado a almacenamiento de objetos, si el volumen lo requiere, no forman parte de esta versión. No se modifica la integridad histórica de pedidos al retirar una publicación.

## Datos ficticios

Tres tiendas: Andes Studio, Nexo Digital y Mesa Norte. Cuatro categorías y seis productos por tienda, con un producto agotado para comprobar el estado vacío de disponibilidad. Los importes provienen de la selección ficticia de la fase 2 y no son precios de mercado.

Cinco cuentas: comprador, administrador y un vendedor por tienda. La contraseña se genera en .env y se deriva individualmente al cargar las cuentas; nunca está en seeds/demo.json. Repetir la carga no rota contraseñas ni sobrescribe cambios de inventario.
