# Fase 2: experiencia, navegación y diseño visual

Estado: diseño inicial completado y preparado para revisión. Este documento y el [prototipo navegable](diseno/prototipo.html) especifican la interfaz; no implementan la aplicación Angular, autenticación, pagos ni persistencia del servidor.

Este documento conserva el diseño inicial del prototipo. La estética actual de Angular, revisada después de fase 6 por solicitud del usuario, se documenta en [rediseño visual](rediseno-visual.md).

## 1. Objetivo y trazabilidad

Convertir el [alcance de la fase 1](fase-1-alcance.md) en pantallas y recorridos comprensibles para compradores, vendedores y administradores. Las decisiones visuales son una propuesta inicial que podrá ajustarse al revisarla.

| Requisitos de alcance | Pantallas de diseño |
| --- | --- |
| RF-01 a RF-03 | Inicio y catálogo, detalle de producto, listado y detalle de tiendas. |
| RF-04 | Carrito agrupado por tienda. |
| RF-05 | Acceso y registro de comprador. |
| RF-06 y RF-07 | Datos de entrega por tienda y resumen previo al pedido. |
| RF-08 y RF-09 | Pago simulado, resultado, listado y detalle de compras. |
| RF-10 | Productos del vendedor y formulario de publicación. |
| RF-11 | Subpedidos del vendedor y detalle de preparación. |
| RF-12 | Tiendas y pedidos de administración. |

## 2. Dirección visual

- Identidad de trabajo: Trade-E, con un símbolo geométrico sencillo y tipografía de sistema. No hay dependencias de fuentes o imágenes externas en el prototipo.
- Superficies claras, texto azul oscuro, acento verde y espacio suficiente para distinguir productos, tiendas y acciones. El prototipo acompaña el tema claro u oscuro del entorno.
- Una acción principal por sección. Los controles secundarios conservan texto explícito; el color no es el único indicador de selección o estado.
- Fotografías previstas para la aplicación; el prototipo utiliza ilustraciones vectoriales originales para evitar dependencias externas y mantener una composición reproducible.
- Precios con prefijo Bs y dos decimales. Tienda visible en tarjetas, detalle, carrito, pago y seguimiento.
- Aviso persistente de demostración. La simulación de pago tiene un aviso adicional junto a sus acciones.

### Tokens iniciales

| Token conceptual | Valor inicial | Uso |
| --- | --- | --- |
| Texto principal | #142D34 en claro; #E7F2EE en oscuro. | Texto y títulos. |
| Acento principal | #17664F en claro; #8BD6B4 en oscuro. | Acciones y selección. |
| Fondo | #F5F7F4 en claro; #121D1A en oscuro. | Entorno de página. |
| Superficie | #FFFFFF en claro; #1B2A25 en oscuro. | Tarjetas y formularios. |
| Error | #A52A36 en claro; #FFB4BC en oscuro. | Errores acompañados de texto. |
| Escala de espacio | 4, 8, 12, 16, 24, 32 y 48 px. | Separación y jerarquía. |
| Radio | 12 px en controles y 20 px en bloques. | Consistencia de bordes. |
| Texto base | 15 px; campos de formulario de 16 px. | Lectura y entrada de datos. |

Los valores son decisiones de diseño. Su contraste y uso real se comprobarán durante la implementación; no se declara una certificación de accesibilidad.

## 3. Arquitectura de información y rutas previstas

Las rutas siguientes son contratos de navegación propuestos para Angular; todavía no existen como rutas de servidor. Los identificadores se resolverán con los permisos de la fase 3.

