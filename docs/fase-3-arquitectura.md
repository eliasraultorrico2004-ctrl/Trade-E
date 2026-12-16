# Fase 3: arquitectura y preparación

Estado: base técnica implementada y verificada localmente. El catálogo comercial, el carrito persistente y los casos de compra todavía pertenecen a las fases 4 a 6.

Este documento registra el cierre de la fase 3. El catálogo, los permisos adicionales y la pantalla de acceso incorporados después se describen en la [fase 4](fase-4-catalogo.md); el estado actual se resume en el README.

## 1. Decisiones de arquitectura

Trade-E utiliza un repositorio con espacios de trabajo npm y un backend organizado por módulos. Se mantienen una interfaz Angular, una API HTTP y una base PostgreSQL. Esta separación permite compartir contratos en TypeScript sin enviar acceso a datos o secretos al navegador.

```mermaid
flowchart LR
  Navegador[Angular: interfaz] -->|HTTP de mismo origen /api| API[Fastify: casos de uso y permisos]
  API -->|Pool pg: consultas parametrizadas| DB[(PostgreSQL: trade_e)]
  Contratos[Contratos públicos TypeScript] -.-> Navegador
  Contratos -.-> API
  Migraciones[Migraciones y datos ficticios] -->|Rol propietario local| DB
```

| Decisión       | Elección y motivo                                                                                                                               |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Organización   | Espacios de trabajo npm en un solo repositorio; evita introducir coordinación entre repositorios para una demostración.                         |
| Frontend       | Angular 22.3.3, componentes independientes, rutas diferidas y señales para estado visual local.                                                 |
| Backend        | Fastify 5.12.9 con TypeScript; composición explícita de rutas, servicios y repositorios, sin generadores ni dependencias de servicios externos. |
| Base de datos  | PostgreSQL 17 local; transacciones, restricciones y relaciones para pedidos de varias tiendas.                                                  |
| Acceso a datos | pg 8.23.1 y SQL parametrizado; las transacciones usan una única conexión. No se incorpora un mapeador de objetos a tablas en esta etapa.        |
| Contratos      | Paquete @trade-e/contracts; contiene tipos públicos, sin configuración, hashes o lógica de persistencia.                                        |
| Ejecución      | Node.js 24.24.0 y npm 11.21.3 dentro de .tools; no reemplazan las instalaciones globales.                                                       |
| TypeScript     | 6.0.3, compatible con Angular 22; versiones exactas y package-lock.json para instalaciones reproducibles.                                       |
| Estilos        | CSS compartido de producto, sin biblioteca de componentes adicional. El prototipo de la fase 2 se conserva como referencia.                     |
| Pruebas        | Ejecutor nativo de Node con tsx e integración real con PostgreSQL; compilador Angular para tipos y plantillas.                                  |

