/** Persistencia transaccional de compra. Bloquea filas en orden estable, conserva instantáneas y resuelve un pago exactamente una vez. Depende del rol SQL de las migraciones 004 y 005. */
import { randomUUID } from 'node:crypto';
import { Pool, PoolClient } from 'pg';
import {
  CartItem,
  CartQuote,
  CHECKOUT_LIMITS,
  CreateOrder,
  FulfillmentStatus,
  OrderDetails,
  OrderList,
  PaymentDecision,
  PaymentStatus,
  SHIPPING_FEE_CENTS,
} from '@trade-e/contracts';
import { ApiFailure } from '../../core/failure.js';
import { withTransaction } from '../../core/database.js';
import { fingerprint, orderStatus } from './checkout.rules.js';

/** Fila privada de inventario; sus campos de publicación no se exponen como parte del carrito público. */
interface InventoryRow {
  id: string;
  store_id: string;
  name: string;
  price_cents: number;
  stock: number;
  reserved: number;
  published: boolean;
  moderated: boolean;
  active: boolean;
  store_name: string;
  pickup_point: string;
}
const inventorySql = `SELECT p.id,p.store_id,p.name,p.price_cents,p.stock,p.reserved,p.published,p.moderated,s.active,s.name AS store_name,s.pickup_point
 FROM trade_e.products p JOIN trade_e.stores s ON s.id=p.store_id WHERE p.id=ANY($1::uuid[]) ORDER BY p.id`;
// Una sola sentencia da una instantánea consistente del pago y todos sus detalles.
const detailSql = `SELECT o.id,o.created_at AS "createdAt",o.currency,o.total_cents AS "totalCents",
 pay.status AS "paymentStatus",pay.resolved_at AS "resolvedAt",
 (SELECT json_agg(json_build_object('id',s.id,'storeId',s.store_id,'storeName',s.store_name,'delivery',s.delivery,'status',s.status,
 'contactName',s.contact_name,'contactPhone',s.contact_phone,'city',s.city,'address',s.address,'pickupPoint',s.pickup_point,
 'subtotalCents',s.subtotal_cents,'deliveryFeeCents',s.delivery_fee_cents,'totalCents',s.total_cents,
 'items',(SELECT json_agg(json_build_object('productId',i.product_id,'name',i.product_name,'priceCents',i.unit_price_cents,'quantity',i.quantity,'totalCents',i.total_cents) ORDER BY i.product_id)
 FROM trade_e.order_items i WHERE i.suborder_id=s.id)) ORDER BY s.store_id) FROM trade_e.suborders s WHERE s.order_id=o.id) AS suborders
 FROM trade_e.orders o JOIN trade_e.payments pay ON pay.order_id=o.id WHERE o.id=$1 AND ($2::uuid IS NULL OR o.buyer_id=$2)`;

/** Compras privadas por identidad; el comprador procede siempre de la sesión, nunca del cuerpo HTTP. */
export class CheckoutRepository {
  constructor(private readonly pool: Pool) {}

  /** @param key Confirmación del navegador. @param buyerId Identidad autenticada. @returns Pedido propio aunque la respuesta de creación se haya perdido. @throws 404 si la clave no tiene pedido de ese comprador. */
  async recover(key: string, buyerId: string): Promise<OrderDetails> {
    const result = await this.pool.query(
      'SELECT id FROM trade_e.orders WHERE buyer_id=$1 AND idempotency_key=$2',
      [buyerId, key],
    );
    if (!result.rowCount)
      throw new ApiFailure(404, 'NOT_FOUND', 'No existe un pedido para esta confirmación.');
    return this.detail(result.rows[0].id, buyerId);
  }

  /** @param items Líneas únicas ordenadas. @returns Precios actuales y referencias no disponibles, sin reservar. */
  async quote(items: CartItem[]): Promise<CartQuote> {
    const rows = await this.pool.query<InventoryRow>(inventorySql, [items.map((i) => i.productId)]);
    return this.buildQuote(items, rows.rows);
  }