| Pantalla | Ruta prevista | Acceso | Acción principal |
| --- | --- | --- | --- |
| Inicio y catálogo | `/` y `/catalogo` | Público. | Explorar y buscar. |
| Producto | `/productos/:productoId` | Público, si está publicado. | Agregar al carrito. |
| Tiendas | `/tiendas` | Público. | Abrir tienda. |
| Tienda | `/tiendas/:tiendaId` | Público, si está activa. | Explorar su catálogo. |
| Carrito | `/carrito` | Público. | Continuar compra. |
| Acceso | `/acceso` | Público. | Iniciar sesión. |
| Registro | `/registro` | Público. | Crear cuenta de comprador. |
| Datos de compra | `/compra/entrega` | Comprador. | Revisar pedido. |
| Resumen | `/compra/resumen` | Comprador. | Crear pedido de prueba. |
| Pago | `/compras/:pedidoId/pago` | Comprador propietario; pendiente. | Resolver simulación. |
| Mis compras | `/compras` | Comprador. | Abrir pedido. |
| Detalle de compra | `/compras/:pedidoId` | Comprador propietario. | Revisar cada entrega. |
| Productos del vendedor | `/vendedor/productos` | Vendedor de esa tienda. | Crear o editar producto. |
| Formulario de producto | `/vendedor/productos/nuevo` y `/vendedor/productos/:productoId/editar` | Vendedor propietario. | Guardar publicación. |
| Subpedidos | `/vendedor/pedidos` | Vendedor de esa tienda. | Abrir subpedido. |
| Detalle de subpedido | `/vendedor/pedidos/:subpedidoId` | Vendedor propietario. | Avanzar al siguiente estado. |
| Tiendas de administración | `/admin/tiendas` | Administrador. | Activar o pausar tienda. |
| Pedidos de administración | `/admin/pedidos` y `/admin/pedidos/:pedidoId` | Administrador. | Inspeccionar pedido. |
| Error de acceso o ruta | Pantallas 403 y 404. | Según sesión. | Volver a una ruta permitida. |

La navegación pública incluye catálogo, tiendas, carrito y acceso o mis compras. El área del vendedor incluye productos y subpedidos; la administración incluye tiendas y pedidos. El cambio de perfil del prototipo es una herramienta de revisión del diseño, no una funcionalidad para cambiar roles en la aplicación.

## 4. Recorridos y distribución

### Comprador

1. Explorar catálogo con búsqueda por nombre, filtros de categoría, tienda y precio, y orden por precio.
2. Abrir un producto para identificar vendedor, precio y disponibilidad; agregarlo al carrito.
3. Revisar artículos agrupados por tienda, ajustar cantidades o retirar artículos.
4. Acceder o registrarse conservando el carrito en el mismo navegador.
5. Seleccionar envío o retiro por tienda. El envío solicita nombre, teléfono, ciudad y dirección; el retiro solicita contacto y muestra el punto ficticio correspondiente.
6. Revisar resumen completo, incluyendo cada cargo de entrega, antes de crear el pedido.
7. Resolver el pago simulado, con opciones de aprobar, rechazar o cancelar mientras permanezca pendiente.
8. Consultar el estado del pago y los avances de cada vendedor por separado.

En escritorio, el catálogo combina filtros y cuadrícula de productos; el carrito y la compra presentan contenido y resumen lateral. En móvil se apilan y la acción final sigue al resumen, sin ocultar cargos.

La vista inicial muestra seis productos alternando las tiendas ficticias. «Mostrar más productos» amplía el catálogo en grupos de seis hasta los dieciocho registros. Esta distribución sirve al prototipo y no representa un algoritmo comercial de recomendaciones.

### Vendedor

1. Consultar únicamente los productos de su tienda.
2. Crear o editar nombre, descripción, categoría, precio, imágenes, existencias y publicación.
3. Consultar sus subpedidos y abrir uno para ver artículos, importes y datos de entrega necesarios.
4. Si el pago está aprobado, avanzar una sola transición permitida. Los pendientes no muestran una acción habilitada de preparación.

La pantalla de productos indica existencias y publicación con texto. El formulario muestra errores junto a cada campo. La aplicación deberá distinguir las unidades físicas de las reservadas al modificar inventario.

### Administrador

