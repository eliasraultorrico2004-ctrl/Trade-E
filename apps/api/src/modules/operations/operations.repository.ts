/** Persistencia operativa de fase 6: subpedidos propios, transiciones pagadas y supervisión administrativa. Las mutaciones no alteran pagos, contactos históricos ni inventario. */
import { Pool, PoolClient } from 'pg';
import {
  AdminProduct,
  AdminStore,
  AdvanceSuborder,
  FULFILLMENT_PATHS,
  FulfillmentStatus,
  OperationPage,
  PaymentStatus,
  ProductModeration,
  SellerSuborder,
  SellerSuborderSummary,
  StoreActivation,
} from '@trade-e/contracts';
import { withTransaction } from '../../core/database.js';
import { ApiFailure } from '../../core/failure.js';

const sellerSummary = `s.id,s.order_id AS "orderId",o.created_at AS "createdAt",s.delivery,s.status,p.status AS "paymentStatus",s.total_cents AS "totalCents"`;
const sellerJoins =
  'FROM trade_e.suborders s JOIN trade_e.orders o ON o.id=s.order_id JOIN trade_e.payments p ON p.order_id=o.id';
const storeColumns = 'id,name,city,pickup_point AS "pickupPoint",active,version';
const productColumns =
  'p.id,p.name,p.store_id AS "storeId",s.name AS "storeName",p.price_cents AS "priceCents",p.stock,p.reserved,p.published,p.moderated,p.version';
const pageSize = 20;

/** @param sub Resumen propio. @returns Próximo paso inmediato o null si aún no se pagó o se llegó al final. */
function withNext<
  T extends {
    delivery: 'ship' | 'pickup';
    status: FulfillmentStatus;
    paymentStatus: PaymentStatus;
  },
>(sub: T): T & { nextStatus: FulfillmentStatus | null } {
  const path = FULFILLMENT_PATHS[sub.delivery];
  const index = path.indexOf(sub.status);
  return {
    ...sub,
    nextStatus: sub.paymentStatus === 'approved' && index >= 0 ? (path[index + 1] ?? null) : null,
  };
}

/** Consultas con alcance explícito: la tienda procede de sesión; las acciones administrativas solo se registran bajo perfil admin. */
export class OperationsRepository {
  /** @param pool Grupo compartido de conexiones del rol API. */
  constructor(private readonly pool: Pool) {}

  /** Pagina SQL interno de confianza; parámetros y límites nunca se interpolan desde cadenas del usuario. */
  private async page<T>(sql: string, values: unknown[], page: number): Promise<OperationPage<T>> {
    const limit = values.length + 1;
    const result = await this.pool.query<{ items: T[]; total: number }>(
      `WITH filtered AS (${sql}), slice AS (SELECT * FROM filtered ORDER BY ordinal LIMIT $${limit} OFFSET $${limit + 1})
      SELECT COALESCE((SELECT json_agg(to_jsonb(slice)-'ordinal' ORDER BY ordinal) FROM slice),'[]'::json) AS items,(SELECT count(*)::int FROM filtered) AS total`,
      [...values, pageSize, (page - 1) * pageSize],
    );
    return { ...result.rows[0]!, page, pageSize };
  }

  /** @param storeId Tienda autenticada, incluida una tienda pausada. @param page Página desde uno. @param status Filtro opcional de preparación. @returns Solo resúmenes de subpedidos propios. */
  async sellerList(
    storeId: string,
    page: number,
    status?: FulfillmentStatus,
  ): Promise<OperationPage<SellerSuborderSummary>> {
    const result = await this.page<SellerSuborderSummary>(
      `SELECT ${sellerSummary},row_number() OVER(ORDER BY o.created_at DESC,s.id DESC) AS ordinal ${sellerJoins} WHERE s.store_id=$1 AND ($2::text IS NULL OR s.status::text=$2)`,
      [storeId, status ?? null],
      page,
    );
    return { ...result, items: result.items.map(withNext) };
  }

  /** @param id Subpedido. @param storeId Tienda de sesión. @param connection Conexión de transacción opcional. @returns Sus artículos y entrega, sin otras tiendas ni importe general. @throws 404 también para subpedidos ajenos. */
  async sellerDetail(
    id: string,
    storeId: string,
    connection: Pool | PoolClient = this.pool,
  ): Promise<SellerSuborder> {
    const result = await connection.query<SellerSuborder>(
      `SELECT ${sellerSummary},s.store_id AS "storeId",s.store_name AS "storeName",s.contact_name AS "contactName",s.contact_phone AS "contactPhone",s.city,s.address,s.pickup_point AS "pickupPoint",s.subtotal_cents AS "subtotalCents",s.delivery_fee_cents AS "deliveryFeeCents",
      (SELECT json_agg(json_build_object('productId',i.product_id,'name',i.product_name,'priceCents',i.unit_price_cents,'quantity',i.quantity,'totalCents',i.total_cents) ORDER BY i.product_id) FROM trade_e.order_items i WHERE i.suborder_id=s.id) AS items
      ${sellerJoins} WHERE s.id=$1 AND s.store_id=$2`,
      [id, storeId],
    );
    if (!result.rowCount)
      throw new ApiFailure(404, 'NOT_FOUND', 'El subpedido no está disponible.');
    return withNext(result.rows[0]!);
  }