  /** Calcula totales enteros y una huella que cambia cuando varían las condiciones visibles de la compra. */
  private buildQuote(items: CartItem[], rows: InventoryRow[]): CartQuote {
    const stores: CartQuote['stores'] = [];
    const unavailable: string[] = [];
    for (const item of items) {
      const p = rows.find(
        (p) => p.id === item.productId && p.published && !p.moderated && p.active,
      );
      if (!p) {
        unavailable.push(item.productId);
        continue;
      }
      let store = stores.find((s) => s.storeId === p.store_id);
      if (!store) {
        store = {
          storeId: p.store_id,
          name: p.store_name,
          pickupPoint: p.pickup_point,
          items: [],
          subtotalCents: 0,
        };
        stores.push(store);
      }
      store.items.push({
        ...item,
        name: p.name,
        priceCents: p.price_cents,
        available: p.stock - p.reserved,
      });
      store.subtotalCents += p.price_cents * item.quantity;
    }
    stores.sort((a, b) => a.storeId.localeCompare(b.storeId));
    // La disponibilidad se valida otra vez con bloqueo; su cambio no exige aceptar de nuevo un precio idéntico.
    const conditions = stores.map((s) => ({
      ...s,
      items: s.items.map((i) => ({
        productId: i.productId,
        quantity: i.quantity,
        name: i.name,
        priceCents: i.priceCents,
      })),
    }));
    return {
      stores,
      unavailable,
      fingerprint: fingerprint({ conditions, unavailable }),
      subtotalCents: stores.reduce((n, s) => n + s.subtotalCents, 0),
    };
  }

