/** Contratos HTTP del catálogo público y la edición por vendedor. Cada mutación deriva su tienda de la sesión verificada por el servidor. */
import { FastifyInstance } from 'fastify';
import { Pool } from 'pg';
import {
  CATALOG_LIMITS,
  CatalogQuery,
  ImageUpload,
  ProductUpdate,
  ProductWrite,
} from '@trade-e/contracts';
import { AuthService } from '../auth/auth.service.js';
import { SESSION_COOKIE } from '../auth/auth.routes.js';
import { ApiFailure } from '../../core/failure.js';
import { CatalogRepository } from './catalog.repository.js';
import { CatalogService } from './catalog.service.js';

const idParams = {
  type: 'object',
  required: ['id'],
  additionalProperties: false,
  properties: { id: { type: 'string', format: 'uuid' } },
};
const queryProperties = {
  q: { type: 'string', maxLength: 100 },
  category: { type: 'string', pattern: '^[a-z0-9-]{1,40}$' },
  store: { type: 'string', format: 'uuid' },
  minPriceCents: { type: 'string', pattern: '^\\d{1,9}$' },
  maxPriceCents: { type: 'string', pattern: '^\\d{1,9}$' },
  sort: { type: 'string', enum: ['default', 'price-asc', 'price-desc'] },
  page: { type: 'string', pattern: '^[1-9]\\d{0,6}$' },
  pageSize: { type: 'string', pattern: '^[1-9]\\d{0,2}$' },
};
const querySchema = { type: 'object', additionalProperties: false, properties: queryProperties };
const writeProperties = {
  name: { type: 'string', minLength: 1, maxLength: CATALOG_LIMITS.name },
  description: { type: 'string', minLength: 1, maxLength: CATALOG_LIMITS.description },
  categoryId: { type: 'string', pattern: '^[a-z0-9-]{1,40}$' },
  imagePath: { type: 'string', maxLength: 100 },
  priceCents: { type: 'integer', minimum: 1, maximum: CATALOG_LIMITS.priceCents },
  stock: { type: 'integer', minimum: 0, maximum: CATALOG_LIMITS.stock },
  published: { type: 'boolean' },
};
const writeSchema = {
  type: 'object',
  additionalProperties: false,
  required: Object.keys(writeProperties),
  properties: writeProperties,
};

/**
 * Registra consultas públicas, imágenes y escrituras propias, con errores uniformes.
 * @param app Servidor con protección de origen, cookies y errores ya configurados.
 * @param pool Conexión de ejecución con permisos de catálogo por columna.
 * @param auth Servicio común de sesiones; los guardas de Angular no sustituyen estas comprobaciones.
 */
