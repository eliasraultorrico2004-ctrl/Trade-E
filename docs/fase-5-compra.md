# Fase 5: carrito, compra y pago simulado

Estado: implementada y verificada localmente en Angular, Fastify y PostgreSQL. Esta fase convierte el recorrido de compra del prototipo en operaciones persistidas. No se realizan cobros ni entregas reales.

Este documento registra el cierre de fase 5. El registro, los avances de vendedor y la supervisión incorporados después se describen en [fase 6](fase-6-operacion.md); el README resume el estado actual.

## Funciones disponibles

- Añadir desde catálogo o ficha, cambiar cantidades y quitar productos. Carrito público persistido con referencias y cantidades, agrupado por tienda.
- Cotización del servidor con precios y stock actuales; permite retirar referencias que dejaron de estar disponibles.
- Acceso de comprador antes de elegir entrega, conservando el carrito y la ruta de retorno.
- Contacto y modalidad independientes por tienda: envío ficticio a La Paz, Cochabamba o Santa Cruz de la Sierra por Bs 15; retiro en punto ficticio gratuito.
- Resumen explícito de artículos, entrega y total antes de confirmar y reservar.
- Un pedido general, un pago y un subpedido por tienda, guardados de forma indivisible.
- Pago pendiente con aprobación, rechazo o cancelación completa. Marcador visual QR DEMO sin datos bancarios; nunca se solicita una aplicación de banco.
- Mis compras, paginado de veinte en veinte, con detalle histórico privado y recuperación de pagos pendientes después de cerrar sesión.

El historial mínimo se adelantó respecto a la fase 6 porque una reserva sin caducidad necesita poder recuperarse. No se implementaron el registro público, las transiciones de preparación por vendedor ni la supervisión administrativa: siguen siendo trabajo de la fase 6.

## Recorrido y navegación

| Ruta              | Responsabilidad                                                                                          | Acceso           |
| ----------------- | -------------------------------------------------------------------------------------------------------- | ---------------- |
| /carrito          | Cantidades, retirada de líneas y cotización agrupada. No reserva.                                        | Público.         |
| /compra           | Entrega por tienda y resumen; confirmar crea la reserva. Recupera primero una clave pendiente si existe. | Comprador.       |
| /compras          | Lista privada y acceso para retomar pagos pendientes.                                                    | Comprador.       |
| /compras/:orderId | Pago simulado, resultado definitivo, subpedidos y contactos históricos.                                  | Comprador dueño. |

Los vendedores y administradores conservan sus perfiles y no pueden comprar usando esas cuentas. Las guardas Angular facilitan la navegación; las rutas API vuelven a verificar perfil y propiedad. Un identificador ajeno devuelve 404 al comprador, sin confirmar si existe.

## Archivos y responsabilidades

| Archivo o módulo                                    | Responsabilidad y relaciones                                                                                                    |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| packages/contracts/src/checkout.ts                  | DTO públicos, límites, ciudades, tarifas y estados compartidos; sin acceso a datos.                                             |
| API modules/checkout/checkout.routes.ts             | Esquemas estrictos, sesión y rutas públicas/privadas; no acepta importes ni comprador elegidos por el cuerpo.                   |
| API modules/checkout/checkout.rules.ts              | Normalización canónica, huellas SHA-256, validación condicional de entrega y estado general derivado.                           |
| API modules/checkout/checkout.repository.ts         | Consultas parametrizadas, snapshots comerciales, bloqueo de inventario, creación, recuperación y resolución en transacción.     |
| Angular core/cart-state.ts y cart.service.ts        | Restauración defensiva del JSON local, señales y sincronización entre pestañas. No reservan ni fijan precios.                   |
| Angular core/checkout.service.ts y buyer.guard.ts   | Cliente HTTP tipado, clave de recuperación y verificación de sesión antes de rutas privadas.                                    |
| Angular features/checkout/                          | Carrito, formulario de entrega/revisión, historial y resolución explícita. Lecturas cancelables y estados de espera/error.      |
| Angular shared/add-to-cart.component.ts             | Acción accesible reutilizada por tarjetas y ficha, con mensaje de resultado sin navegar.                                        |
| Migraciones 004 y 005                               | Permisos de compra, índice del historial y permiso requerido para bloquear tiendas. Las migraciones anteriores no se modifican. |
| apps/api/test/checkout.test.ts y cart-state.test.ts | Integración real, carreras de compra/pago, datos manipulados, recuperación, reversión tardía y almacenamiento local.            |