  /**
   * Reserva todas las líneas y guarda pedido, subpedidos y pago en una transacción.
   * @param buyerId Identidad autenticada.
   * @param input Confirmación canónica. Se compara su huella con precios actuales.
   * @returns Pedido creado o recuperado por idempotencia.
   * @throws 409 por cambio de condiciones, stock insuficiente o clave reutilizada; 400 por entregas/totales inválidos.
   */
  async create(buyerId: string, input: CreateOrder): Promise<OrderDetails> {
    return withTransaction(this.pool, async (client) => {
      // Serializa la clave antes de tomar inventario; un reintento no depende del stock restante ni del estado final.
      await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))', [
        `${buyerId}:${input.idempotencyKey}`,
      ]);
      const hash = fingerprint(input);
      const previous = await client.query(
        'SELECT id,request_hash FROM trade_e.orders WHERE buyer_id=$1 AND idempotency_key=$2',
        [buyerId, input.idempotencyKey],
      );
      if (previous.rowCount) {
        if (previous.rows[0].request_hash !== hash)
          throw new ApiFailure(
            409,
            'IDEMPOTENCY_CONFLICT',
            'Esta confirmación ya se usó con otros datos.',
          );
        return this.detail(previous.rows[0].id, buyerId, client);
      }
      const ids = input.items.map((i) => i.productId);
      // Tiendas antes de productos: pausa concurrente y dos carritos con productos compartidos mantienen el mismo orden de bloqueos.
      await client.query(
        'SELECT id FROM trade_e.stores WHERE id IN (SELECT store_id FROM trade_e.products WHERE id=ANY($1::uuid[])) ORDER BY id FOR SHARE',
        [ids],
      );
      const locked = await client.query<InventoryRow>(inventorySql + ' FOR UPDATE OF p', [ids]);
      const quote = this.buildQuote(input.items, locked.rows);
      if (quote.unavailable.length || quote.fingerprint !== input.fingerprint)
        throw new ApiFailure(
          409,
          'CART_CHANGED',
          'El catálogo cambió. Revisa de nuevo el carrito y sus precios.',
        );
      if (quote.stores.some((s) => s.items.some((i) => i.quantity > i.available)))
        throw new ApiFailure(
          409,
          'INSUFFICIENT_STOCK',
          'No hay unidades suficientes para toda la compra. Revisa el carrito.',
        );
      if (
        quote.stores.length !== input.deliveries.length ||
        quote.stores.some((s) => !input.deliveries.some((d) => d.storeId === s.storeId))
      )
        throw new ApiFailure(
          400,
          'INVALID_DELIVERY',
          'La entrega debe corresponder exactamente a las tiendas del carrito.',
        );
      const total =
        quote.subtotalCents +
        input.deliveries.filter((d) => d.method === 'ship').length * SHIPPING_FEE_CENTS;
      if (total > CHECKOUT_LIMITS.totalCents)
        throw new ApiFailure(
          400,
          'ORDER_LIMIT',
          'La compra supera el límite de Bs 10.000.000 de la demostración.',
        );
      const id = randomUUID();
      await client.query(
        'INSERT INTO trade_e.orders(id,buyer_id,idempotency_key,request_hash,total_cents) VALUES($1,$2,$3,$4,$5)',
        [id, buyerId, input.idempotencyKey, hash, total],
      );
      for (const store of quote.stores) {
        const delivery = input.deliveries.find((d) => d.storeId === store.storeId)!;
        const subId = randomUUID();
        await client.query(
          `INSERT INTO trade_e.suborders(id,order_id,store_id,store_name,delivery,contact_name,contact_phone,city,address,pickup_point,subtotal_cents,delivery_fee_cents)
          VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
          [
            subId,
            id,
            store.storeId,
            store.name,
            delivery.method,
            delivery.contactName,
            delivery.contactPhone || null,
            delivery.city || null,
            delivery.address || null,
            delivery.method === 'pickup' ? store.pickupPoint : null,
            store.subtotalCents,
            delivery.method === 'ship' ? SHIPPING_FEE_CENTS : 0,
          ],
        );
        for (const item of store.items) {
          await client.query(
            'INSERT INTO trade_e.order_items(id,suborder_id,store_id,product_id,product_name,unit_price_cents,quantity) VALUES($1,$2,$3,$4,$5,$6,$7)',
            [
              randomUUID(),
              subId,
              store.storeId,
              item.productId,
              item.name,
              item.priceCents,
              item.quantity,
            ],
          );
          await client.query(
            'UPDATE trade_e.products SET reserved=reserved+$2,version=version+1 WHERE id=$1',
            [item.productId, item.quantity],
          );
        }
      }
      await client.query('INSERT INTO trade_e.payments(order_id,amount_cents) VALUES($1,$2)', [
        id,
        total,
      ]);
      return this.detail(id, buyerId, client);
    });
  }

  /** @param id Pedido. @param buyerId Dueño autenticado. @param connection Conexión transaccional opcional. @returns Instantánea privada. @throws 404 también para pedidos ajenos. */
  async detail(
    id: string,
    buyerId: string,
    connection: Pool | PoolClient = this.pool,
  ): Promise<OrderDetails> {
    return this.readDetail(id, buyerId, connection);
  }

  /** @param id Pedido general para supervisión. @returns Detalle completo de solo lectura; solo debe llamarse tras exigir perfil administrador en la ruta. */
  async inspect(id: string): Promise<OrderDetails> {
    return this.readDetail(id, null, this.pool);
  }

  /** Lectura común; null se reserva a inspect, nunca procede de un identificador de comprador del cuerpo HTTP. */
  private async readDetail(
    id: string,
    buyerId: string | null,
    connection: Pool | PoolClient,
  ): Promise<OrderDetails> {
    const result = await connection.query<OrderDetails>(detailSql, [id, buyerId]);
    const order = result.rows[0];
    if (!order) throw new ApiFailure(404, 'NOT_FOUND', 'El pedido no está disponible.');
    return {
      ...order,
      status: orderStatus(
        order.paymentStatus,
        order.suborders.map((s) => s.status),
      ),
    };
  }

  /** @param buyerId Identidad autenticada. @param page Página desde uno. @returns Hasta veinte compras; nunca contactos ni compras ajenas. */
  async list(buyerId: string, page: number): Promise<OrderList> {
    return this.readList(buyerId, page);
  }

  /** @param page Página administrativa. @returns Pedidos generales sin contactos; requiere administrador en la ruta invocadora. */
  async inspectList(page: number): Promise<OrderList> {
    return this.readList(null, page);
  }

  /** Comparte paginación y cálculo de estado, conservando el filtro obligatorio en las entradas de comprador. */
  private async readList(buyerId: string | null, page: number): Promise<OrderList> {
    const result = await this.pool.query<{
      id: string;
      createdAt: string;
      totalCents: number;
      paymentStatus: PaymentStatus;
      states: FulfillmentStatus[];
    }>(
      `SELECT o.id,o.created_at AS "createdAt",o.total_cents AS "totalCents",p.status AS "paymentStatus",
      ARRAY(SELECT s.status::text FROM trade_e.suborders s WHERE s.order_id=o.id) AS states
      FROM trade_e.orders o JOIN trade_e.payments p ON p.order_id=o.id WHERE ($1::uuid IS NULL OR o.buyer_id=$1) ORDER BY o.created_at DESC,o.id DESC LIMIT 21 OFFSET $2`,
      [buyerId, (page - 1) * 20],
    );
    return {
      items: result.rows
        .slice(0, 20)
        .map(({ states, ...o }) => ({ ...o, status: orderStatus(o.paymentStatus, states) })),
      nextPage: result.rows.length > 20 ? page + 1 : null,
    };
  }

  /**
   * Resuelve el pago completo una vez y mueve todas las reservas en la misma transacción.
   * @param id Pedido privado. @param buyerId Dueño autenticado. @param decision Resolución explícita de demostración.
   * @returns Pedido actualizado; repetir el mismo resultado es inocuo.
   * @throws 404 si no pertenece al comprador; 409 si ya tiene otro resultado final.
   */
  async resolve(id: string, buyerId: string, decision: PaymentDecision): Promise<OrderDetails> {
    return withTransaction(this.pool, async (client) => {
      const payment = await client.query<{ status: PaymentStatus }>(
        `SELECT p.status FROM trade_e.payments p JOIN trade_e.orders o ON o.id=p.order_id WHERE o.id=$1 AND o.buyer_id=$2 FOR UPDATE OF p`,
        [id, buyerId],
      );
      if (!payment.rowCount)
        throw new ApiFailure(404, 'NOT_FOUND', 'El pedido no está disponible.');
      if (payment.rows[0]!.status !== 'pending') {
        if (payment.rows[0]!.status !== decision)
          throw new ApiFailure(
            409,
            'PAYMENT_RESOLVED',
            'El pago ya tiene otro resultado definitivo.',
          );
        return this.detail(id, buyerId, client);
      }
      const items = await client.query<{ product_id: string; quantity: number }>(
        `SELECT i.product_id,i.quantity FROM trade_e.order_items i JOIN trade_e.suborders s ON s.id=i.suborder_id WHERE s.order_id=$1 ORDER BY i.product_id`,
        [id],
      );
      await client.query(
        'SELECT id FROM trade_e.products WHERE id=ANY($1::uuid[]) ORDER BY id FOR UPDATE',
        [items.rows.map((i) => i.product_id)],
      );
      // No se revalida publicación: una reserva previa sigue siendo válida aunque el catálogo se retire o pause.
      for (const item of items.rows)
        await client.query(
          'UPDATE trade_e.products SET reserved=reserved-$2,stock=stock-$3,version=version+1 WHERE id=$1',
          [item.product_id, item.quantity, decision === 'approved' ? item.quantity : 0],
        );
      await client.query(
        'UPDATE trade_e.payments SET status=$2,resolved_at=now() WHERE order_id=$1',
        [id, decision],
      );
      await client.query('UPDATE trade_e.suborders SET status=$2 WHERE order_id=$1', [
        id,
        decision === 'approved' ? 'ready_to_prepare' : 'cancelled',
      ]);
      return this.detail(id, buyerId, client);
    });
  }
}