1. Revisar las tres tiendas y su estado.
2. Solicitar confirmación antes de pausar una tienda, explicando que afecta nuevas compras y conserva pedidos existentes.
3. Consultar pedidos generales con desglose por vendedor y estado de pago.
4. Retirar publicaciones desde la inspección de catálogo cuando corresponda; no operar pagos o entregas en nombre de otros perfiles.

## 5. Estados, mensajes y validaciones

| Situación | Respuesta de interfaz | Acción disponible |
| --- | --- | --- |
| Carga | Espacio reservado y mensaje breve, sin cambiar bruscamente el diseño. | Esperar; no duplicar solicitudes. |
| Sin coincidencias | «No encontramos productos con estos filtros». | Limpiar filtros. |
| Carrito vacío | Explicación breve, sin resumen de pago. | Explorar catálogo. |
| Producto agotado | Disponibilidad visible y acción de agregar deshabilitada. | Seguir explorando. |
| Producto retirado o tienda pausada | Aviso de indisponibilidad. En carrito, identificar el artículo afectado. | Retirar artículo o volver al catálogo. |
| Cambio de precio o existencias | Conservar el carrito y mostrar qué cambió antes de confirmar. | Revisar y volver a confirmar. |
| Dirección incompleta | Mensajes asociados a los campos; no perder los demás datos. | Corregir campos. |
| Sesión vencida | Solicitar acceso conservando el carrito y el borrador de compra no sensible. | Volver a acceder. |
| Acceso ajeno | Pantalla de acceso denegado sin mostrar datos del recurso. | Ir al área permitida. |
| Error de conexión | Mensaje claro que no afirme haber creado un pedido. | Consultar resultado o reintentar con protección contra duplicación. |
| Pago pendiente | Mostrar total, identificación y etiqueta de simulación. | Aprobar, rechazar o cancelar la simulación propia. |
| Pago rechazado o cancelado | Explicar estado final y liberación de existencias. | Volver al catálogo para una nueva compra. |
| Pago aprobado | Confirmación de prueba y desglose de entregas; sin botón de pago o cancelación. | Ver seguimiento. |
| Pago repetido | Conservar el resultado final sin nuevos movimientos. | Ver pedido. |

Registro: nombre y correo requeridos, correo con formato válido y contraseña según la política que se definirá en la fase 3. No solicitar NIT, datos bancarios ni documentos de identidad. Las longitudes, límites y validaciones definitivas deberán compartirse con el backend; no se inventan restricciones legales.

## 6. Componentes previstos para Angular

| Componente conceptual | Responsabilidad | Datos y eventos principales |
| --- | --- | --- |
| Cabecera pública | Navegación y estado de sesión/carrito. | Perfil visible, cantidad; navegación y cierre de sesión. |
| Tarjeta de producto | Mostrar producto, tienda y disponibilidad. | Producto; abrir detalle y agregar. |
| Filtros de catálogo | Mantener criterios visibles. | Criterios; cambios y limpieza. |
| Grupo de carrito | Representar artículos de una tienda. | Artículos; cantidad y eliminación. |
| Selector de entrega | Selección y campos por tienda. | Modalidad, contacto y ubicación; cambios válidos. |
| Resumen de compra | Explicar subtotal, entregas y total. | Importes calculados; acción de continuar o confirmar. |
| Estado de pago | Presentar resultado sin confundirlo con entrega. | Estado; acciones permitidas de simulación. |
| Seguimiento por tienda | Mostrar progresión de un subpedido. | Modalidad y estado; siguiente transición autorizada. |
| Formulario de producto | Editar una publicación propia. | Producto y categorías; guardar o cancelar. |
| Confirmación de moderación | Explicar y confirmar una acción administrativa. | Acción y recurso; confirmar o cancelar. |

La gestión del estado, señales, observables, servicios inyectados y ciclo de vida se definirán al diseñar la arquitectura. El prototipo utiliza estado local para explorar la interfaz y no anticipa una implementación Angular concreta.

## 7. Diseño adaptable y accesibilidad