## Reglas monetarias y límites

Los importes autoritativos se calculan en enteros de centavos BOB, sin tomar precios enviados por el cliente. Se admiten 1–50 productos distintos y 1–99 unidades de cada producto. La compra completa, incluyendo entrega, no puede superar 1.000.000.000 centavos (Bs 10.000.000). Este límite de demostración evita desbordamientos de los enteros SQL de artículos, subpedidos y pedido.

La cotización no fija una tarifa de mercado ni congela existencias. Su huella compara cantidades, nombres, precios, tienda y punto de retiro con la revisión aceptada. No incluye disponibilidad: una variación que siga permitiendo la cantidad pedida puede confirmarse al mismo precio. Una diferencia de condiciones produce 409 y exige revisar de nuevo el carrito. Una huella manipulada no permite fijar precios; la API recalcula desde PostgreSQL.

Los envíos tienen tarifa fija de 1500 centavos por tienda, independientemente del número de artículos. El retiro tiene tarifa cero. Se exige una modalidad por cada tienda efectiva, sin tiendas extra. Los campos de envío deben estar vacíos para retiro; para envío se validan contacto, teléfono, ciudad y dirección. El punto de retiro se copia desde PostgreSQL.

## Transacciones e inventario concurrente

La creación utiliza una sola conexión de withTransaction con aislamiento predeterminado READ COMMITTED:

1. Normaliza cuerpo y UUID; calcula la huella del contenido para idempotencia.
2. Toma un bloqueo asesor de transacción por comprador y clave. Si ya existe la confirmación, recupera el mismo pedido o rechaza contenido distinto antes de consultar stock.
3. Bloquea las tiendas involucradas con FOR SHARE en orden UUID y los productos con FOR UPDATE en orden UUID. La tienda no puede pausarse durante la reserva y las compras concurrentes compiten por filas de inventario.
4. Comprueba publicación, actividad, condiciones aceptadas, disponibilidad de todas las líneas, entregas y límite de total antes de escribir.
5. Guarda pedido, subpedidos y artículos históricos; aumenta reserved y version de cada producto; crea un único pago pending con el total calculado.
6. Confirma todo o revierte todo. Las respuestas de error no dejan una compra parcial.

La resolución bloquea primero el pago del pedido propio y después sus productos en orden UUID. Si ya tiene el mismo resultado, solo lee; si tiene otro, devuelve 409. Una aprobación resta cantidades de stock y reserved. Rechazo o cancelación restan únicamente reserved. Siempre incrementa version en el movimiento efectivo, invalidando ediciones antiguas del vendedor, y actualiza pago y todos los subpedidos en la misma transacción.

| Acción efectiva          | Stock físico         | Reserva            | Pago                     | Subpedidos       |
| ------------------------ | -------------------- | ------------------ | ------------------------ | ---------------- |
| Confirmar compra         | Sin cambio           | Aumenta cantidades | pending                  | awaiting_payment |
| Aprobar                  | Disminuye cantidades | Libera cantidades  | approved                 | ready_to_prepare |
| Rechazar                 | Sin cambio           | Libera cantidades  | rejected                 | cancelled        |
| Cancelar pendiente       | Sin cambio           | Libera cantidades  | cancelled                | cancelled        |
| Repetir misma resolución | Sin cambio           | Sin cambio         | Conserva resultado/fecha | Sin cambio       |

Las referencias históricas conservan nombres y precios de artículos, nombre de tienda, contactos, retiro y tarifas. Un cambio posterior de publicación no reescribe esos datos. No se muestran imágenes de catálogo en el historial: evita depender de un recurso que puede pasar a ser privado tras retirar la publicación. Retirar o pausar después de reservar no invalida la reserva ni impide resolverla.

El estado general se deriva de pago y subpedidos, sin columna duplicada. Rechazo y cancelación muestran Cancelado y mantienen el resultado específico del pago. Una aprobación deja Pendiente de preparación. Los estados posteriores ya pueden representarse en la lectura, pero sus acciones de vendedor aún no se exponen.

