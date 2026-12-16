/** Rutas de carrito público y compras privadas. La sesión restringe comprador y propiedad; Origin y JSON se verifican en app.ts. Ninguna ruta cobra dinero real. */
import { FastifyInstance } from 'fastify';
import { Pool } from 'pg';
import { CartItem, CHECKOUT_LIMITS, CreateOrder, PaymentDecision } from '@trade-e/contracts';
import { AuthService } from '../auth/auth.service.js';
import { SESSION_COOKIE } from '../auth/auth.routes.js';
import { CheckoutRepository } from './checkout.repository.js';
import { normalizeItems, normalizeOrder } from './checkout.rules.js';

const items = {
  type: 'array',
  minItems: 1,
  maxItems: CHECKOUT_LIMITS.lines,
  items: {
    type: 'object',
    additionalProperties: false,
    required: ['productId', 'quantity'],
    properties: {
      productId: { type: 'string', format: 'uuid' },
      quantity: { type: 'integer', minimum: 1, maximum: CHECKOUT_LIMITS.quantity },
    },
  },
};
const params = {
  type: 'object',
  additionalProperties: false,
  required: ['id'],
  properties: { id: { type: 'string', format: 'uuid' } },
};
const deliveryProperties = {
  storeId: { type: 'string', format: 'uuid' },
  method: { type: 'string', enum: ['ship', 'pickup'] },
  contactName: { type: 'string', minLength: 1, maxLength: 100 },
  contactPhone: { type: 'string', maxLength: 20 },
  city: { type: 'string', maxLength: 50 },
  address: { type: 'string', maxLength: 250 },
};

/** @param app Servidor con cookies, protección de origen y errores. @param pool Rol con permisos de compra. @param auth Identidad real; el cuerpo no acepta buyerId, precios ni resultados pending. */
export function registerCheckoutRoutes(app: FastifyInstance, pool: Pool, auth: AuthService): void {
  const repository = new CheckoutRepository(pool);
  // Cotizar es público y no reserva; referencias retiradas se devuelven sin datos privados.
  app.post<{ Body: { items: CartItem[] } }>(
    '/api/cart/quote',
    {
      schema: {
        body: {
          type: 'object',
          additionalProperties: false,
          required: ['items'],
          properties: { items },
        },
      },
    },
    async (request) => repository.quote(normalizeItems(request.body.items)),
  );
  // 201 también en un reintento idempotente. 409 permite revisar sin guardar una compra parcial.
  app.post<{ Body: CreateOrder }>(
    '/api/orders',
    {
      bodyLimit: 64 * 1024,
      schema: {
        body: {
          type: 'object',
          additionalProperties: false,
          required: ['idempotencyKey', 'items', 'fingerprint', 'deliveries'],
          properties: {
            idempotencyKey: { type: 'string', format: 'uuid' },
            items,
            fingerprint: { type: 'string', pattern: '^[a-f0-9]{64}$' },
            deliveries: {
              type: 'array',
              minItems: 1,
              maxItems: CHECKOUT_LIMITS.lines,
              items: {
                type: 'object',
                additionalProperties: false,
                required: Object.keys(deliveryProperties),
                properties: deliveryProperties,
              },
            },
          },
        },
      },
    },
    async (request, reply) => {
      const user = await auth.requireSession(request.cookies[SESSION_COOKIE], ['buyer']);
      return reply.code(201).send(await repository.create(user.id, normalizeOrder(request.body)));
    },
  );
  app.get<{ Querystring: { page?: string } }>(
    '/api/orders',
    {
      schema: {
        querystring: {
          type: 'object',
          additionalProperties: false,
          properties: { page: { type: 'string', pattern: '^[1-9][0-9]{0,4}$' } },
        },
      },
    },
    async (request) => {
      const user = await auth.requireSession(request.cookies[SESSION_COOKIE], ['buyer']);
      return repository.list(user.id, Number(request.query.page ?? '1'));
    },
  );
  app.get<{ Params: { id: string } }>(
    '/api/orders/:id',
    { schema: { params } },
    async (request) => {
      const user = await auth.requireSession(request.cookies[SESSION_COOKIE], ['buyer']);
      return repository.detail(request.params.id, user.id);
    },
  );
  app.get<{ Params: { id: string } }>(
    '/api/orders/confirmation/:id',
    { schema: { params } },
    async (request) => {
      const user = await auth.requireSession(request.cookies[SESSION_COOKIE], ['buyer']);
      return repository.recover(request.params.id, user.id);
    },
  );
  // Una decisión final repetida devuelve 200; una resolución incompatible devuelve 409.
  app.post<{ Params: { id: string }; Body: { decision: PaymentDecision } }>(
    '/api/orders/:id/payment',
    {
      schema: {
        params,
        body: {
          type: 'object',
          additionalProperties: false,
          required: ['decision'],
          properties: { decision: { type: 'string', enum: ['approved', 'rejected', 'cancelled'] } },
        },
      },
    },
    async (request) => {
      const user = await auth.requireSession(request.cookies[SESSION_COOKIE], ['buyer']);
      return repository.resolve(request.params.id, user.id, request.body.decision);
    },
  );
}