- Desde 960 px: filtros laterales, cuadrícula de tres columnas y resumen lateral cuando el contenido lo permita.
- Entre 600 y 959 px: cuadrícula de dos columnas; navegación y filtros se reorganizan sin depender de desplazamiento horizontal.
- Por debajo de 600 px: una columna, controles envueltos y resúmenes debajo del contenido.
- Soportar un ancho de referencia de 320 px sin texto ni acciones recortadas.
- Encabezados en orden, campos con etiquetas, botones nativos, foco visible y mensajes dinámicos anunciados con moderación.
- El estado se expresa con texto además de color. Las ilustraciones decorativas se ocultan a tecnologías de asistencia.
- Las vistas de aplicación moverán el foco al encabezado al navegar; los errores llevarán al primer campo inválido. La interacción del prototipo se revisará por separado de esta obligación de implementación.
- Los controles táctiles tienen un objetivo de interacción mínimo de 44 px donde corresponda. Respetar la preferencia de movimiento reducido.

## 8. Alcance del prototipo

El [prototipo](diseno/prototipo.html) permite explorar catálogo y tiendas, detalle de producto, filtros, carrito, acceso ficticio, entrega, resumen, resultados de pago, seguimiento y paneles operativos. Incluye dieciocho productos distribuidos entre tres tiendas.

Los cambios existen solo durante la sesión visual y se pierden al recargar. No hay autenticación, autorización real, persistencia, concurrencia, envío de correos ni comunicación con servicios externos. Los campos de acceso representan la pantalla; no se envían credenciales.

El formulario de producto y la moderación ilustran sus interacciones sobre datos locales. La disponibilidad que se muestre no garantiza reservas reales; las transacciones y la separación de permisos se implementarán y probarán en fases posteriores.

Para abrirlo desde Visual Studio Code, localizar docs/diseno/prototipo.html y abrirlo con un navegador. No necesita instalar paquetes ni ejecutar un servidor. La vista integrada en la conversación utiliza una copia del mismo contenido.

## 9. Cierre y siguiente fase

- [x] Definir identidad visual inicial y criterios adaptables.
- [x] Inventariar pantallas y rutas para los tres perfiles.
- [x] Describir recorridos, formularios, validaciones y estados excepcionales.
- [x] Relacionar las pantallas con los requisitos de la fase 1.
- [x] Preparar un prototipo navegable con datos ficticios.
- [x] Registrar el resultado concreto de las comprobaciones visuales y funcionales del prototipo.

### Comprobaciones realizadas

- Sintaxis del JavaScript comprobada con Node.js.
- Presentación progresiva de seis, doce y dieciocho tarjetas y alternancia inicial de tiendas comprobadas en memoria. El fragmento integrado pasó la comprobación estática de estructura y coincide con el contenido del prototipo local.
- Revisión visual del catálogo inicial en Microsoft Edge de escritorio, abierto directamente desde el archivo local.
- Comprobaciones ejecutadas sobre el JavaScript en memoria con un sustituto mínimo del documento: dieciocho productos y tres tiendas; búsqueda independiente de tildes y mayúsculas; filtros y orden; compra con dos tiendas; entrega mixta y total de Bs 510,00; reserva y liberación local; aprobación, rechazo y cancelación; repetición de una aprobación; bloqueo de compras por existencias insuficientes o tienda pausada; separación del contenido de un subpedido; transiciones por vendedor y bloqueo de preparación pendiente de pago.
- Comprobación local de los enlaces entre documentos y de los identificadores de requisitos referenciados.

La revisión visual no cubrió móvil ni un recorrido completo en navegador. Las comprobaciones en memoria no prueban el comportamiento del modelo de objetos del documento (DOM) real, la autorización, las transacciones ni la concurrencia de un backend. La ventana de revisión dejó de estar disponible para continuar con las acciones; esas comprobaciones visuales permanecen pendientes.

La siguiente fase definirá arquitectura, tecnologías complementarias, estructura del proyecto y entorno de desarrollo. La revisión visual del usuario podrá motivar ajustes antes de trasladar este diseño a Angular.
