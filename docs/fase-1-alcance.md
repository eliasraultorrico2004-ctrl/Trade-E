# Fase 1: definición del negocio y del alcance

Estado: fase 1 completada como definición inicial de una demostración. No hay funcionalidades implementadas. Las decisiones expresas del usuario se distinguen de las decisiones de diseño adoptadas para concretar el alcance.

## 1. Objetivo y concepto

Trade-E será una plataforma de comercio electrónico con múltiples vendedores, orientada a Bolivia. La demostración permitirá explorar productos de distintas tiendas, comprarlos en un mismo carrito y gestionar por separado la preparación de cada vendedor.

El catálogo se centrará en accesorios tecnológicos y de escritorio para estudiantes, profesionales y personas que trabajan desde casa. Se eligen productos físicos sencillos para mostrar catálogo, disponibilidad, compras y entregas sin introducir reglas específicas de productos digitales o servicios.

La aplicación será una demostración: los pagos, los pedidos y las entregas representarán procesos de prueba. No se integrarán cobros ni logística reales en esta versión.

## 2. Requisitos confirmados por el usuario

| Identificador | Requisito | Origen |
| --- | --- | --- |
| RC-01 | Desarrollar una plataforma de comercio electrónico. | Solicitud inicial. |
| RC-02 | Utilizar Angular para la interfaz y Visual Studio Code como entorno de trabajo. | Solicitud inicial. |
| RC-03 | Trabajar por fases y documentar en español con los estándares proporcionados. | Solicitudes previas y estandares-desarrollo.md. |
| RC-04 | Admitir múltiples vendedores. | Respuesta del usuario durante la fase 1. |
| RC-05 | Desarrollar una demostración. | Respuesta del usuario durante la fase 1. |
| RC-06 | Operar inicialmente en Bolivia y expresar los importes en bolivianos. | Respuesta del usuario durante la fase 1. |
| RC-07 | Delegar la selección de productos, público, medios de pago y formas de entrega. | Respuesta del usuario durante la fase 1. |

## 3. Decisiones adoptadas para la demostración

Estas decisiones concretan la delegación del usuario y los aspectos rutinarios necesarios para tener un alcance verificable. No son afirmaciones sobre prácticas comerciales ni tarifas vigentes en Bolivia.

| Identificador | Tema | Decisión y límite |
| --- | --- | --- |
| DN-01 | Modelo | Plataforma con múltiples vendedores; cada tienda tiene su propio catálogo e inventario. |
| DN-02 | Productos y público | Accesorios tecnológicos y de escritorio para estudiantes y profesionales. Productos físicos sin variantes de talla o color en la primera versión. |
| DN-03 | Mercado e idioma | Bolivia; interfaz en español; moneda BOB, presentada como Bs con dos decimales. |
| DN-04 | Pago | Un flujo de pago QR simulado por pedido completo. La pantalla permitirá aprobar o rechazar el pago de prueba y mostrará claramente que no se realiza ningún cobro. |
| DN-05 | Entrega | Envío de demostración o retiro en punto ficticio, seleccionados por tienda. Envíos de prueba a La Paz, Cochabamba y Santa Cruz de la Sierra. |
| DN-06 | Costo de entrega | Bs 15,00 por tienda con envío y Bs 0,00 por retiro. Importes artificiales de demostración, independientes del número de artículos de esa tienda. |
| DN-07 | Identidad | Catálogo y carrito públicos; cuenta de comprador obligatoria para confirmar pedidos. Registro, inicio y cierre de sesión. |
| DN-08 | Operación | Tres perfiles separados: comprador, vendedor y administrador. Cada cuenta de vendedor pertenece a una tienda en esta versión. |
| DN-09 | Inventario | Existencias por producto y reserva al crear el pedido; validaciones de disponibilidad en el servidor. |
| DN-10 | Pedidos | Un pedido general por compra y un subpedido por cada tienda participante; pago general y preparación independiente por vendedor. |
| DN-11 | Documentos e impuestos | Resumen de compra sin validez fiscal. Los precios de prueba son finales; no se calcula un desglose tributario ni se emiten facturas fiscales. |
| DN-12 | Cancelaciones y devoluciones | Se puede cancelar el pedido completo mientras el pago esté pendiente. Tras el pago aprobado no habrá cancelaciones, devoluciones ni reembolsos en esta versión. |
| DN-13 | Comisiones y liquidaciones | Sin comisiones, saldos, reparto de dinero ni transferencias a vendedores. Los importes por tienda son informativos. |
| DN-14 | Datos iniciales | Tres tiendas ficticias, dieciocho productos y cuentas de prueba para los tres perfiles. No usar datos personales ni credenciales reales. |
| DN-15 | Plazo y presupuesto | El usuario no ha fijado fecha ni presupuesto. La fase 1 no incluye estimaciones de costo ni compromisos de entrega. |
| DN-16 | Escala | Volumen de demostración definido por los datos iniciales. No se asume capacidad de producción ni un número de usuarios concurrentes garantizado. |

