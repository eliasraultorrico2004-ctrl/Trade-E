/** Integración real de compras contra PostgreSQL: concurrencia, idempotencia, propiedad e inventario. Cada cuenta, tienda y producto es exclusivo de esta suite y se limpia por sus UUID. */
import assert from 'node:assert/strict';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { before, after, describe, test } from 'node:test';
import { FastifyInstance } from 'fastify';
import { Pool } from 'pg';
import {
  CartItem,
  CartQuote,
  CreateOrder,
  OrderDetails,
  PaymentDecision,
} from '@trade-e/contracts';
import { createApp } from '../src/app.js';
import { loadConfig } from '../src/config.js';
import { createPool } from '../src/core/database.js';
import { CheckoutRepository } from '../src/modules/checkout/checkout.repository.js';
import { normalizeOrder } from '../src/modules/checkout/checkout.rules.js';

const config = loadConfig();
const owner = new Pool({ connectionString: process.env['DATABASE_ADMIN_URL'] });
const users = Array.from({ length: 5 }, () => randomUUID());
const stores = [randomUUID(), randomUUID()];
const products: string[] = [];
const cookies: string[] = [];
let category: string;
let app: FastifyInstance;

/** @param payload Cuerpo JSON de prueba. @param cookie Cuenta propia o cadena vacía para visitante. @param url Ruta de mutación. @returns Respuesta inyectada sin puerto HTTP. */
function post(payload: object, cookie = cookies[0]!, url = '/api/orders') {
  return app.inject({
    method: 'POST',
    url,
    headers: { origin: config.webOrigin, ...(cookie ? { cookie } : {}) },
    payload,
  });
}
/** @param stock Existencias físicas. @param price Precio entero. @param store Tienda temporal. @returns UUID de una publicación visible creada solo para esta prueba. */
async function product(stock = 5, price = 2599, store = stores[0]!): Promise<string> {
  const id = randomUUID();
  products.push(id);
  await owner.query(
    `INSERT INTO trade_e.products(id,store_id,category_id,name,description,image_path,price_cents,stock,published) VALUES($1,$2,$3,'Artículo de prueba','Descripción ficticia','/assets/products/audio.svg',$4,$5,true)`,
    [id, store, category, price, stock],
  );
  return id;
}
/** @param items Selección temporal. @returns Condiciones actuales sin reservar. */
async function quote(items: CartItem[]): Promise<CartQuote> {
  const r = await post({ items }, '', '/api/cart/quote');
  assert.equal(r.statusCode, 200, r.body);
  return r.json();
}
/** @param items Selección temporal. @returns Confirmación válida con retiro por defecto. */
async function request(items: CartItem[]): Promise<CreateOrder> {
  const q = await quote(items);
  return {
    idempotencyKey: randomUUID(),
    items,
    fingerprint: q.fingerprint,
    deliveries: q.stores.map((s) => ({
      storeId: s.storeId,
      method: 'pickup',
      contactName: 'Persona ficticia',
      contactPhone: '',
      city: '',
      address: '',
    })),
  };
}
/** @param input Compra válida. @param cookie Comprador temporal. @returns Pedido confirmado como pendiente. */
async function create(input: CreateOrder, cookie = cookies[0]!): Promise<OrderDetails> {
  const r = await post(input, cookie);
  assert.equal(r.statusCode, 201, r.body);
  return r.json();
}
/** @param id Artículo temporal. @returns Contadores reales para comprobar movimientos únicos. */
async function inventory(id: string) {
  return (
    await owner.query('SELECT stock,reserved,version FROM trade_e.products WHERE id=$1', [id])
  ).rows[0];
}

