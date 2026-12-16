/** Composición de la API modular: configuración, errores, origen, registro/sesiones, catálogo, compra y operación con perfiles separados. No abre el puerto durante las pruebas. */
import Fastify, { FastifyError, FastifyInstance } from 'fastify';
import cookie from '@fastify/cookie';
import rateLimit from '@fastify/rate-limit';
import { Pool } from 'pg';
import { ApiConfig } from './config.js';
import { ApiFailure } from './core/failure.js';
import { AuthRepository } from './modules/auth/auth.repository.js';
import { AuthService } from './modules/auth/auth.service.js';
import { registerAuthRoutes, SESSION_COOKIE } from './modules/auth/auth.routes.js';
import { registerPlatformRoutes } from './modules/platform/platform.routes.js';
import { registerCatalogRoutes } from './modules/catalog/catalog.routes.js';
import { registerCheckoutRoutes } from './modules/checkout/checkout.routes.js';
import { registerOperationsRoutes } from './modules/operations/operations.routes.js';

/** Dependencias explícitas para crear servidores aislados en pruebas y cerrar sus recursos. */
export interface AppDependencies {
  config: ApiConfig;
  pool: Pool;
  logging?: boolean;
}

/**
 * Crea un servidor listo para inyección de peticiones o escucha HTTP.
 * La propiedad del pool pasa al servidor, que lo cierra mediante onClose.
 * @param dependencies Configuración y conexiones de esta instancia.
 * @returns Servidor con rutas registradas, sin escuchar todavía.
 */
export async function createApp({
  config,
  pool,
  logging = true,
}: AppDependencies): Promise<FastifyInstance> {
  const app = Fastify({
    bodyLimit: 16 * 1024,
    ajv: { customOptions: { removeAdditional: false, coerceTypes: false } },
    logger: logging
      ? {
          level: 'info',
          redact: [
            'req.headers.cookie',
            'req.headers.authorization',
            'res.headers["set-cookie"]',
            'req.body.password',
          ],
        }
      : false,
  });
  await app.register(cookie);
  await app.register(rateLimit, { global: false });
  const auth = new AuthService(new AuthRepository(pool));

  // SameSite y comprobación exacta de origen protegen las mutaciones del navegador.
  // El proxy de Angular conserva Origin; los consumidores no navegador también deben enviarlo.
  app.addHook('onRequest', async (request) => {
    if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(request.method)) {
      if (request.headers.origin !== config.webOrigin)
        throw new ApiFailure(403, 'ORIGIN_REJECTED', 'El origen de la petición no está permitido.');
      if (
        request.headers['content-type'] &&
        !request.headers['content-type'].startsWith('application/json')
      )
        throw new ApiFailure(415, 'JSON_REQUIRED', 'La petición debe usar contenido JSON.');
    }
  });
  app.addHook('onSend', async (_request, reply) => {
    reply.header('Cache-Control', 'no-store');
    reply.header('X-Content-Type-Options', 'nosniff');
    reply.header('Referrer-Policy', 'same-origin');
  });
  app.setErrorHandler((error, request, reply) => {
    if (error instanceof ApiFailure)
      return reply.code(error.statusCode).send({ code: error.code, message: error.message });
    const httpError = error instanceof Error ? (error as Partial<FastifyError>) : undefined;
    if (httpError?.validation)
      return reply
        .code(400)
        .send({ code: 'INVALID_REQUEST', message: 'Revisa los datos enviados.' });
    if (httpError?.statusCode === 429)
      return reply.code(429).send({
        code: 'TOO_MANY_REQUESTS',
        message: 'Demasiados intentos. Espera un minuto y vuelve a intentar.',
      });
    if (httpError?.statusCode && httpError.statusCode < 500)
      return reply
        .code(httpError.statusCode)
        .send({ code: 'INVALID_REQUEST', message: 'No se pudo interpretar la petición.' });
    request.log.error({ err: error }, 'No se pudo completar la operación.');
    return reply
      .code(500)
      .send({ code: 'INTERNAL_ERROR', message: 'No pudimos completar la operación.' });
  });
  app.setNotFoundHandler((_request, reply) =>
    reply.code(404).send({ code: 'NOT_FOUND', message: 'La ruta solicitada no existe.' }),
  );
  app.addHook('onClose', async () => {
    await pool.end();
  });

  // Salud pública sin metadatos privados: live no requiere DB; ready responde 503 si no puede consultar.
  app.get('/api/health/live', async () => ({ status: 'ok', demoMode: true }));
  app.get('/api/health/ready', async (_request, reply) => {
    try {
      await pool.query('SELECT 1');
      return { status: 'ok' };
    } catch {
      return reply
        .code(503)
        .send({ code: 'NOT_READY', message: 'El servicio no está disponible temporalmente.' });
    }
  });
  registerAuthRoutes(app, auth, config);
  registerPlatformRoutes(app, pool);
  registerCatalogRoutes(app, pool, auth);
  registerCheckoutRoutes(app, pool, auth);
  registerOperationsRoutes(app, pool, auth);
  // Contextos mínimos de perfil, conservados junto a las rutas comerciales.
  app.get('/api/seller/context', async (request) => ({
    user: await auth.requireSession(request.cookies[SESSION_COOKIE], ['seller']),
  }));
  app.get('/api/admin/context', async (request) => ({
    user: await auth.requireSession(request.cookies[SESSION_COOKIE], ['admin']),
  }));
  return app;
}
