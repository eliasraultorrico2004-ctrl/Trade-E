# Trade-E

Demostración de comercio electrónico con múltiples vendedores en Bolivia. Angular presenta la interfaz, una API en TypeScript gestiona las operaciones y PostgreSQL conserva los datos. Los importes se expresan en bolivianos (BOB).

## Estado actual

Fase 5 implementada: carrito de varias tiendas, entrega por vendedor, revisión, pedidos y subpedidos, reservas de inventario y pago simulado aprobado, rechazado o cancelado. Mis compras permite recuperar pagos pendientes y consultar sus detalles. Se conserva el catálogo y el panel de publicaciones de la fase 4; las compras se guardan en PostgreSQL.

Solo el comprador autenticado puede confirmar y resolver sus compras. No hay cobros reales. El carrito no reserva; confirmar reserva todas las líneas hasta resolver o cancelar el pago, sin vencimiento automático. El registro público, la preparación por vendedor y la supervisión administrativa corresponden a la fase 6. El prototipo archivado conserva estado local independiente.

## Inicio rápido en Windows

Requisitos: Node.js 22 o superior para el ejecutor inicial, PostgreSQL 17 instalado, tar.exe de Windows y conexión a Internet para la primera preparación. Git ya está configurado para este repositorio.

Desde la raíz del proyecto, ejecutar:

```powershell
node scripts/trade-e.mjs setup
node scripts/trade-e.mjs dev
```

La primera orden descarga y verifica Node.js local si falta, instala dependencias mediante npm ci, conserva o genera .env, inicia el clúster exclusivo de PostgreSQL, aplica migraciones y carga datos ficticios sin sobrescribirlos. La segunda inicia interfaz y API; Ctrl+C detiene ambos procesos.

- Interfaz: http://localhost:4200
- Catálogo: http://localhost:4200/catalogo
- Acceso: http://localhost:4200/acceso
- Panel de vendedor: http://localhost:4200/vendedor/productos
- Carrito: http://localhost:4200/carrito
- Compras propias: http://localhost:4200/compras
- API: http://127.0.0.1:3000/api/health/live
- Disponibilidad de PostgreSQL: http://127.0.0.1:3000/api/health/ready
- Prototipo archivado: http://localhost:4200/diseno/prototipo.html

PostgreSQL utiliza 127.0.0.1:55432 y datos en .local/postgres. No se modifican otras bases, servicios ni la instalación global de Node.

Para una sesión posterior, sin reinstalar dependencias:

```powershell
node scripts/trade-e.mjs db:start
node scripts/trade-e.mjs dev
```

Para detener PostgreSQL al terminar:

```powershell
node scripts/trade-e.mjs db:stop
```

Si PostgreSQL está instalado en otra carpeta, definir POSTGRES_BIN en .env antes de continuar con las tareas de base de datos. La preparación inicial presupone la ruta C:\Program Files\PostgreSQL\17\bin.

## Tecnologías fijadas

| Área          | Versión o decisión                                               |
| ------------- | ---------------------------------------------------------------- |
| Interfaz      | Angular 22.3.3; CLI y compilación 22.3.1                         |
| Backend       | Fastify 5.12.9 y TypeScript 6.0.3                                |
| Ejecución     | Node.js 24.24.0 y npm 11.21.3 locales                            |
| Base de datos | PostgreSQL 17 y pg 8.23.1                                        |
| Organización  | Espacios de trabajo npm, contratos compartidos y backend modular |
| Calidad       | TypeScript estricto, compilador Angular, ESLint y Prettier       |

Las decisiones y sus fuentes están en la [arquitectura de la fase 3](docs/fase-3-arquitectura.md). Las versiones exactas de dependencias se conservan en package-lock.json.

## Configuración privada y cuentas de demostración

.env.example documenta las variables. scripts/crear-entorno.mjs genera .env con contraseñas aleatorias sin sobrescribir una configuración existente.

| Variable            | Responsabilidad                                                             |
| ------------------- | --------------------------------------------------------------------------- |
| NODE_ENV            | Entorno de ejecución; production requiere origen HTTPS.                     |
| API_HOST y API_PORT | Dirección de escucha de la API; por defecto 127.0.0.1:3000.                 |
| WEB_ORIGIN          | Origen permitido de la interfaz, por defecto http://localhost:4200.         |
| DEMO_MODE           | Debe ser true; esta versión no permite pagos reales.                        |
| DATABASE_URL        | Conexión del rol limitado trade_e_app, utilizada por la API.                |
| DATABASE_ADMIN_URL  | Conexión propietaria local para estructura, carga y pruebas de integración. |
| DEMO_PASSWORD       | Contraseña generada para cargar las cuentas ficticias iniciales.            |

Cuentas disponibles en la API: comprador@trade-e.example, admin@trade-e.example y vendedor1@trade-e.example a vendedor3@trade-e.example. Consultar DEMO_PASSWORD en el archivo .env local; nunca copiarlo al repositorio, al frontend o a la documentación.