Trade-E se conserva como nombre de trabajo. Los nombres, precios, existencias y puntos de retiro del conjunto de prueba serán ficticios.

## 4. Catálogo inicial

- Tres tiendas ficticias con seis productos por tienda.
- Cuatro categorías compartidas: audio, periféricos, soportes y organización de escritorio.
- Productos de ejemplo: audífonos, ratones, teclados, soportes para portátiles, alfombrillas y organizadores de cables.
- Cada producto pertenecerá a una sola tienda y una categoría, con nombre, descripción, imágenes, precio en BOB, existencias y estado de publicación.
- Dos tiendas podrán ofrecer productos similares; sus publicaciones, precios y existencias serán independientes.
- Los precios del conjunto de prueba serán elegidos para la demostración y no se presentarán como cotizaciones de mercado.

## 5. Actores y permisos

| Actor | Acciones incluidas | Restricciones |
| --- | --- | --- |
| Visitante | Explorar catálogo y tiendas, buscar, filtrar, consultar productos y modificar su carrito. | Debe acceder como comprador para confirmar una compra. |
| Comprador | Registrarse, iniciar y cerrar sesión, crear pedidos, resolver su pago simulado y consultar sus compras. | Solo accede a sus pedidos; puede cancelar únicamente un pedido completo con pago pendiente. |
| Vendedor | Administrar publicaciones e inventario propios, consultar sus subpedidos y actualizar su preparación y entrega. | No consulta subpedidos ajenos, no modifica roles ni marca pagos como aprobados. |
| Administrador | Consultar tiendas y pedidos generales, activar o pausar tiendas y retirar publicaciones de la venta. | No sustituye la operación diaria del vendedor ni liquida dinero. |

Las tiendas y las cuentas de vendedor se precargarán para la demostración. El registro público solo creará compradores; el alta pública de vendedores y los cambios de rol quedan fuera de esta versión.

El administrador podrá consultar un pedido completo para supervisión; cada vendedor verá únicamente sus artículos, su importe y los datos de entrega necesarios de su subpedido.

## 6. Funcionalidades y criterios de aceptación

El producto mínimo viable (MVP) comprende las funciones siguientes. P1 identifica los recorridos esenciales de compra y operación; P2 identifica las herramientas de supervisión que se completarán después de esos recorridos, dentro de la misma versión.

| Identificador | Funcionalidad | Prioridad | Criterio de aceptación |
| --- | --- | --- | --- |
| RF-01 | Consultar catálogo, categorías y tiendas. | P1 | Se muestran solo productos publicados de tiendas activas; existen estados comprensibles de carga, error y ausencia de resultados. |
| RF-02 | Buscar, filtrar y ordenar. | P1 | Se puede buscar por nombre, filtrar por categoría, tienda y rango de precios, y ordenar por precio ascendente o descendente. Los criterios se pueden limpiar. |
| RF-03 | Consultar productos y tiendas. | P1 | El detalle muestra imágenes, descripción, precio, disponibilidad y vendedor; la página de tienda lista sus productos publicados. |
| RF-04 | Gestionar un carrito con varias tiendas. | P1 | Se pueden agregar, eliminar y cambiar cantidades; los artículos se agrupan por tienda y las restricciones de disponibilidad se informan sin producir cantidades negativas. |
| RF-05 | Acceder como comprador. | P1 | Es posible registrarse, iniciar y cerrar sesión; un visitante conserva su carrito al iniciar sesión en el mismo navegador antes de comprar. |
| RF-06 | Seleccionar entrega y revisar totales. | P1 | Se elige envío o retiro por tienda; se solicitan únicamente los datos correspondientes y se muestra el total de productos y entregas antes de confirmar. |
| RF-07 | Crear el pedido y reservar existencias. | P1 | La confirmación válida crea un pedido con sus subpedidos; repetir la misma confirmación no lo duplica. Si falla la disponibilidad de cualquier artículo, no se acepta una compra parcial ni se dejan reservas incompletas. |
| RF-08 | Simular el pago. | P1 | El comprador puede aprobar o rechazar su pago pendiente desde la demostración. Repetir una acción no duplica pedidos ni movimientos de inventario; una acción incompatible con un estado final se rechaza. |
| RF-09 | Consultar y cancelar compras pendientes. | P1 | Cada comprador consulta solo sus pedidos y puede cancelar uno pendiente; la cancelación libera todas sus reservas una sola vez. |
| RF-10 | Administrar el catálogo propio. | P1 | El vendedor crea y modifica productos propios, controla publicación y existencias; los cambios no alteran los datos comerciales de pedidos ya creados. |
| RF-11 | Gestionar subpedidos. | P1 | El vendedor consulta únicamente los de su tienda y solo puede avanzar una preparación cuando el pago general esté aprobado, siguiendo las transiciones acordadas. |
| RF-12 | Supervisar la plataforma. | P2 | El administrador consulta tiendas y pedidos, activa o pausa tiendas y retira publicaciones. Una tienda pausada no admite nuevas compras, pero sus pedidos existentes siguen siendo gestionables. |

