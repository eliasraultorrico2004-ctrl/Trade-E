# API HTTP de Trade-E: base de la fase 3

Origen directo local: http://127.0.0.1:3000. Desde Angular se utiliza /api bajo http://localhost:4200 mediante proxy. Las rutas aquí descritas están implementadas; no existen todavía operaciones comerciales de compra o catálogo completo.

## Convenciones

- Cuerpos y respuestas JSON, salvo cierre de sesión 204 sin contenido.
- Las mutaciones requieren Origin igual a WEB_ORIGIN; el predeterminado es http://localhost:4200. Un origen distinto o ausente produce 403.
- Credenciales y cookies no se incluyen en registros ni en respuestas de error.
- Errores con estructura estable: code y message en español.
- Datos inválidos: 400; sin sesión: 401; perfil insuficiente: 403; ruta inexistente: 404; contenido no JSON: 415; exceso de intentos: 429; error interno: 500; falta de disponibilidad de base en readiness: 503.
- La autorización obtiene identidad, perfil y tienda desde la sesión; los encabezados enviados por el cliente no asignan permisos.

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