  /**
   * Avanza exactamente un paso propio tras pago aprobado; repetir el mismo paso no genera otro avance.
   * @param id Subpedido. @param storeId Tienda autenticada. @param input Estado observado y siguiente explícito.
   * @returns Detalle confirmado. @throws 409 por pago pendiente/final rechazado o vista antigua; 400 por salto, retroceso o modalidad incompatible; 404 por recurso ajeno.
   */
  async advance(id: string, storeId: string, input: AdvanceSuborder): Promise<SellerSuborder> {
    return withTransaction(this.pool, async (client) => {
      // Pago antes de subpedido conserva el orden de bloqueo empleado por la resolución del comprador.
      const payment = await client.query<{ status: PaymentStatus }>(
        `SELECT p.status ${sellerJoins} WHERE s.id=$1 AND s.store_id=$2 FOR SHARE OF p`,
        [id, storeId],
      );
      if (!payment.rowCount)
        throw new ApiFailure(404, 'NOT_FOUND', 'El subpedido no está disponible.');
      if (payment.rows[0]!.status !== 'approved')
        throw new ApiFailure(
          409,
          'PAYMENT_NOT_APPROVED',
          'Solo puedes preparar un subpedido con pago aprobado.',
        );
      const locked = await client.query<{ status: FulfillmentStatus; delivery: 'ship' | 'pickup' }>(
        'SELECT status,delivery FROM trade_e.suborders WHERE id=$1 AND store_id=$2 FOR UPDATE',
        [id, storeId],
      );
      const current = locked.rows[0]!;
      const path = FULFILLMENT_PATHS[current.delivery];
      const index = path.indexOf(input.expectedStatus);
      if (index < 0 || path[index + 1] !== input.nextStatus)
        throw new ApiFailure(
          400,
          'INVALID_TRANSITION',
          'Avanza solo al siguiente estado de la modalidad elegida.',
        );
      if (current.status === input.nextStatus) return this.sellerDetail(id, storeId, client);
      if (current.status !== input.expectedStatus)
        throw new ApiFailure(
          409,
          'SUBORDER_CHANGED',
          'El subpedido cambió. Recarga su estado antes de avanzar.',
        );
      await client.query('UPDATE trade_e.suborders SET status=$3 WHERE id=$1 AND store_id=$2', [
        id,
        storeId,
        input.nextStatus,
      ]);
      return this.sellerDetail(id, storeId, client);
    });
  }

  /** @param page Página administrativa. @returns Tiendas activas y pausadas sin datos de cuenta. */
  stores(page: number): Promise<OperationPage<AdminStore>> {
    return this.page(
      `SELECT ${storeColumns},row_number() OVER(ORDER BY name,id) AS ordinal FROM trade_e.stores`,
      [],
      page,
    );
  }

  /** @param id Tienda supervisada. @param input Nuevo estado y revisión observada. @returns Estado actualizado; 409 si otra operación cambió la revisión, 404 si no existe. */
  async activate(id: string, input: StoreActivation): Promise<AdminStore> {
    const result = await this.pool.query<AdminStore>(
      `UPDATE trade_e.stores SET active=$2,version=version+1 WHERE id=$1 AND version=$3 RETURNING ${storeColumns}`,
      [id, input.active, input.expectedVersion],
    );
    if (!result.rowCount) {
      await this.conflict('stores', id);
    }
    return result.rows[0]!;
  }

  /** @param page Página administrativa. @param store Tienda opcional, incluidas pausadas. @param q Búsqueda literal sin tildes. @returns Publicaciones visibles, borradores y retiradas administrativamente. */
  products(page: number, store?: string, q = ''): Promise<OperationPage<AdminProduct>> {
    return this.page(
      `SELECT ${productColumns},row_number() OVER(ORDER BY p.created_at DESC,p.id DESC) AS ordinal FROM trade_e.products p JOIN trade_e.stores s ON s.id=p.store_id
      WHERE ($1::uuid IS NULL OR p.store_id=$1) AND strpos(lower(trade_e.unaccent(p.name)),lower(trade_e.unaccent($2::text)))>0`,
      [store ?? null, q.trim()],
      page,
    );
  }

  /** @param id Publicación. @param input Retirada/restauración y revisión actual. @returns Estado moderado sin modificar published, existencias o historial; 409 ante edición concurrente. */
  async moderate(id: string, input: ProductModeration): Promise<AdminProduct> {
    return withTransaction(this.pool, async (client) => {
      const result = await client.query(
        `UPDATE trade_e.products SET moderated=$2,version=version+1 WHERE id=$1 AND version=$3 RETURNING id`,
        [id, input.moderated, input.expectedVersion],
      );
      if (!result.rowCount) await this.conflict('products', id, client);
      const product = await client.query<AdminProduct>(
        `SELECT ${productColumns} FROM trade_e.products p JOIN trade_e.stores s ON s.id=p.store_id WHERE p.id=$1`,
        [id],
      );
      return product.rows[0]!;
    });
  }

  /** Distingue 404 de conflicto de revisión sin permitir elegir tablas desde una entrada HTTP. */
  private async conflict(
    table: 'stores' | 'products',
    id: string,
    connection: Pool | PoolClient = this.pool,
  ): Promise<never> {
    const exists = await connection.query(`SELECT 1 FROM trade_e.${table} WHERE id=$1`, [id]);
    throw new ApiFailure(
      exists.rowCount ? 409 : 404,
      exists.rowCount ? 'RESOURCE_CHANGED' : 'NOT_FOUND',
      exists.rowCount
        ? 'Los datos cambiaron. Recarga antes de guardar.'
        : 'El recurso no está disponible.',
    );
  }
}
