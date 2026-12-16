/** Persistencia del catálogo. Las consultas privadas incluyen siempre store_id y las públicas solo publicaciones de tiendas activas. */
import { randomUUID } from 'node:crypto';
import { Pool, PoolClient } from 'pg';
import {
  CatalogOptions,
  CatalogProduct,
  ProductPage,
  ProductUpdate,
  ProductWrite,
  SellerProduct,
  SellerStore,
  StoreDetails,
} from '@trade-e/contracts';
import { withTransaction } from '../../core/database.js';
import { ApiFailure } from '../../core/failure.js';

/** Criterios ya normalizados y acotados por el servicio antes de construir SQL. */
export interface SearchCriteria {
  q: string;
  category: string;
  store: string;
  min: number | null;
  max: number | null;
  sort: 'default' | 'price-asc' | 'price-desc';
  page: number;
  pageSize: number;
}

const PUBLIC_COLUMNS = `p.id,p.name,p.description,p.image_path AS "imagePath",p.price_cents AS "priceCents",(p.stock-p.reserved) AS available,
  json_build_object('id',c.id,'name',c.name) AS category,
  json_build_object('id',s.id,'name',s.name,'city',s.city) AS store`;
const PRIVATE_COLUMNS = `${PUBLIC_COLUMNS},p.stock,p.reserved,p.published,p.moderated,p.version`;
const JOINS =
  'FROM trade_e.products p JOIN trade_e.stores s ON s.id=p.store_id JOIN trade_e.categories c ON c.id=p.category_id';

/** Repositorio de lectura y escritura con permisos de ejecución limitados. */
export class CatalogRepository {
  /** @param pool Conexiones del rol de la API, nunca del propietario de migraciones. */
  constructor(private readonly pool: Pool) {}

  /**
   * Consulta páginas públicas o propias con búsqueda literal y orden estable.
   * @param criteria Filtros validados.
   * @param ownerStore Tienda de sesión; su presencia selecciona únicamente publicaciones propias, incluso borradores.
   * @returns Página y total consistentes dentro de una sola sentencia SQL.
   */
  list(criteria: SearchCriteria): Promise<ProductPage<CatalogProduct>>;
  list(criteria: SearchCriteria, ownerStore: string): Promise<ProductPage<SellerProduct>>;
  async list(
    criteria: SearchCriteria,
    ownerStore?: string,
  ): Promise<ProductPage<CatalogProduct | SellerProduct>> {
    const values: unknown[] = [];
    const conditions: string[] = [];
    const bind = (value: unknown): string => {
      values.push(value);
      return `$${values.length}`;
    };
    if (ownerStore) conditions.push(`p.store_id=${bind(ownerStore)}::uuid`);
    else conditions.push('p.published', 'NOT p.moderated', 's.active');
    if (criteria.q)
      conditions.push(
        `strpos(lower(trade_e.unaccent(p.name)),lower(trade_e.unaccent(${bind(criteria.q)}::text)))>0`,
      );
    if (criteria.category) conditions.push(`p.category_id=${bind(criteria.category)}`);
    if (!ownerStore && criteria.store) conditions.push(`p.store_id=${bind(criteria.store)}::uuid`);
    if (criteria.min !== null) conditions.push(`p.price_cents>=${bind(criteria.min)}`);
    if (criteria.max !== null) conditions.push(`p.price_cents<=${bind(criteria.max)}`);
    const sort =
      criteria.sort === 'price-asc'
        ? 'p.price_cents ASC,p.id ASC'
        : criteria.sort === 'price-desc'
          ? 'p.price_cents DESC,p.id ASC'
          : 'p.created_at DESC,p.id ASC';
    const limit = bind(criteria.pageSize);
    const offset = bind((criteria.page - 1) * criteria.pageSize);
    // El agregado conserva el total incluso al solicitar una página más allá de la última.
    // Solo el orden se interpola desde opciones cerradas; todos los datos recibidos son parámetros.
    const result = await this.pool.query<{
      items: (CatalogProduct | SellerProduct)[];
      total: number;
    }>(
      `WITH filtered AS (SELECT ${ownerStore ? PRIVATE_COLUMNS : PUBLIC_COLUMNS},row_number() OVER (ORDER BY ${sort}) AS ordinal ${JOINS} WHERE ${conditions.join(' AND ')}),
       page AS (SELECT * FROM filtered ORDER BY ordinal LIMIT ${limit} OFFSET ${offset})
       SELECT COALESCE((SELECT json_agg(to_jsonb(page)-'ordinal' ORDER BY ordinal) FROM page),'[]'::json) AS items,
       (SELECT count(*)::int FROM filtered) AS total`,
      values,
    );
    return {
      items: result.rows[0]?.items ?? [],
      total: result.rows[0]?.total ?? 0,
      page: criteria.page,
      pageSize: criteria.pageSize,
    };
  }