## 7. Reglas de compra, pago e inventario

### 7.1 Importes y entrega

- Todos los importes pertenecen a BOB; no se convierten monedas.
- El servidor determina precios, disponibilidad y cargos de entrega; el total recibido del navegador no se considera una fuente confiable.
- Total del pedido = suma de precios por cantidad + suma de cargos de entrega por tienda. No hay descuentos ni comisiones en esta versión.
- El pedido conserva una copia de los nombres, precios, cantidades, tienda y entrega acordados al confirmarlo.
- El envío requiere nombre de contacto, teléfono, ciudad admitida y dirección de prueba. El retiro requiere nombre de contacto y selección del punto ficticio de esa tienda; no exige una dirección domiciliaria.
- No se muestran promesas de entrega reales ni se solicita geolocalización. Los importes y la cobertura son reglas de la simulación.
- Ejemplo: artículos por Bs 100,00 de la tienda A y Bs 60,00 de la tienda B, con envío en ambas, generan un total de Bs 190,00. Si B usa retiro, el total es Bs 175,00.

### 7.2 Pago de demostración

- El QR será una representación ilustrativa sin datos bancarios ni capacidad de iniciar un cobro. La pantalla mostrará «Pago simulado: no se realiza ningún cobro».
- Habrá un único pago general que cubre todos los subpedidos. No se admiten aprobaciones parciales ni pagos por separado a cada tienda.
- El pago comienza pendiente. Puede pasar una sola vez a aprobado, rechazado o cancelado. Rechazado y cancelado son estados finales; para volver a comprar se crea un nuevo pedido desde el catálogo.
- El comprador propietario del pedido podrá aprobar o rechazar su simulación. Esa capacidad deberá estar restringida al modo demostración y al propietario; no se ofrecerá como validación de pagos reales.
- El vendedor no podrá aprobar pagos. La navegación a una pantalla de resultado tampoco modificará el estado de pago por sí sola.

### 7.3 Reserva y disponibilidad

- El carrito no reserva existencias.
- Crear un pedido pendiente reserva las unidades de todos sus artículos de forma indivisible: si una validación falla, se conserva el carrito y no se acepta el pedido.
- Aprobar el pago consume las unidades reservadas. Rechazarlo o cancelarlo libera las reservas una sola vez.
- Las existencias físicas y las reservas no pueden ser negativas, ni puede reservarse más de lo disponible. Un vendedor no puede reducir las existencias por debajo de las unidades ya reservadas.
- Dos compradores que intenten adquirir la última unidad no pueden obtener ambos una confirmación de reserva.
- Para esta demostración las reservas pendientes no caducan automáticamente; el comprador puede reabrir el pedido y resolver o cancelar su pago. La expiración automática queda fuera de alcance y será necesaria de revisar antes de una operación real.
- Retirar un producto o pausar una tienda impide nuevas compras de esas publicaciones. No borra pedidos existentes ni invalida reservas ya aceptadas, que podrán resolverse con las condiciones guardadas.

## 8. Preparación y seguimiento de pedidos

El estado de pago y la preparación se registran por separado. Cada subpedido comienza pendiente de pago; una aprobación general habilita la preparación de todos los subpedidos. Un rechazo o cancelación general deja el pedido y sus subpedidos cancelados, conservando el resultado específico del pago.

| Modalidad | Transiciones permitidas después del pago aprobado |
| --- | --- |
| Envío | Por preparar → en preparación → enviado → entregado. |
| Retiro | Por preparar → en preparación → listo para retiro → retirado. |

No se permiten retrocesos ni saltos de estado. El vendedor confirma manualmente los avances de demostración; no existe integración con transportistas.

El comprador ve el estado individual de cada tienda. El resumen general se obtiene de los estados de pago y de los subpedidos:

