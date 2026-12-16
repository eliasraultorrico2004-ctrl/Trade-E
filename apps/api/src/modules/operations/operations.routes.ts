/** Endpoints de fase 6 con separación de perfiles. Las lecturas administrativas son explícitas y nunca se mezclan con la resolución del pago del comprador. */
import { FastifyInstance } from 'fastify';
import { Pool } from 'pg';
import {
  AdvanceSuborder,
  FULFILLMENT_LABELS,
  FulfillmentStatus,
  ProductModeration,
  StoreActivation,
} from '@trade-e/contracts';
import { AuthService } from '../auth/auth.service.js';
import { SESSION_COOKIE } from '../auth/auth.routes.js';
import { CheckoutRepository } from '../checkout/checkout.repository.js';
import { OperationsRepository } from './operations.repository.js';

const id = { type: 'string', format: 'uuid' };
const params = {
  type: 'object',
  additionalProperties: false,
  required: ['id'],
  properties: { id },
};
const page = { type: 'string', pattern: '^[1-9][0-9]{0,4}$' };
const status = { type: 'string', enum: Object.keys(FULFILLMENT_LABELS) };
const version = { type: 'integer', minimum: 1, maximum: 2147483646 };

/** @param app Servidor protegido por Origin y JSON. @param pool Rol API con permisos de registro y moderación. @param auth Sesiones que aportan identidad y tienda; ninguna ruta acepta role o store owner elegidos por el navegador. */
export function registerOperationsRoutes(
  app: FastifyInstance,
  pool: Pool,
  auth: AuthService,
): void {
  const operations = new OperationsRepository(pool);
  const orders = new CheckoutRepository(pool);
  app.get<{ Querystring: { page?: string; status?: FulfillmentStatus } }>(
    '/api/seller/suborders',
    {
      schema: {
        querystring: { type: 'object', additionalProperties: false, properties: { page, status } },
      },
    },
    async (request) => {
      const user = await auth.requireSession(request.cookies[SESSION_COOKIE], ['seller']);
      return operations.sellerList(
        user.storeId!,
        Number(request.query.page ?? 1),
        request.query.status,
      );
    },
  );
  app.get<{ Params: { id: string } }>(
    '/api/seller/suborders/:id',
    { schema: { params } },
    async (request) => {
      const user = await auth.requireSession(request.cookies[SESSION_COOKIE], ['seller']);
      return operations.sellerDetail(request.params.id, user.storeId!);
    },
  );
  // PATCH requiere estado previo y siguiente; 200 en avance/reintento, 400 por salto, 409 por pago o revisión, 404 por otro vendedor.
  app.patch<{ Params: { id: string }; Body: AdvanceSuborder }>(
    '/api/seller/suborders/:id/status',
    {
      schema: {
        params,
        body: {
          type: 'object',
          additionalProperties: false,
          required: ['expectedStatus', 'nextStatus'],
          properties: { expectedStatus: status, nextStatus: status },
        },
      },
    },
    async (request) => {
      const user = await auth.requireSession(request.cookies[SESSION_COOKIE], ['seller']);
      return operations.advance(request.params.id, user.storeId!, request.body);
    },
  );
  app.get<{ Querystring: { page?: string } }>(
    '/api/admin/stores',
    {
      schema: {
        querystring: { type: 'object', additionalProperties: false, properties: { page } },
      },
    },
    async (request) => {
      await auth.requireSession(request.cookies[SESSION_COOKIE], ['admin']);
      return operations.stores(Number(request.query.page ?? 1));
    },
  );
  app.patch<{ Params: { id: string }; Body: StoreActivation }>(
    '/api/admin/stores/:id/activation',
    {
      schema: {
        params,
        body: {
          type: 'object',
          additionalProperties: false,
          required: ['active', 'expectedVersion'],
          properties: { active: { type: 'boolean' }, expectedVersion: version },
        },
      },
    },
    async (request) => {
      await auth.requireSession(request.cookies[SESSION_COOKIE], ['admin']);
      return operations.activate(request.params.id, request.body);
    },
  );
  app.get<{ Querystring: { page?: string; store?: string; q?: string } }>(
    '/api/admin/products',
    {
      schema: {
        querystring: {
          type: 'object',
          additionalProperties: false,
          properties: { page, store: id, q: { type: 'string', maxLength: 100 } },
        },
      },
    },
    async (request) => {
      await auth.requireSession(request.cookies[SESSION_COOKIE], ['admin']);
      return operations.products(
        Number(request.query.page ?? 1),
        request.query.store,
        request.query.q,
      );
    },
  );
  app.patch<{ Params: { id: string }; Body: ProductModeration }>(
    '/api/admin/products/:id/moderation',
    {
      schema: {
        params,
        body: {
          type: 'object',
          additionalProperties: false,
          required: ['moderated', 'expectedVersion'],
          properties: { moderated: { type: 'boolean' }, expectedVersion: version },
        },
      },
    },
    async (request) => {
      await auth.requireSession(request.cookies[SESSION_COOKIE], ['admin']);
      return operations.moderate(request.params.id, request.body);
    },
  );
  // Solo supervisión: admin no tiene endpoint de pago ni de preparación en nombre del vendedor.
  app.get<{ Querystring: { page?: string } }>(
    '/api/admin/orders',
    {
      schema: {
        querystring: { type: 'object', additionalProperties: false, properties: { page } },
      },
    },
    async (request) => {
      await auth.requireSession(request.cookies[SESSION_COOKIE], ['admin']);
      return orders.inspectList(Number(request.query.page ?? 1));
    },
  );
  app.get<{ Params: { id: string } }>(
    '/api/admin/orders/:id',
    { schema: { params } },
    async (request) => {
      await auth.requireSession(request.cookies[SESSION_COOKIE], ['admin']);
      return orders.inspect(request.params.id);
    },
  );
}