  /** @returns Categorías compartidas y tiendas públicas activas, sin cuentas internas. */
  async options(): Promise<CatalogOptions> {
    const [categories, stores] = await Promise.all([
      this.pool.query('SELECT id,name FROM trade_e.categories ORDER BY name'),
      this.pool.query('SELECT id,name,city FROM trade_e.stores WHERE active ORDER BY name'),
    ]);
    return { categories: categories.rows, stores: stores.rows };
  }

  /**
   * @param id Tienda pública.
   * @returns Detalle de una tienda activa o null.
   */
  async publicStore(id: string): Promise<StoreDetails | null> {
    const result = await this.pool.query<StoreDetails>(
      `SELECT s.id,s.name,s.city,s.pickup_point AS "pickupPoint",count(p.id)::int AS "productCount" FROM trade_e.stores s LEFT JOIN trade_e.products p ON p.store_id=s.id AND p.published AND NOT p.moderated WHERE s.id=$1 AND s.active GROUP BY s.id`,
      [id],
    );
    return result.rows[0] ?? null;
  }

  /**
   * @param id Tienda obtenida de sesión.
   * @returns Contexto operativo propio, incluido estado de pausa.
   */
  async sellerStore(id: string): Promise<SellerStore | null> {
    const result = await this.pool.query<SellerStore>(
      'SELECT id,name,city,active FROM trade_e.stores WHERE id=$1',
      [id],
    );
    return result.rows[0] ?? null;
  }

  /**
   * Obtiene una publicación pública o una ficha de propietario.
   * @param id Publicación solicitada.
   * @param storeId Tienda de sesión para una lectura privada.
   * @param connection Conexión transaccional opcional que mantiene el bloqueo de una escritura.
   * @returns Publicación o null sin distinguir una publicación ajena de una inexistente.
   */
  product(id: string): Promise<CatalogProduct | null>;
  product(
    id: string,
    storeId: string,
    connection?: Pool | PoolClient,
  ): Promise<SellerProduct | null>;
  async product(
    id: string,
    storeId?: string,
    connection: Pool | PoolClient = this.pool,
  ): Promise<CatalogProduct | SellerProduct | null> {
    const result = await connection.query<CatalogProduct | SellerProduct>(
      `SELECT ${storeId ? PRIVATE_COLUMNS : PUBLIC_COLUMNS} ${JOINS} WHERE p.id=$1 AND ${storeId ? 'p.store_id=$2' : 'p.published AND NOT p.moderated AND s.active'}`,
      [id, ...(storeId ? [storeId] : [])],
    );
    return result.rows[0] ?? null;
  }

  /**
   * Valida referencias antes de escribir, sin aceptar imágenes de otra tienda.
   * @param client Conexión de la escritura.
   * @param storeId Propietario autenticado.
   * @param input Campos previamente normalizados.
   * @throws ApiFailure 400 para una categoría o referencia de imagen inexistente o ajena.
   */
  private async validateReferences(
    client: PoolClient,
    storeId: string,
    input: ProductWrite,
  ): Promise<void> {
    if (
      !(await client.query('SELECT 1 FROM trade_e.categories WHERE id=$1', [input.categoryId]))
        .rowCount
    )
      throw new ApiFailure(400, 'INVALID_CATEGORY', 'Selecciona una categoría disponible.');
    if (input.imagePath.startsWith('/api/media/')) {
      const asset = input.imagePath.slice('/api/media/'.length);
      if (
        !(
          await client.query('SELECT 1 FROM trade_e.media_assets WHERE id=$1 AND store_id=$2', [
            asset,
            storeId,
          ])
        ).rowCount
      )
        throw new ApiFailure(400, 'INVALID_IMAGE', 'La imagen no está disponible para tu tienda.');
    }
  }