Repetir la carga conserva las cuentas y sus contraseñas existentes. Cambiar DEMO_PASSWORD después de la primera carga no cambia las derivaciones almacenadas. El formulario Angular de acceso ya utiliza la sesión real; el acceso del prototipo archivado continúa siendo ficticio. Las cuentas vendedor1 a vendedor3 administran exclusivamente su tienda.

Para actualizar una instalación anterior, ejecutar db:start y db:migrate mediante el mismo ejecutor antes de dev. No se editan migraciones ya aplicadas. La 003 habilita catálogo e imágenes; la 004 habilita compras y reservas; la 005 permite bloquear tiendas al reservar. Los contratos locales se excluyen de la precompilación de dependencias de desarrollo para evitar exportaciones antiguas en caché.

## Estructura del repositorio

```text
apps/web/             Interfaz Angular, rutas y recursos públicos
apps/api/             API, configuración, módulos y pruebas de integración
packages/contracts/   Tipos públicos compartidos
database/migrations/  Estructura SQL inmutable
database/seeds/       Catálogo y cuentas ficticias sin contraseñas
scripts/              Preparación de Node, PostgreSQL y tareas de desarrollo
docs/                 Alcance, diseño, arquitectura y contratos HTTP
.vscode/              Tareas, depuración y extensiones recomendadas
```

.tools, .local, .env, node_modules y dist se excluyen de Git.

## Comandos de desarrollo y verificación

Usar el ejecutor local para que las herramientas utilicen Node 24. El ejecutor no requiere archivos .ps1 ni cambios de políticas de PowerShell:

```powershell
node scripts/trade-e.mjs build
node scripts/trade-e.mjs lint
node scripts/trade-e.mjs test
node scripts/trade-e.mjs format:check
node scripts/trade-e.mjs db:check
```

Las pruebas requieren la base aislada iniciada, migrada y cargada. Las suites se ejecutan por archivo en serie. Catálogo y compra utilizan cuentas, tiendas, productos y pedidos temporales propios y los eliminan después; las pruebas de la base revierten sus modificaciones y limpian solo sus sesiones. No ejecutarlas contra una base de producción.

También existen db:migrate, db:seed y build:contracts. Las migraciones ya aplicadas no se editan; se añaden nuevos archivos. Los contratos deben recompilarse si se modifican durante una sesión de desarrollo.

En VS Code, Ejecutar tarea ofrece desarrollar, compilar, pruebas e iniciar PostgreSQL. La depuración incluye la API y Edge; iniciar la base antes de depurar y la interfaz antes de abrir su depurador. Las extensiones recomendadas se declaran sin instalarlas automáticamente.

## Validación realizada

- Compilación de contratos, API y Angular de producción correcta.
- Análisis estático y comprobación estricta de tipos correctos.
- Cuarenta y seis pruebas correctas: sesiones, catálogo, imágenes, conversión monetaria, carrito, pedidos, permisos, idempotencia, reservas concurrentes, reversión de una escritura fallida y pagos.
- Migraciones, carga y comprobación de rol limitado correctas: 5 usuarios, 3 tiendas, 4 categorías y 18 productos.
- Comunicación HTTP mediante Angular y su proxy correcta; base disponible y prototipo accesible.
- Revisión en navegador de carrito, recarga, acceso con retorno a entrega, compra con envío y retiro, aprobación, rechazo, cancelación e historial tras cerrar sesión.
- Carrito, entrega, resumen, pago e historial revisados a 320 px sin desbordamiento horizontal; historial revisado también a 768 px. Sesión final de navegador sin errores de consola.
- Auditoría npm sin avisos en la fase 3; las fases 4 y 5 no añaden dependencias. No se repitió una auditoría de dependencias en esta fase.

Las pruebas de concurrencia comprueban escenarios concretos con PostgreSQL local, sin constituir una prueba de carga. La revisión adaptable utiliza tamaños de navegador, no dispositivos físicos. No hay pasarela bancaria ni logística real. El alcance y las limitaciones están en la documentación de la fase 5.

## Documentación y convenciones

- [Fase 1: alcance](docs/fase-1-alcance.md).
- [Fase 2: diseño](docs/fase-2-diseno.md) y [prototipo navegable](docs/diseno/prototipo.html).
- [Fase 3: arquitectura](docs/fase-3-arquitectura.md).
- [Fase 4: catálogo y publicaciones](docs/fase-4-catalogo.md).
- [Fase 5: carrito, compra y pago simulado](docs/fase-5-compra.md).
- [API HTTP](docs/api.md).
- [Modelo de datos y migraciones](database/README.md).
- [Estándares de desarrollo en español](docs/estandares-desarrollo.md) e [instrucciones del repositorio](AGENTS.md).

Documentar propósito, contratos, reglas y decisiones junto con cada cambio. Mantener responsabilidades separadas y no incluir secretos en código, comentarios o ejemplos. Las comprobaciones deben comunicar su alcance y sus límites.

El siguiente trabajo es la fase 6: registro de compradores, preparación por vendedor y supervisión administrativa.