Los bloqueos y el uso de una sola conexión siguen el comportamiento descrito en [PostgreSQL 17: bloqueos explícitos](https://www.postgresql.org/docs/17/explicit-locking.html) y [node-postgres: transacciones](https://node-postgres.com/features/transactions).

## Recuperación y datos del navegador

localStorage usa trade-e:cart:v1 exclusivamente para productId y quantity. La restauración rechaza JSON corrupto, duplicados, identificadores inválidos y límites alterados. Se descartan propiedades ajenas como precios o contactos. Si el navegador bloquea almacenamiento, el carrito funciona en memoria y muestra un aviso. Los eventos storage actualizan otras pestañas; es persistencia local de conveniencia, sin exclusión mutua entre escrituras simultáneas del navegador. La garantía de inventario corresponde siempre al servidor.

Los contactos se mantienen en memoria hasta confirmar y luego se guardan en el pedido del servidor. No se persisten en localStorage ni sessionStorage. El formulario sin confirmar se pierde al recargar.

Antes de enviar una confirmación, se guarda solo su UUID en sessionStorage bajo trade-e:confirmation:v1. Un fallo de red conserva clave y cuerpo en memoria para repetir la misma solicitud. Al recargar /compra se consulta la clave: un pedido existente se recupera, se retiran del carrito las cantidades confirmadas y se abre su detalle; un 404 conserva la clave para un siguiente intento seguro. La misma clave con un cuerpo diferente devuelve 409, sin duplicar la compra. Si no se puede comprobar la respuesta, se ofrece Mis compras y el reintento de la misma confirmación.

La persistencia del UUID depende de que sessionStorage esté disponible; si se bloquea, solo vive en memoria. Una recarga en ese caso requiere comprobar Mis compras antes de iniciar otra confirmación. La cookie sigue siendo HttpOnly, sin copiar tokens al almacenamiento de Angular.

## Preparación y verificación

Actualizar instalaciones anteriores antes de desarrollar:

```powershell
node scripts/trade-e.mjs db:start
node scripts/trade-e.mjs db:migrate
node scripts/trade-e.mjs dev
```

setup aplica las cinco migraciones para una instalación nueva. No sobrescribe el catálogo inicial ni las cuentas ya existentes. El usuario comprador precargado y su contraseña local de .env sirven para probar; no copiar esa contraseña a documentación o frontend.

Se ejecutaron compilación de contratos/API/Angular, análisis estático, formato y comprobación de base. Las 46 pruebas cubren la base anterior y los nuevos escenarios de compra: última unidad concurrente, misma confirmación concurrente, precio cambiado, stock insuficiente sin efectos parciales, fallo provocado después de reservar, resolución repetida e incompatible, aprobación/cancelación simultáneas, propiedad, tarifas, snapshots, formularios de vendedor obsoletos, recuperación y paginación con pagos aprobados. Cada suite usa datos temporales propios y los limpia; no elimina datos de referencia.

Revisión real en navegador con una cuenta y dos tiendas temporales: añadir desde tarjeta y ficha, editar cantidad, conservar carrito tras recarga, acceso con retorno a entrega, envío para una tienda y retiro para otra, revisión por Bs 73,98, pago pendiente recuperado después de salir, aprobación, rechazo, cancelación e historial. Carrito, entrega, resumen, pago e historial comprobados a 320 px sin desbordamiento horizontal; historial también revisado a 768 px. Sesión final sin errores de consola. Los datos temporales se eliminaron después, conservando las cinco cuentas, tres tiendas y dieciocho productos iniciales.

Durante la revisión se corrigieron permisos necesarios para bloquear tiendas y conversión de arrays de estados enum a text para el historial. Se añadió cobertura del historial aprobado y de su paginación. Se excluyó el paquete local de contratos del prebundle de Angular para evitar exportaciones obsoletas en caché al cambiar contratos.

No se ejecutaron pruebas de carga, dispositivos físicos, auditoría completa de accesibilidad, auditoría npm nueva ni integraciones bancarias o logísticas. Las reservas pendientes no caducan automáticamente y necesitan resolución/cancelación manual. La paginación del historial usa desplazamiento y puede moverse si se crean pedidos entre páginas.

## Cierre

- [x] Carrito de varias tiendas, cantidades y retirada de referencias no disponibles.
- [x] Entrega por vendedor y resumen antes de reservar.
- [x] Pedido general, subpedidos y pago persistidos de forma atómica.
- [x] Precios, disponibilidad y permisos validados en servidor.
- [x] Idempotencia, última unidad y liberación única de reservas.
- [x] Pago simulado aprobado, rechazado o cancelado sin cobros reales.
- [x] Recuperación de pendientes y detalle privado del comprador.
- [x] Migraciones, contratos, frontend, documentación y verificaciones sincronizados.

Siguiente fase: registro de compradores, operación de subpedidos por vendedor y supervisión administrativa.