  /**
   * @param storeId Tienda de sesión.
   * @param input Datos editables.
   * @returns Publicación creada en una transacción corta.
   */
  async create(storeId: string, input: ProductWrite): Promise<SellerProduct> {
    return withTransaction(this.pool, async (client) => {
      await this.validateReferences(client, storeId, input);
      const id = randomUUID();
      await client.query(
        'INSERT INTO trade_e.products(id,store_id,category_id,name,description,image_path,price_cents,stock,published) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)',
        [
          id,
          storeId,
          input.categoryId,
          input.name,
          input.description,
          input.imagePath,
          input.priceCents,
          input.stock,
          input.published,
        ],
      );
      return (await this.product(id, storeId, client))!;
    });
  }

  /**
   * Actualiza solo una publicación propia, exigiendo revisión y existencias suficientes.
   * @param id Publicación.
   * @param storeId Tienda de sesión.
   * @param input Campos editables y versión que vio el formulario.
   * @returns Publicación con revisión incrementada.
   * @throws ApiFailure 404 para un recurso ajeno o inexistente; 409 ante cambios simultáneos o reservas.
   */
  async update(id: string, storeId: string, input: ProductUpdate): Promise<SellerProduct> {
    return withTransaction(this.pool, async (client) => {
      const current = await this.product(id, storeId, client);
      if (!current) throw new ApiFailure(404, 'NOT_FOUND', 'La publicación no está disponible.');
      await this.validateReferences(client, storeId, input);
      const changed = await client.query(
        `UPDATE trade_e.products SET name=$1,description=$2,category_id=$3,image_path=$4,price_cents=$5,stock=$6,published=$7,version=version+1 WHERE id=$8 AND store_id=$9 AND version=$10 AND reserved<=$6 RETURNING id`,
        [
          input.name,
          input.description,
          input.categoryId,
          input.imagePath,
          input.priceCents,
          input.stock,
          input.published,
          id,
          storeId,
          input.expectedVersion,
        ],
      );
      if (!changed.rowCount)
        throw new ApiFailure(
          409,
          'PRODUCT_CHANGED',
          'La publicación cambió o sus reservas superan las existencias indicadas. Recarga sus datos antes de guardar.',
        );
      return (await this.product(id, storeId, client))!;
    });
  }

  /**
   * @param storeId Propietario.
   * @param contentType Tipo raster comprobado.
   * @param bytes Contenido acotado.
   * @param digest SHA-256.
   * @returns Identificador reutilizable de la imagen.
   */
  async saveImage(
    storeId: string,
    contentType: string,
    bytes: Buffer,
    digest: string,
  ): Promise<string> {
    const inserted = await this.pool.query<{ id: string }>(
      'INSERT INTO trade_e.media_assets(id,store_id,content_type,bytes,digest) VALUES ($1,$2,$3,$4,$5) ON CONFLICT(store_id,digest) DO NOTHING RETURNING id',
      [randomUUID(), storeId, contentType, bytes, digest],
    );
    if (inserted.rows[0]) return inserted.rows[0].id;
    const existing = await this.pool.query<{ id: string }>(
      'SELECT id FROM trade_e.media_assets WHERE store_id=$1 AND digest=$2',
      [storeId, digest],
    );
    return existing.rows[0]!.id;
  }

  /**
   * @param id Imagen.
   * @param ownerStore Tienda del vendedor que solicita vista previa, si corresponde.
   * @returns Bytes públicos vinculados o borrador propio; null para el resto.
   */
  async image(
    id: string,
    ownerStore: string | null,
  ): Promise<{ contentType: string; bytes: Buffer } | null> {
    const result = await this.pool.query<{ contentType: string; bytes: Buffer }>(
      `SELECT a.content_type AS "contentType",a.bytes FROM trade_e.media_assets a WHERE a.id=$1 AND (a.store_id=$2::uuid OR EXISTS(SELECT 1 FROM trade_e.products p JOIN trade_e.stores s ON s.id=p.store_id WHERE p.image_path='/api/media/'||a.id::text AND p.published AND NOT p.moderated AND s.active))`,
      [id, ownerStore],
    );
    return result.rows[0] ?? null;
  }
}