Se verificaron los requisitos con la [tabla oficial de compatibilidad Angular](https://angular.dev/reference/versions), las versiones publicadas en npm y la [distribución oficial de Node.js](https://nodejs.org/en/download). No se utilizan etiquetas de versiones preliminares.

## 2. Estructura y responsabilidades

```text
Trade-E/
├── apps/
│   ├── web/                  Interfaz Angular y recursos públicos
│   └── api/                  API Fastify
│       ├── src/core/         Errores y transacciones
│       ├── src/modules/auth/ Identidades, contraseñas y sesiones
│       ├── src/modules/platform/ Información pública inicial
│       └── test/             Integración de la base técnica
├── packages/contracts/       Contratos públicos compartidos
├── database/
│   ├── migrations/           SQL inmutable aplicado en orden
│   └── seeds/                Datos ficticios sin contraseñas
├── scripts/                  Preparación local y tareas de base de datos
├── docs/                     Alcance, diseño, arquitectura y API
└── .vscode/                  Tareas, depuración y recomendaciones
```

.tools, .local, .env, node_modules y dist son artefactos locales o privados y no se versionan. El paquete de contratos se compila antes del backend y de la interfaz. Si se modifican sus tipos durante el desarrollo, debe ejecutarse npm run build:contracts.

## 3. Qué existe al cerrar esta fase

| Área         | Implementado                                                                                           | Pendiente                                                                               |
| ------------ | ------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------- |
| Angular      | Portada con tiendas desde la API, estados de carga/error, página informativa y ruta no encontrada.     | Catálogo navegable, formularios de acceso comerciales, carrito y paneles completos.     |
| Navegación   | Rutas /, /demostracion y recuperación de rutas inexistentes; enlace al prototipo archivado.            | Rutas comerciales documentadas en la fase 2.                                            |
| API          | Salud, información pública, acceso, consulta y cierre de sesión, contexto de vendedor y administrador. | Registro público y operaciones de catálogo, compra y preparación.                       |
| Persistencia | Esquema, dos migraciones, rol de ejecución limitado y datos ficticios iniciales.                       | Escrituras comerciales y migraciones de sus permisos.                                   |
| Autorización | Perfil y tienda recuperados desde sesión persistida; rechazo de perfiles insuficientes.                | Restricciones por recurso en cada caso de uso que se añada.                             |
| Inventario   | Restricciones físicas de existencias y reservas, estructura de pedidos y detalles.                     | Transacciones de reserva, aprobación y liberación; pruebas de compradores concurrentes. |
| Pago         | Modelo persistente de un pago por pedido con importe coincidente.                                      | Operaciones HTTP del simulador y su interfaz Angular en la fase 5.                      |

El selector de perfil y los pagos del prototipo HTML siguen siendo interacciones locales del diseño. No controlan las sesiones de la API ni escriben en PostgreSQL.

## 4. Autenticación y permisos

### Identidad y contraseña

- Las cuentas de demostración tienen contraseñas generadas localmente mediante DEMO_PASSWORD. La carga inicial deriva cada contraseña con una sal independiente.
- La derivación utiliza scrypt con N=16384, r=8, p=1, sal aleatoria de 16 bytes y clave de 64 bytes. La versión del formato se guarda para permitir una futura actualización deliberada.
- La política para nuevas contraseñas es de 12 a 128 caracteres. El acceso admite contraseñas recibidas de hasta 128 caracteres; las cuentas nuevas se crearán mediante el registro de la fase 6.
- El correo se normaliza a minúsculas en la búsqueda; la base exige su forma normalizada y unicidad.
- Un correo inexistente y una contraseña errónea producen el mismo mensaje público. El acceso tiene un límite de diez intentos por IP y minuto en cada proceso.

### Sesiones

- Token opaco aleatorio de 32 bytes enviado únicamente en cookie HttpOnly, SameSite=Strict y ruta /api.
- Solo se guarda su huella SHA-256 en PostgreSQL; la respuesta JSON no contiene token ni contraseña.
- Vencimiento fijo de ocho horas, comprobado en cada consulta. El cierre elimina la sesión y es idempotente.
- Cookies Secure cuando WEB_ORIGIN usa HTTPS. Los orígenes HTTP externos y producción sin HTTPS se rechazan al iniciar.
- No hay renovación automática ni recuperación de contraseña. La eliminación periódica de sesiones expiradas se definirá en la operación de la fase 8; las expiradas ya se rechazan al autenticar.

### Autorización

- El navegador nunca elige un perfil mediante parámetros, cabeceras o cambios de interfaz. La API obtiene role y storeId desde la identidad persistida.
- El contexto de vendedor exige perfil seller y tienda asociada. Una tienda pausada puede seguir preparando pedidos anteriores.
- El contexto administrativo exige admin; no convierte al administrador en vendedor.
- Los futuros servicios de catálogo tomarán la tienda del vendedor autenticado. Las consultas por producto o subpedido deberán incluir esa tienda en su condición SQL.
- El comprador solo podrá consultar pedidos filtrados por su propia identidad. El administrador tendrá consultas explícitas de supervisión, sin reutilizar permisos de comprador o vendedor.

No se aplica seguridad por fila (RLS) en esta base local porque el navegador no tiene conexión a PostgreSQL. La autorización por recurso corresponde a la API y deberá probarse en cada módulo; las claves compuestas añaden integridad, pero no sustituyen permisos. Si en el futuro se permite acceso directo a datos mediante otro servicio, deberá revisarse esta decisión.

## 5. Protección HTTP y configuración

- Angular utiliza /api del mismo origen mediante proxy de desarrollo; no se habilita acceso entre orígenes mediante CORS.
- Las mutaciones requieren un encabezado Origin que coincida exactamente con WEB_ORIGIN, incluso cuando se hagan desde una herramienta de pruebas. Esta comprobación y SameSite forman la protección inicial contra falsificación de peticiones entre sitios (CSRF).
- Los cuerpos enviados deben ser JSON y respetar los esquemas de ruta; no se aceptan propiedades de rol añadidas al acceso. Se limita el tamaño del cuerpo a 16 KiB.
- Las respuestas de la API llevan no-store y no exponen detalles internos de errores. El registro del servidor oculta cookies, autorización y contraseñas.
- Los secretos se mantienen en .env; Angular no contiene variables de conexión ni importa configuración del servidor.
- DEMO_MODE debe ser true. La arquitectura no permite activar pagos reales modificando esta variable.
- Los puertos predeterminados son 4200 para Angular, 3000 para la API y 55432 para PostgreSQL. La API y PostgreSQL escuchan en la interfaz local configurada; PostgreSQL se fuerza a 127.0.0.1.

## 6. Inventario y compras: diseño que guiará la fase 5

El carrito no reservará unidades. Para crear un pedido se validará su contenido, se obtendrán bloqueos de productos en un orden estable por identificador y se comprobarán precios, publicación, tienda activa y stock menos reserved dentro de una transacción corta. Un fallo revertirá todos los subpedidos y las reservas.

La clave de idempotencia será única por comprador. Una repetición con el mismo cuerpo recuperará el pedido; una clave reutilizada con otro cuerpo se rechazará. El hash del cuerpo no se usará como mecanismo de autenticación.

La resolución del pago bloqueará primero su fila y luego las filas de productos en orden estable. Aprobar consumirá existencias y reservas; rechazar o cancelar solo liberará reservas. Un estado final no volverá a producir movimientos. La interfaz no enviará precios definitivos ni decidirá la tienda propietaria de un artículo.

La API operará todas las sentencias de una transacción con el mismo cliente, según la [documentación de node-postgres](https://node-postgres.com/features/transactions). Estas reglas de compra están diseñadas, no implementadas ni verificadas con concurrencia todavía.

## 7. Preparación reproducible

Consultar el [README](../README.md) para comandos completos y el [modelo de datos](../database/README.md) para las relaciones y migraciones.

El script de preparación de Node descarga el archivo oficial fijado en .node-version y compara su SHA-256 con el publicado en el mismo servidor. Esta comprobación detecta un archivo distinto; no se presenta como verificación de firma criptográfica independiente.

El ejecutor node scripts/trade-e.mjs funciona con la instalación global de Node existente y delega cada tarea al Node 24 local. La extracción usa tar.exe de Windows. Las tareas de VS Code llaman al mismo ejecutor; no requieren scripts PowerShell ni cambiar la política de ejecución del equipo.

PostgreSQL utiliza ejecutables existentes en Windows, crea un clúster exclusivo en .local/postgres y autentica mediante SCRAM-SHA-256. No toca los servicios ni las bases de otros proyectos. Las herramientas administrativas se restringen al destino trade_e en 127.0.0.1:55432.

La carga de datos utiliza INSERT con conflicto por identificador sin sobrescribir registros existentes. Cambiar DEMO_PASSWORD después de cargar cuentas no cambia sus contraseñas persistidas. Una rotación o restablecimiento será una operación explícita futura.

## 8. Verificaciones y límites

- Compilación de contratos, API y Angular de producción correcta; plantillas comprobadas en modo estricto.
- ESLint y comprobación de tipos de frontend y backend correctos.
- Catorce pruebas de integración correctas: sesiones reales, revocación, expiración, perfiles, origen, JSON, límite de intentos, derivaciones, rollback, permisos de base, restricciones de reservas/precios, importe del pago e integridad de tienda por artículo.
- Migraciones aplicadas y datos cargados: cinco usuarios, tres tiendas, cuatro categorías y dieciocho productos.
- Comprobación HTTP de Angular, proxy /api, disponibilidad de PostgreSQL y publicación del prototipo: respuestas 200 y conteos esperados.
- Auditoría npm realizada durante esta fase: cero avisos de vulnerabilidad reportados. Es un resultado puntual, no una garantía futura.

No se han verificado la compra Angular completa, concurrencia de reservas, capacidad de producción ni revisión visual móvil de la aplicación. Esas comprobaciones dependen de módulos y trabajo de fases posteriores.

## 9. Criterios de cierre

- [x] Seleccionar y fijar tecnologías compatibles.
- [x] Preparar estructura de frontend, backend y contratos.
- [x] Implementar configuración privada local y ejemplos sin secretos.
- [x] Crear modelo, migraciones y datos ficticios.
- [x] Definir autenticación, autorización e integridad de compras.
- [x] Implementar base de sesiones y permisos de perfil.
- [x] Preparar tareas y depuración para VS Code.
- [x] Compilar, analizar y ejecutar pruebas de integración.
- [x] Comprobar comunicación HTTP con la base de datos.
- [x] Documentar el funcionamiento real y las funciones pendientes.

El siguiente trabajo es la fase 4: catálogo completo y gestión de productos por vendedor sobre esta base.