describe('Compra multitienda de demostración', { concurrency: false }, () => {
  before(async () => {
    app = await createApp({ config, pool: createPool(config.databaseUrl), logging: false });
    category = (await owner.query('SELECT id FROM trade_e.categories ORDER BY id LIMIT 1')).rows[0]
      .id;
    for (let i = 0; i < users.length; i++) {
      const role = i < 2 ? 'buyer' : i === 4 ? 'admin' : 'seller';
      await owner.query(
        'INSERT INTO trade_e.users(id,email,display_name,password_hash,role) VALUES($1,$2,$3,$4,$5)',
        [
          users[i],
          `${users[i]}@checkout.example`,
          'Cuenta ficticia de compra',
          'no-utilizable',
          role,
        ],
      );
      const token = randomBytes(32).toString('base64url');
      await owner.query(
        "INSERT INTO trade_e.sessions(token_hash,user_id,expires_at) VALUES($1,$2,now()+interval '1 hour')",
        [createHash('sha256').update(token).digest('hex'), users[i]],
      );
      cookies.push(`trade_e_session=${token}`);
    }
    for (let i = 0; i < stores.length; i++)
      await owner.query(
        "INSERT INTO trade_e.stores(id,seller_id,name,city,pickup_point) VALUES($1,$2,$3,'La Paz','Punto de prueba')",
        [stores[i], users[i + 2], `Tienda temporal ${i}`],
      );
  });
  after(async () => {
    // Limpieza selectiva en orden de dependencias; nunca se eliminan compras ni existencias del catálogo inicial.
    await owner.query(
      'DELETE FROM trade_e.payments WHERE order_id IN (SELECT id FROM trade_e.orders WHERE buyer_id=ANY($1::uuid[]))',
      [users],
    );
    await owner.query(
      'DELETE FROM trade_e.order_items WHERE suborder_id IN (SELECT s.id FROM trade_e.suborders s JOIN trade_e.orders o ON o.id=s.order_id WHERE o.buyer_id=ANY($1::uuid[]))',
      [users],
    );
    await owner.query(
      'DELETE FROM trade_e.suborders WHERE order_id IN (SELECT id FROM trade_e.orders WHERE buyer_id=ANY($1::uuid[]))',
      [users],
    );
    await owner.query('DELETE FROM trade_e.orders WHERE buyer_id=ANY($1::uuid[])', [users]);
    await owner.query('DELETE FROM trade_e.products WHERE id=ANY($1::uuid[])', [products]);
    await owner.query('DELETE FROM trade_e.stores WHERE id=ANY($1::uuid[])', [stores]);
    await owner.query('DELETE FROM trade_e.users WHERE id=ANY($1::uuid[])', [users]);
    await app.close();
    await owner.end();
  });

  test('cotiza sin reservar y no expone publicaciones retiradas ni acepta duplicados', async () => {
    const visible = await product();
    const hidden = await product();
    await owner.query(
      "UPDATE trade_e.products SET published=false,name='Nombre privado' WHERE id=$1",
      [hidden],
    );
    const q = await quote([
      { productId: visible, quantity: 2 },
      { productId: hidden, quantity: 1 },
    ]);
    assert.equal(q.subtotalCents, 5198);
    assert.deepEqual(q.unavailable, [hidden]);
    assert.ok(!JSON.stringify(q).includes('Nombre privado'));
    assert.equal((await inventory(visible)).reserved, 0);
    const duplicate = await post(
      {
        items: [
          { productId: visible, quantity: 1 },
          { productId: visible.toUpperCase(), quantity: 1 },
        ],
      },
      '',
      '/api/cart/quote',
    );
    assert.equal(duplicate.statusCode, 400);
    for (const quantity of [0, -1, 1.5, 100, '2'])
      assert.equal(
        (await post({ items: [{ productId: visible, quantity }] }, '', '/api/cart/quote'))
          .statusCode,
        400,
      );
  });

  test('reserva dos tiendas con tarifas por tienda y un solo pago calculado en servidor', async () => {
    const first = await product();
    const second = await product(5, 700, stores[1]);
    const input = await request([
      { productId: first, quantity: 2 },
      { productId: second, quantity: 1 },
    ]);
    input.deliveries.find((d) => d.storeId === stores[0])!.method = 'ship';
    Object.assign(
      input.deliveries.find((d) => d.storeId === stores[0])!,
      { contactPhone: '+591 70000000', city: 'Cochabamba', address: 'Calle ficticia 123' },
    );
    const order = await create(input);
    assert.equal(order.totalCents, 7398);
    assert.equal(order.suborders.length, 2);
    assert.equal(order.paymentStatus, 'pending');
    assert.equal(
      order.suborders.reduce((sum, s) => sum + s.totalCents, 0),
      order.totalCents,
    );
    assert.equal((await inventory(first)).reserved, 2);
    assert.equal((await inventory(second)).reserved, 1);
    assert.equal(
      order.suborders.find((s) => s.delivery === 'pickup')!.pickupPoint,
      'Punto de prueba',
    );
    assert.equal(
      (
        await owner.query('SELECT count(*)::int AS n FROM trade_e.payments WHERE order_id=$1', [
          order.id,
        ])
      ).rows[0].n,
      1,
    );
    assert.equal(
      (await post({ decision: 'approved' }, cookies[0], `/api/orders/${order.id}/payment`))
        .statusCode,
      200,
    );
    assert.deepEqual(await inventory(first), { stock: 3, reserved: 0, version: 3 });
    assert.deepEqual(await inventory(second), { stock: 4, reserved: 0, version: 3 });
  });

  test('dos confirmaciones simultáneas con la misma clave crean una sola reserva y rechazan otro cuerpo', async () => {
    const id = await product();
    const input = await request([{ productId: id, quantity: 2 }]);
    const responses = await Promise.all([post(input), post(input)]);
    assert.deepEqual(
      responses.map((r) => r.statusCode),
      [201, 201],
    );
    assert.equal(responses[0]!.json().id, responses[1]!.json().id);
    assert.equal((await inventory(id)).reserved, 2);
    assert.equal(
      (await post({ ...input, items: [{ productId: id, quantity: 1 }] })).statusCode,
      409,
    );
    const orderId = responses[0]!.json().id;
    assert.equal(
      (await post({ decision: 'approved' }, cookies[0], `/api/orders/${orderId}/payment`))
        .statusCode,
      200,
    );
    const recovered = await create(input);
    assert.equal(recovered.id, orderId);
    assert.equal(recovered.paymentStatus, 'approved');
    assert.equal((await inventory(id)).stock, 3);
  });

  test('la última unidad solo puede reservarla uno de dos compradores concurrentes', async () => {
    const id = await product(1);
    const input = await request([{ productId: id, quantity: 1 }]);
    const responses = await Promise.all([
      post(input, cookies[0]),
      post({ ...input, idempotencyKey: randomUUID() }, cookies[1]),
    ]);
    assert.deepEqual(responses.map((r) => r.statusCode).sort(), [201, 409]);
    assert.deepEqual(await inventory(id), { stock: 1, reserved: 1, version: 2 });
  });

  test('un precio cambiado exige nueva revisión sin crear pedido ni reservar parcialmente', async () => {
    const id = await product();
    const input = await request([{ productId: id, quantity: 1 }]);
    await owner.query(
      'UPDATE trade_e.products SET price_cents=price_cents+1,version=version+1 WHERE id=$1',
      [id],
    );
    const response = await post(input);
    assert.equal(response.statusCode, 409);
    assert.equal(response.json().code, 'CART_CHANGED');
    assert.equal((await inventory(id)).reserved, 0);
    assert.equal(
      (
        await owner.query('SELECT id FROM trade_e.orders WHERE idempotency_key=$1', [
          input.idempotencyKey,
        ])
      ).rowCount,
      0,
    );
  });

  test('stock insuficiente en una línea revierte toda la compra multitienda', async () => {
    const a = await product();
    const b = await product(1, 700, stores[1]);
    const input = await request([
      { productId: a, quantity: 1 },
      { productId: b, quantity: 2 },
    ]);
    const response = await post(input);
    assert.equal(response.statusCode, 409);
    assert.equal(response.json().code, 'INSUFFICIENT_STOCK');
    assert.equal((await inventory(a)).reserved, 0);
    assert.equal((await inventory(b)).reserved, 0);
    assert.equal(
      (
        await owner.query('SELECT id FROM trade_e.orders WHERE idempotency_key=$1', [
          input.idempotencyKey,
        ])
      ).rowCount,
      0,
    );
  });

  test('un fallo después de reservar y escribir detalles revierte todo el pedido', async () => {
    const id = await product();
    const input = normalizeOrder(await request([{ productId: id, quantity: 2 }]));
    const faultPool = createPool(config.databaseUrl);
    // Se conserva el cliente PostgreSQL real, interceptando únicamente la última escritura para provocar un fallo reproducible.
    const proxy = new Proxy(faultPool, {
      get(target, property) {
        if (property === 'connect')
          return async () => {
            const client = await target.connect();
            return new Proxy(client, {
              get(connection, key) {
                if (key === 'query')
                  return (sql: string, values?: unknown[]) => {
                    if (sql.startsWith('INSERT INTO trade_e.payments'))
                      throw new Error('Fallo controlado después de reservar.');
                    return connection.query(sql, values);
                  };
                const value = Reflect.get(connection, key);
                return typeof value === 'function' ? value.bind(connection) : value;
              },
            });
          };
        const value = Reflect.get(target, property);
        return typeof value === 'function' ? value.bind(target) : value;
      },
    });
    try {
      await assert.rejects(
        new CheckoutRepository(proxy).create(users[0]!, input),
        /Fallo controlado/,
      );
    } finally {
      await faultPool.end();
    }
    assert.deepEqual(await inventory(id), { stock: 5, reserved: 0, version: 1 });
    assert.equal(
      (
        await owner.query('SELECT id FROM trade_e.orders WHERE idempotency_key=$1', [
          input.idempotencyKey,
        ])
      ).rowCount,
      0,
    );
  });

  for (const decision of ['approved', 'rejected', 'cancelled'] as PaymentDecision[])
    test(`${decision}: mueve inventario una vez y no admite otro resultado`, async () => {
      const id = await product();
      const input = await request([{ productId: id, quantity: 2 }]);
      const order = await create(input);
      const url = `/api/orders/${order.id}/payment`;
      const first = await post({ decision }, cookies[0], url);
      const second = await post({ decision }, cookies[0], url);
      assert.equal(first.statusCode, 200, first.body);
      assert.equal(second.statusCode, 200);
      assert.equal(first.json().resolvedAt, second.json().resolvedAt);
      assert.equal(
        first.json().status,
        decision === 'approved' ? 'Pendiente de preparación' : 'Cancelado',
      );
      assert.equal(
        first.json().suborders[0].status,
        decision === 'approved' ? 'ready_to_prepare' : 'cancelled',
      );
      assert.deepEqual(await inventory(id), {
        stock: decision === 'approved' ? 3 : 5,
        reserved: 0,
        version: 3,
      });
      assert.equal(
        (
          await post(
            { decision: decision === 'approved' ? 'cancelled' : 'approved' },
            cookies[0],
            url,
          )
        ).statusCode,
        409,
      );
    });

  test('aprobar y cancelar simultáneamente solo permite una resolución', async () => {
    const id = await product();
    const order = await create(await request([{ productId: id, quantity: 2 }]));
    const url = `/api/orders/${order.id}/payment`;
    const results = await Promise.all([
      post({ decision: 'approved' }, cookies[0], url),
      post({ decision: 'cancelled' }, cookies[0], url),
    ]);
    assert.deepEqual(results.map((r) => r.statusCode).sort(), [200, 409]);
    const winner = results.find((r) => r.statusCode === 200)!.json();
    assert.deepEqual(await inventory(id), {
      stock: winner.paymentStatus === 'approved' ? 3 : 5,
      reserved: 0,
      version: 3,
    });
  });

  test('solo el comprador dueño consulta, recupera o resuelve su pedido', async () => {
    const id = await product();
    const input = await request([{ productId: id, quantity: 1 }]);
    const order = await create(input);
    assert.equal((await app.inject(`/api/orders/${order.id}`)).statusCode, 401);
    for (const cookie of [cookies[2], cookies[4]]) {
      assert.equal(
        (await post({ ...input, idempotencyKey: randomUUID() }, cookie)).statusCode,
        403,
      );
      assert.equal(
        (await app.inject({ url: `/api/orders/${order.id}`, headers: { cookie: cookie! } }))
          .statusCode,
        403,
      );
      assert.equal(
        (await post({ decision: 'approved' }, cookie, `/api/orders/${order.id}/payment`))
          .statusCode,
        403,
      );
    }
    for (const url of [
      `/api/orders/${order.id}`,
      `/api/orders/confirmation/${input.idempotencyKey}`,
    ])
      assert.equal((await app.inject({ url, headers: { cookie: cookies[1]! } })).statusCode, 404);
    assert.equal(
      (await post({ decision: 'approved' }, cookies[1], `/api/orders/${order.id}/payment`))
        .statusCode,
      404,
    );
    assert.equal(
      (
        await app.inject({
          url: `/api/orders/confirmation/${input.idempotencyKey}`,
          headers: { cookie: cookies[0]! },
        })
      ).json().id,
      order.id,
    );
    const list = await app.inject({ url: '/api/orders', headers: { cookie: cookies[1]! } });
    assert.ok(list.json().items.every((o: { id: string }) => o.id !== order.id));
  });

  test('retirar productos o pausar tiendas conserva la reserva y las copias históricas', async () => {
    const id = await product();
    const order = await create(await request([{ productId: id, quantity: 1 }]));
    await owner.query(
      "UPDATE trade_e.products SET published=false,name='Otro nombre',price_cents=1 WHERE id=$1",
      [id],
    );
    await owner.query('UPDATE trade_e.stores SET active=false WHERE id=$1', [stores[0]]);
    try {
      const result = await post(
        { decision: 'approved' },
        cookies[0],
        `/api/orders/${order.id}/payment`,
      );
      assert.equal(result.statusCode, 200, result.body);
      assert.equal(result.json().suborders[0].items[0].name, 'Artículo de prueba');
      assert.equal(result.json().totalCents, 2599);
    } finally {
      await owner.query('UPDATE trade_e.stores SET active=true WHERE id=$1', [stores[0]]);
    }
  });

  test('valida entrega exacta, campos condicionales e importes no admitidos', async () => {
    const id = await product();
    const input = await request([{ productId: id, quantity: 1 }]);
    const delivery = input.deliveries[0]!;
    const invalid = [
      { ...input, totalCents: 1 },
      { ...input, buyerId: users[1] },
      { ...input, deliveries: [{ ...delivery, storeId: stores[1] }] },
      { ...input, deliveries: [{ ...delivery, contactName: '   ' }] },
      { ...input, deliveries: [{ ...delivery, contactPhone: '1234567' }] },
      {
        ...input,
        deliveries: [
          {
            ...delivery,
            method: 'ship',
            contactPhone: 'abcdefg',
            city: 'La Paz',
            address: 'Prueba',
          },
        ],
      },
      {
        ...input,
        deliveries: [
          {
            ...delivery,
            method: 'ship',
            contactPhone: '70000000',
            city: 'Sucre',
            address: 'Prueba',
          },
        ],
      },
    ];
    for (const payload of invalid) assert.equal((await post(payload)).statusCode, 400);
    assert.equal((await inventory(id)).reserved, 0);
    const expensive = await product(99, 100_000_000);
    assert.equal(
      (await post(await request([{ productId: expensive, quantity: 99 }]))).statusCode,
      400,
    );
    assert.equal((await inventory(expensive)).reserved, 0);
  });

  test('reservar invalida un formulario de vendedor abierto con una versión antigua', async () => {
    const id = await product();
    await create(await request([{ productId: id, quantity: 1 }]));
    const input = {
      name: 'Edición antigua',
      description: 'Descripción',
      categoryId: category,
      imagePath: '/assets/products/audio.svg',
      priceCents: 2599,
      stock: 5,
      published: true,
      expectedVersion: 1,
    };
    const response = await app.inject({
      method: 'PUT',
      url: `/api/seller/products/${id}`,
      headers: { origin: config.webOrigin, cookie: cookies[2]! },
      payload: input,
    });
    assert.equal(response.statusCode, 409);
    assert.equal((await inventory(id)).reserved, 1);
  });

  test('el historial deriva estados aprobados y pagina sin exponer contactos', async () => {
    const id = await product(30);
    const input = await request([{ productId: id, quantity: 1 }]);
    const orderIds: string[] = [];
    for (let i = 0; i < 22; i++)
      orderIds.push((await create({ ...input, idempotencyKey: randomUUID() }, cookies[1])).id);
    const approved = orderIds[0]!;
    assert.equal(
      (await post({ decision: 'approved' }, cookies[1], `/api/orders/${approved}/payment`))
        .statusCode,
      200,
    );
    const first = await app.inject({ url: '/api/orders', headers: { cookie: cookies[1]! } });
    assert.equal(first.statusCode, 200, first.body);
    assert.equal(first.json().items.length, 20);
    assert.equal(first.json().nextPage, 2);
    assert.ok(!first.body.includes('contactName'));
    const second = await app.inject({
      url: '/api/orders?page=2',
      headers: { cookie: cookies[1]! },
    });
    assert.equal(second.statusCode, 200, second.body);
    const rows = [...first.json().items, ...second.json().items] as OrderDetails[];
    assert.equal(new Set(rows.map((o) => o.id)).size, rows.length);
    assert.equal(rows.find((o) => o.id === approved)!.status, 'Pendiente de preparación');
    assert.ok(orderIds.every((id) => rows.some((o) => o.id === id)));
    assert.equal(second.json().nextPage, null);
  });
});
