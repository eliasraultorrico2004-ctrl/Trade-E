# Fase 6: usuarios y operación

Estado: implementada sobre Angular, Fastify y PostgreSQL. Completa el registro de compradores, la preparación independiente por vendedor y la supervisión administrativa acordados en fase 1. Se mantienen pagos y entregas ficticios, sin servicios externos nuevos.

La estética se actualizó después de este cierre; la referencia elegida y el sistema visual actual se describen en [rediseño visual](rediseno-visual.md).

## Funciones y perfiles

| Perfil              | Resultado disponible                                                                                                                                 | Límites                                                                                                                            |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Visitante/comprador | Registro con sesión inmediata, acceso, salida, carrito conservado e historial privado con seguimiento por tienda.                                    | El registro solo crea buyer. No selecciona rol o tienda ni consulta compras ajenas.                                                |
| Vendedor            | Bandeja propia paginada y filtrable por estado, detalle de artículos y entrega, avance manual de cada subpedido pagado.                              | Solo su tienda; sin importe general, otras tiendas o identidad de cuenta del comprador. No resuelve pagos ni modera publicaciones. |
| Administrador       | Consulta de tiendas activas/pausadas, pausa/reactivación, publicaciones por tienda/nombre, retirada/habilitación y pedidos completos de supervisión. | No cambia perfiles, precios, stock o datos históricos; no paga ni prepara en nombre de otro usuario.                               |

La consulta administrativa completa incluye contactos necesarios para supervisar el pedido, según el alcance acordado. Los resúmenes generales no incluyen contactos. El detalle del vendedor selecciona únicamente su subpedido; no recupera el pedido completo para filtrarlo después en el navegador.

## Navegación implementada

| Ruta                                                       | Página y acceso                                                                       |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| /registro                                                  | Formulario público de nombre, correo ficticio y contraseña con confirmación.          |
| /acceso                                                    | Acceso común y retorno interno al destino permitido por perfil.                       |
| /compras y /compras/:orderId                               | Historial y seguimiento propios del comprador, conservados de fase 5.                 |
| /vendedor/pedidos                                          | Bandeja propia, filtro estado en URL y veinte subpedidos por página.                  |
| /vendedor/pedidos/:suborderId                              | Contacto, artículos históricos y siguiente acción permitida de la tienda autenticada. |
| /administracion/tiendas                                    | Supervisión y activación/pausa con revisión optimista.                                |
| /administracion/productos                                  | Publicaciones, búsqueda por nombre y filtro de tienda desde la lista administrativa.  |
| /administracion/pedidos y /administracion/pedidos/:orderId | Resúmenes generales y detalle completo de supervisión, sin acciones de pago.          |

Las guardas consultan sesión vigente antes de abrir rutas privadas. Cada endpoint exige de nuevo su perfil y alcance. Las cabeceras de navegación reflejan el perfil real y el retorno tras acceso/registro admite únicamente rutas locales conocidas de ese perfil. Se conserva el retorno a /compra al registrarse desde el carrito.

## Registro y sesión

POST /api/auth/register acepta name, email y password; no acepta role, storeId ni campos adicionales. Valida nombre no vacío tras trim, correo normalizado y contraseña de 12–128 caracteres. Angular confirma la contraseña antes de transmitir, borra sus controles al completar la petición y nunca la guarda en almacenamiento del navegador. Se indica usar datos ficticios y una contraseña exclusiva de demostración.

El servidor deriva la contraseña con el scrypt existente antes de abrir una transacción. La transacción inserta la identidad con el valor SQL predeterminado buyer y una sesión opaca. El rol API solo puede insertar columnas de identidad sin role. El conflicto de email devuelve 409 y no modifica nombre, contraseña o perfil existentes. Dos registros simultáneos del mismo correo producen una cuenta y una sesión.

La respuesta 201 entrega únicamente user público y establece la cookie HttpOnly/SameSite=Strict existente, con ocho horas de vigencia y Secure bajo HTTPS. La base guarda solo SHA-256 del token y derivación de contraseña, nunca el token ni contraseña originales. La ruta limita a cinco intentos/IP/minuto, manteniendo el límite independiente de acceso.

Una respuesta de registro perdida puede dejar una cuenta creada; la interfaz indica intentar acceso con los datos elegidos antes de crear otra. No se envían correos ni existen verificación, recuperación de contraseña, alta pública de vendedores/administradores o cambio de rol.

## Preparación y seguimiento

Cada subpedido guarda su estado independiente. La aprobación del pago general habilita todos en ready_to_prepare. Un pago pendiente/rechazado/cancelado impide avanzar; el vendedor no puede aprobarlo.

```mermaid
flowchart LR
  A[Pago general aprobado] --> B[Por preparar]
  B --> C[En preparación]
  C -->|Envío| D[Enviado]
  D --> E[Entregado]
  C -->|Retiro| F[Listo para retirar]
  F --> G[Retirado]
```

