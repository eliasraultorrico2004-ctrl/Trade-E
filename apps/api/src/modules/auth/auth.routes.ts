/** Contratos HTTP de registro de compradores, acceso, sesión y cierre. El origen se valida antes de cada mutación y la cookie nunca expone el token al JSON público. */
import { FastifyInstance } from 'fastify';
import { LoginRequest, RegisterRequest, SessionResponse } from '@trade-e/contracts';
import { ApiConfig } from '../../config.js';
import { AuthService, SESSION_SECONDS } from './auth.service.js';

export const SESSION_COOKIE = 'trade_e_session';

/**
 * Registra las operaciones básicas de sesión con cookie HttpOnly y vencimiento fijo.
 * @param app Servidor HTTP con soporte de cookies y límite de peticiones ya registrado.
 * @param auth Servicio que aplica las reglas de autenticación.
 * @param config Origen y política de seguridad de la cookie.
 */
export function registerAuthRoutes(
  app: FastifyInstance,
  auth: AuthService,
  config: ApiConfig,
): void {
  const cookieOptions = {
    httpOnly: true,
    sameSite: 'strict' as const,
    secure: config.secureCookies,
    path: '/api',
  };

  // POST /api/auth/register: únicamente comprador, cuenta y sesión atómicas; 201, 400, 409 o 429. No acepta role/storeId.
  app.post<{ Body: RegisterRequest }>(
    '/api/auth/register',
    {
      config: { rateLimit: { max: 5, timeWindow: '1 minute' } },
      schema: {
        body: {
          type: 'object',
          additionalProperties: false,
          required: ['name', 'email', 'password'],
          properties: {
            name: { type: 'string', minLength: 1, maxLength: 100 },
            email: { type: 'string', format: 'email', maxLength: 254 },
            password: { type: 'string', minLength: 12, maxLength: 128 },
          },
        },
      },
    },
    async (request, reply): Promise<SessionResponse> => {
      const session = await auth.register(request.body);
      reply.code(201).setCookie(SESSION_COOKIE, session.token, {
        ...cookieOptions,
        maxAge: SESSION_SECONDS,
        expires: session.expiresAt,
      });
      return { user: session.user };
    },
  );

  // POST /api/auth/login: acceso público, cuerpo JSON, respuesta 200 sin token; errores 400/401/403/429.
  app.post<{ Body: LoginRequest }>(
    '/api/auth/login',
    {
      config: { rateLimit: { max: 10, timeWindow: '1 minute' } },
      schema: {
        body: {
          type: 'object',
          additionalProperties: false,
          required: ['email', 'password'],
          properties: {
            email: { type: 'string', format: 'email', maxLength: 254 },
            password: { type: 'string', minLength: 1, maxLength: 128 },
          },
        },
      },
    },
    async (request, reply): Promise<SessionResponse> => {
      const session = await auth.login(request.body);
      reply.setCookie(SESSION_COOKIE, session.token, {
        ...cookieOptions,
        maxAge: SESSION_SECONDS,
        expires: session.expiresAt,
      });
      return { user: session.user };
    },
  );

  // GET /api/auth/me: devuelve solo la identidad de la cookie actual; 401 cuando no hay sesión vigente.
  app.get('/api/auth/me', async (request): Promise<SessionResponse> => ({
    user: await auth.requireSession(request.cookies[SESSION_COOKIE]),
  }));

  // POST /api/auth/logout: revocación persistente e idempotente de la sesión propia; respuesta vacía 204.
  app.post('/api/auth/logout', async (request, reply) => {
    await auth.logout(request.cookies[SESSION_COOKIE]);
    return reply.clearCookie(SESSION_COOKIE, cookieOptions).code(204).send();
  });
}
