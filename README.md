# Trade-E

Demostración de comercio electrónico con múltiples vendedores en Bolivia. Angular presenta la interfaz, una API en TypeScript gestiona las operaciones y PostgreSQL conserva los datos. Los importes se expresan en bolivianos (BOB).

## Estado actual

Fase 3 preparada y verificada localmente. Existe una portada Angular conectada a la API, configuración de VS Code, base de datos con migraciones, datos ficticios y autenticación básica por sesiones.

El catálogo completo, el carrito, la creación de pedidos y los pagos simulados de la aplicación Angular se implementarán en las fases 4 a 6. El prototipo de la fase 2 permite explorar esos recorridos con estado local independiente; no escribe en PostgreSQL.

## Inicio rápido en Windows

Requisitos: Node.js 22 o superior para el ejecutor inicial, PostgreSQL 17 instalado, tar.exe de Windows y conexión a Internet para la primera preparación. Git ya está configurado para este repositorio.

Desde la raíz del proyecto, ejecutar:

```powershell
node scripts/trade-e.mjs setup
node scripts/trade-e.mjs dev
```

La primera orden descarga y verifica Node.js local si falta, instala dependencias mediante npm ci, conserva o genera .env, inicia el clúster exclusivo de PostgreSQL, aplica migraciones y carga datos ficticios sin sobrescribirlos. La segunda inicia interfaz y API; Ctrl+C detiene ambos procesos.

- Interfaz: http://localhost:4200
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

Repetir la carga conserva las cuentas y sus contraseñas existentes. Cambiar DEMO_PASSWORD después de la primera carga no cambia las derivaciones almacenadas. El formulario Angular de acceso se incorporará en la fase 6; el acceso del prototipo continúa siendo ficticio.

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

Las pruebas requieren la base aislada iniciada, migrada y cargada. Solo limpian las sesiones que crean y revierten las modificaciones de prueba. No ejecutarlas contra una base de producción.

También existen db:migrate, db:seed y build:contracts. Las migraciones ya aplicadas no se editan; se añaden nuevos archivos. Los contratos deben recompilarse si se modifican durante una sesión de desarrollo.

En VS Code, Ejecutar tarea ofrece desarrollar, compilar, pruebas e iniciar PostgreSQL. La depuración incluye la API y Edge; iniciar la base antes de depurar y la interfaz antes de abrir su depurador. Las extensiones recomendadas se declaran sin instalarlas automáticamente.

## Validación realizada

- Compilación de contratos, API y Angular de producción correcta.
- Análisis estático y comprobación estricta de tipos correctos.
- Catorce pruebas de integración correctas.
- Migraciones, carga y comprobación de rol limitado correctas: 5 usuarios, 3 tiendas, 4 categorías y 18 productos.
- Comunicación HTTP mediante Angular y su proxy correcta; base disponible y prototipo accesible.
- Auditoría npm sin avisos de vulnerabilidad en la comprobación de esta fase.

Las pruebas todavía no cubren la compra Angular completa, concurrencia de reservas ni una revisión visual móvil. El detalle de lo implementado y pendiente está en la documentación de arquitectura.

## Documentación y convenciones

- [Fase 1: alcance](docs/fase-1-alcance.md).
- [Fase 2: diseño](docs/fase-2-diseno.md) y [prototipo navegable](docs/diseno/prototipo.html).
- [Fase 3: arquitectura](docs/fase-3-arquitectura.md).
- [API HTTP](docs/api.md).
- [Modelo de datos y migraciones](database/README.md).
- [Estándares de desarrollo en español](docs/estandares-desarrollo.md) e [instrucciones del repositorio](AGENTS.md).

Documentar propósito, contratos, reglas y decisiones junto con cada cambio. Mantener responsabilidades separadas y no incluir secretos en código, comentarios o ejemplos. Las comprobaciones deben comunicar su alcance y sus límites.

El siguiente trabajo es la fase 4: catálogo completo y gestión de publicaciones por vendedor.