export function registerCatalogRoutes(app: FastifyInstance, pool: Pool, auth: AuthService): void {
  const repository = new CatalogRepository(pool);
  const catalog = new CatalogService(repository);
  // GET públicos: filtros y fichas; datos inválidos 400, recursos ocultos o ausentes 404.
  app.get('/api/catalog/options', async () => repository.options());
  app.get<{ Querystring: CatalogQuery }>(
    '/api/products',
    { schema: { querystring: querySchema } },
    async (request) => repository.list(catalog.criteria(request.query)),
  );
  app.get<{ Params: { id: string } }>(
    '/api/products/:id',
    { schema: { params: idParams } },
    async (request) => {
      const product = await repository.product(request.params.id);
      if (!product) throw new ApiFailure(404, 'NOT_FOUND', 'El producto no está disponible.');
      return product;
    },
  );
  app.get('/api/stores', async () => ({ items: (await repository.options()).stores }));
  app.get<{ Params: { id: string } }>(
    '/api/stores/:id',
    { schema: { params: idParams } },
    async (request) => {
      const store = await repository.publicStore(request.params.id);
      if (!store) throw new ApiFailure(404, 'NOT_FOUND', 'La tienda no está disponible.');
      return store;
    },
  );

  // Lecturas y edición de vendedor: 401 sin sesión, 403 por perfil, 404 para recursos ajenos.
  app.get<{ Querystring: CatalogQuery }>(
    '/api/seller/products',
    {
      schema: {
        querystring: {
          ...querySchema,
          properties: Object.fromEntries(
            Object.entries(queryProperties).filter(([key]) => key !== 'store'),
          ),
        },
      },
    },
    async (request) => {
      const user = await auth.requireSession(request.cookies[SESSION_COOKIE], ['seller']);
      return catalog.sellerList(user.storeId!, request.query);
    },
  );
  app.get<{ Params: { id: string } }>(
    '/api/seller/products/:id',
    { schema: { params: idParams } },
    async (request) => {
      const user = await auth.requireSession(request.cookies[SESSION_COOKIE], ['seller']);
      const product = await repository.product(request.params.id, user.storeId!);
      if (!product) throw new ApiFailure(404, 'NOT_FOUND', 'La publicación no está disponible.');
      return product;
    },
  );
  // POST devuelve 201. PUT exige versión y devuelve 409 si cambió el producto o hay reservas incompatibles.
  app.post<{ Body: ProductWrite }>(
    '/api/seller/products',
    { schema: { body: writeSchema } },
    async (request, reply) => {
      const user = await auth.requireSession(request.cookies[SESSION_COOKIE], ['seller']);
      const product = await repository.create(user.storeId!, catalog.normalize(request.body));
      return reply.code(201).send(product);
    },
  );
  app.put<{ Params: { id: string }; Body: ProductUpdate }>(
    '/api/seller/products/:id',
    {
      schema: {
        params: idParams,
        body: {
          ...writeSchema,
          required: [...writeSchema.required, 'expectedVersion'],
          properties: {
            ...writeProperties,
            expectedVersion: { type: 'integer', minimum: 1, maximum: 2147483646 },
          },
        },
      },
    },
    async (request) => {
      const user = await auth.requireSession(request.cookies[SESSION_COOKIE], ['seller']);
      return catalog.update(request.params.id, user.storeId!, request.body);
    },
  );
  // La imagen sigue usando JSON y Origin. El límite ampliado solo afecta esta ruta.
  app.post<{ Body: ImageUpload }>(
    '/api/seller/images',
    {
      bodyLimit: 3 * 1024 * 1024,
      config: { rateLimit: { max: 20, timeWindow: '1 minute' } },
      schema: {
        body: {
          type: 'object',
          additionalProperties: false,
          required: ['contentType', 'base64'],
          properties: {
            contentType: { type: 'string', enum: ['image/png', 'image/jpeg', 'image/webp'] },
            base64: {
              type: 'string',
              minLength: 1,
              maxLength: Math.ceil(CATALOG_LIMITS.imageBytes / 3) * 4,
            },
          },
        },
      },
    },
    async (request, reply) => {
      const user = await auth.requireSession(request.cookies[SESSION_COOKIE], ['seller']);
      return reply.code(201).send(await catalog.upload(user.storeId!, request.body));
    },
  );
  // Un borrador de imagen solo lo ve su vendedor; una imagen vinculada a un producto público se comparte sin sesión.
  app.get<{ Params: { id: string } }>(
    '/api/media/:id',
    { schema: { params: idParams } },
    async (request, reply) => {
      let ownerStore: string | null = null;
      if (request.cookies[SESSION_COOKIE]) {
        try {
          const user = await auth.requireSession(request.cookies[SESSION_COOKIE]);
          if (user.role === 'seller') ownerStore = user.storeId;
        } catch (error) {
          if (!(error instanceof ApiFailure && error.statusCode === 401)) throw error;
        }
      }
      const image = await repository.image(request.params.id, ownerStore);
      if (!image) throw new ApiFailure(404, 'NOT_FOUND', 'La imagen no está disponible.');
      return reply.type(image.contentType).send(image.bytes);
    },
  );
}