PATCH /api/seller/suborders/:id/status exige expectedStatus y nextStatus. El servidor obtiene storeId de sesión, bloquea primero el pago con FOR SHARE y después el subpedido propio con FOR UPDATE. Este orden evita invertir los bloqueos de la resolución del comprador. Comprueba pago approved y secuencia exacta por modalidad, sin saltos ni retrocesos.

Si current coincide con expectedStatus, actualiza solo el estado al siguiente. Si ya coincide con nextStatus y el par solicitado es válido, devuelve la misma situación sin avanzar otra etapa. Si ya pasó más allá, devuelve 409; un salto o modalidad incompatible devuelve 400. El detalle retorna nextStatus o null para que la interfaz ofrezca únicamente la acción inmediata, pero la API vuelve a validar cualquier entrada manipulada.

Los avances no cambian pago, artículos, precios, contactos, existencias ni reservas. La aprobación del pago ya consumió inventario; no se vuelve a descontar al marcar enviado/entregado/retirado. Una tienda pausada o un producto moderado conserva la operación de pedidos aceptados.

El resumen general continúa derivándose de pago y estados de subpedidos: pendiente de preparación, en proceso, entrega parcial y completado. Entregar una tienda y mantener otra pendiente muestra entrega parcial; entregar/retirar todas muestra completado. No se persiste una segunda fuente de estado general ni se implementa una tabla de eventos de transición.

## Supervisión y moderación

stores.version detecta cambios administrativos concurrentes. Activar/pausar requiere expectedVersion y actualiza active/version en una sentencia. La escritura coordina con FOR SHARE de la reserva de compra, de modo que no se cambia la actividad a mitad de esa reserva. Una revisión antigua devuelve 409 y exige recargar, sin repetir una acción con una revisión nueva automáticamente.

products.moderated representa una retirada administrativa independiente de published, que sigue perteneciendo al vendedor. Moderar exige expectedVersion, modifica moderated e incrementa products.version. Compite de forma segura con edición de vendedor y movimientos de inventario; no modifica stock, reservas, precios o datos históricos.

| Condición                               | Visibilidad pública y compra nueva                     | Operación de pedidos aceptados |
| --------------------------------------- | ------------------------------------------------------ | ------------------------------ |
| Publicado, sin retirada y tienda activa | Disponible según stock.                                | Continúa.                      |
| Borrador/retirado por vendedor          | Oculto.                                                | Continúa.                      |
| moderated=true                          | Oculto aunque el vendedor republique.                  | Continúa.                      |
| Tienda pausada                          | Oculto aunque el producto esté publicado y habilitado. | Continúa.                      |
| Se levanta la retirada administrativa   | Respeta published y active actuales; no los cambia.    | Continúa.                      |

La visibilidad se aplica a catálogo, ficha, conteos de portada/tienda, imágenes públicas, cotización y reserva transaccional. SellerProduct incorpora moderated de solo lectura; los contratos de edición no lo admiten. El propietario sigue viendo sus borradores e imágenes. El historial conserva sus snapshots y no depende de imágenes que puedan hacerse privadas.

La administración puede leer un pedido general con todos sus subpedidos. Sus endpoints de lectura son independientes de /api/orders del comprador. El modo de la página procede de datos estáticos de ruta y nunca muestra controles de resolución de pago al administrador; además, la API de pago rechaza ese perfil.

## Archivos, contratos y datos