| Condición | Estado general mostrado |
| --- | --- |
| Pago pendiente. | Pendiente de pago. |
| Pago rechazado o cancelado. | Cancelado, con el motivo de pago correspondiente. |
| Pago aprobado y todos los subpedidos por preparar. | Preparación pendiente. |
| Pago aprobado, algún subpedido avanzó y ninguno se entregó o retiró. | En curso. |
| Al menos un subpedido entregado o retirado y otros aún pendientes. | Entrega parcial. |
| Todos los subpedidos entregados o retirados. | Completado. |

Estas etiquetas no sustituyen los estados individuales de cada tienda.

## 9. Calidad y documentación

- Interfaz adaptable a móvil y escritorio. Los recorridos principales deben poder usarse con teclado y los formularios deben tener etiquetas y errores comprensibles.
- Comprobar autorización en el servidor para cada operación protegida, especialmente la separación entre vendedores y compradores.
- No incluir secretos, datos personales reales ni credenciales reales en archivos, comentarios, datos iniciales o documentación.
- Identificar visualmente el modo demostración y usar datos ficticios en sus recorridos.
- Probar los recorridos de compra con varias tiendas, aislamiento de permisos, últimas unidades, repetición de confirmaciones y liberación de reservas.
- Mantener documentación técnica en español conforme a estandares-desarrollo.md, actualizada junto con el código.
- No fijar objetivos de concurrencia o tiempos de respuesta sin una arquitectura y un entorno de medición definidos. Su evaluación se preparará durante las fases 3 y 7.

## 10. Exclusiones de esta versión

- Cobros reales, proveedores bancarios, QR de pago operativos, pagos parciales, comisiones y liquidaciones a vendedores.
- Logística real, seguimiento por transportista, facturación fiscal, cálculo tributario y conversión de monedas.
- Cancelaciones tras el pago, devoluciones, reembolsos y disputas entre compradores y vendedores.
- Registro público de vendedores, múltiples empleados por tienda y varias tiendas por cuenta de vendedor.
- Recuperación de contraseña y verificación de correo mediante servicios externos; la demostración dispondrá de registro y cuentas precargadas.
- Variantes de producto, productos digitales, servicios, productos regulados y reservas de inventario con vencimiento automático.
- Cupones, favoritos, reseñas, recomendaciones, chat, fidelización y analítica comercial avanzada.

Cualquier conversión de la demostración en un negocio real requerirá una nueva definición de alcance, validación de las reglas locales e integraciones adecuadas. El flujo simulado no se reutilizará como comprobación de cobros reales.

## 11. Ajuste de las fases posteriores

| Fase | Alcance ajustado |
| --- | --- |
| 2. Diseño de la experiencia | Diseñar catálogo y tiendas, carrito agrupado por vendedor, compra, pago simulado, seguimiento por subpedido y paneles de vendedor y administrador. |
| 3. Arquitectura y preparación | Definir backend, base de datos, autenticación, autorización por tienda, consistencia de reservas, configuración de demostración y estructura Angular; preparar entorno y datos iniciales. |
| 4. Catálogo y productos | Implementar catálogo público, tiendas, filtros y gestión de publicaciones e inventario por vendedor. |
| 5. Carrito y compra | Implementar carrito con varias tiendas, datos de entrega, pedidos y subpedidos, reservas y pago simulado. |
| 6. Usuarios y operación | Completar registro y acceso de compradores, historial, preparación por vendedor y supervisión administrativa; la autorización básica deberá existir antes de habilitar funciones protegidas en fases anteriores. |
| 7. Validación | Comprobar recorridos, inventario concurrente, aislamiento de permisos, estados, accesibilidad y comportamiento en dispositivos. |
| 8. Publicación | Publicar la demostración con datos ficticios y modo simulado visible; documentar configuración, restablecimiento de datos y mantenimiento. |

## 12. Cierre de la fase 1

- [x] Definir modelo comercial, productos, público y finalidad.
- [x] Definir país, moneda e idioma inicial.
- [x] Definir el pago y las entregas de demostración.
- [x] Definir cuentas, actores y separación de permisos.
- [x] Definir reglas iniciales de disponibilidad, pedido general y subpedidos.
- [x] Explicitar la ausencia de facturación fiscal, cobros reales y devoluciones.
- [x] Registrar que no se han fijado fecha ni presupuesto y limitar el volumen de referencia a los datos de prueba.
- [x] Concretar funcionalidades, criterios de aceptación y exclusiones para la versión de demostración.
- [x] Ajustar el trabajo posterior al modelo de múltiples vendedores.
- [x] Revisar la documentación y sus enlaces locales.

El siguiente entregable será el diseño de pantallas y navegación de la fase 2. La implementación, la selección de versiones y los comandos de ejecución corresponden a fases posteriores.