| Archivo o módulo                                                                 | Responsabilidad y relaciones                                                                                                                                                                                                                          |
| -------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| packages/contracts/src/operations.ts                                             | Registro, páginas operativas, resúmenes propios, transiciones/etiquetas, tiendas y moderación administrativa.                                                                                                                                         |
| API modules/auth/                                                                | Registro de comprador y sesión atómicos, normalización, derivación previa y cookie existente.                                                                                                                                                         |
| API modules/operations/operations.routes.ts                                      | Esquemas, límites de entrada y autorización explícita de vendedor/admin por endpoint.                                                                                                                                                                 |
| API modules/operations/operations.repository.ts                                  | Lectura propia, avance transaccional, páginas administrativas y escrituras con revisión.                                                                                                                                                              |
| API modules/checkout/checkout.repository.ts                                      | Conserva métodos de comprador con identidad obligatoria y añade inspect/inspectList explícitos de solo lectura para rutas admin. Comparte SQL y estado derivado; null interno solo habilita esos métodos de supervisión, nunca viene del cuerpo HTTP. |
| API modules/catalog/ y platform/                                                 | Excluyen moderated en las consultas públicas y muestran la retirada al propietario.                                                                                                                                                                   |
| Angular core/auth-navigation.ts y admin.guard.ts                                 | Retorno local por perfil y acceso a supervisión; SessionService añade registro.                                                                                                                                                                       |
| Angular core/operations.service.ts                                               | Cliente tipado con endpoints administrativos y propios separados.                                                                                                                                                                                     |
| Angular features/auth/register.page.*                                            | Formulario público, confirmación, sesión inmediata y retorno al carrito/compra.                                                                                                                                                                       |
| Angular features/seller/suborders.page.* y suborder.page.ts                      | Bandeja, filtro, paginación, detalle autorizado, bloqueo de envíos duplicados y recarga tras conflicto.                                                                                                                                               |
| Angular features/admin/catalog.page.*                                            | Tiendas y publicaciones administrativas; modo estático de ruta, filtros en URL y revisiones capturadas en cada acción.                                                                                                                                |
| Angular features/checkout/orders.page.ts y order.page.*                          | Historial/seguimiento de comprador y supervisión de solo lectura, seleccionando el endpoint por modo de ruta.                                                                                                                                         |
| Angular shared/suborder-detail.component.ts y admin-navigation.component.ts      | Presentación histórica común sin mutaciones y navegación administrativa.                                                                                                                                                                              |
| database/migrations/006_accounts_operations.sql                                  | Valor predeterminado buyer y permisos de inserción de identidad, stores.version, products.moderated y permisos por columna.                                                                                                                           |
| apps/api/test/registration.test.ts, operations.test.ts y auth-navigation.test.ts | Integración real, permisos, concurrencia, restauración de visibilidad y retorno seguro.                                                                                                                                                               |

No se editan migraciones 001–005 ya aplicadas. No hay nuevas tablas, triggers, dependencias o servicios externos. La autorización por recurso sigue en API; PostgreSQL es accesible solo al backend, sin RLS ni conexión directa desde Angular. Los permisos del rol de ejecución no distinguen por sí mismos al vendedor/administrador y se complementan con filtros de sesión y pruebas.

## Preparación y comprobaciones

Actualizar una instalación anterior:

```powershell
node scripts/trade-e.mjs db:start
node scripts/trade-e.mjs db:migrate
node scripts/trade-e.mjs dev
```

Una instalación nueva mediante setup aplica las seis migraciones y conserva datos al repetir la carga. Las cuentas de vendedor y administrador son las precargadas; consultar su contraseña en .env local. El registro permite crear compradores nuevos de demostración, sin copiar credenciales a código/documentación.

Verificación ejecutada: compilación de contratos/API/Angular de producción, análisis estático y tipos estrictos, formato y comprobación de base. Las 68 pruebas incluyen las fases anteriores y registro concurrente/duplicado, derivación/cookie, inyección de rol/propiedad, retorno seguro, aislamiento de subpedidos, pago requerido, modalidades y pasos, avances concurrentes/repetidos, estados parcial/completado, pausas y reservas, moderación prevalente, publicación/restauración condicionadas, imágenes privadas, revisiones entre vendedor/admin y paginación. Cada suite limpia exclusivamente sus datos temporales.

Revisión en navegador con comprador registrado desde el carrito, dos vendedores, un administrador y dos tiendas temporales: retorno a entrega sin perder selección, compra de Bs 47,99 con envío/retiro, aprobación, pausa de tienda y retirada administrativa, aviso al vendedor, preparación completa de envío y retiro mientras la tienda estaba pausada, filtro de subpedidos, entrega parcial del comprador, pedido completado en supervisión y comprador, restauración de publicación y actividad. Sin errores de consola durante el recorrido. Se revisaron registro, bandeja/detalle del vendedor, tiendas, publicaciones y pedidos administrativos a 320 px sin desbordamiento horizontal; tiendas también a 768 px. Los datos temporales se limpiaron y se conservaron las cinco cuentas, tres tiendas y dieciocho productos iniciales.

No se realizaron pruebas de carga, dispositivos físicos, auditoría completa de accesibilidad o nueva auditoría npm. No hay verificación de correo, recuperación de contraseña ni operación comercial real. El historial y las páginas operativas usan desplazamiento y pueden variar si se insertan datos entre páginas; las acciones siempre verifican estado o revisión en servidor.

## Cierre

- [x] Registro público de compradores y sesión inmediata con carrito conservado.
- [x] Historial propio y seguimiento individual/general actualizado.
- [x] Bandeja y detalle exclusivamente de la tienda autenticada.
- [x] Preparación pagada, secuencias por modalidad y reintentos sin saltos.
- [x] Supervisión general, pausa/reactivación y retirada/habilitación administrativa.
- [x] Moderación prevalente con conservación de reservas e historial.
- [x] Contratos, migración, comentarios, documentación y verificaciones sincronizados.

Siguiente fase: validación ampliada de recorridos, inventario concurrente, permisos, estados, accesibilidad y comportamiento adaptable.
