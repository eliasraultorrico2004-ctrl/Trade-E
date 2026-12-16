/** Integración real de fase 6: aislamiento por tienda, transiciones, supervisión, moderación y carreras de revisión. Usa exclusivamente identidades, pedidos y publicaciones temporales propios. */
import assert from 'node:assert/strict';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { before, after, describe, test } from 'node:test';
import { FastifyInstance } from 'fastify';
import { Pool } from 'pg';
import {
  AdminProduct,
  AdminStore,
  CartItem,
  CreateOrder,
  FulfillmentStatus,
  OrderDetails,
  SellerSuborder,
  ProductWrite,
} from '@trade-e/contracts';
import { createApp } from '../src/app.js';
import { loadConfig } from '../src/config.js';
import { createPool } from '../src/core/database.js';

const config = loadConfig();
const owner = new Pool({ connectionString: process.env['DATABASE_ADMIN_URL'] });
const users = [randomUUID(), randomUUID(), randomUUID()]; // Dos vendedores y un administrador; el comprador se registra por API.
const stores = [randomUUID(), randomUUID()];
const products: string[] = [];
const media: string[] = [];
const buyerEmail = `operacion-${randomUUID()}@trade-e.example`;
let buyerId: string;
let buyerCookie: string;
let category: string;
let app: FastifyInstance;
const cookies: string[] = [];

/** @param url Ruta. @param cookie Perfil temporal. @returns Lectura inyectada. */
function get(url: string, cookie = buyerCookie) {
  return app.inject({ url, headers: { cookie } });
}
/** @param url Ruta. @param payload Cuerpo estricto. @param cookie Perfil temporal. @param method Mutación elegida. @returns Respuesta inyectada con origen válido. */
function mutate(
  url: string,
  payload: object,
  cookie = buyerCookie,
  method: 'POST' | 'PUT' | 'PATCH' = 'POST',
) {
  return app.inject({ method, url, headers: { cookie, origin: config.webOrigin }, payload });
}
/** @param store Tienda temporal. @returns Publicación visible exclusiva de una prueba. */
async function product(store = stores[0]!): Promise<string> {
  const id = randomUUID();
  products.push(id);
  await owner.query(
    "INSERT INTO trade_e.products(id,store_id,category_id,name,description,image_path,price_cents,stock,published) VALUES($1,$2,$3,$4,'Descripción ficticia','/assets/products/audio.svg',1000,50,true)",
    [id, store, category, `Producto operativo ${id}`],
  );
  return id;
}
/** @param lines Selección. @param ship Tiendas con envío ficticio. @returns Pedido pendiente de la cuenta recién registrada. */
async function order(lines: CartItem[], ship: string[] = []): Promise<OrderDetails> {
  const quoted = await mutate('/api/cart/quote', { items: lines });
  assert.equal(quoted.statusCode, 200, quoted.body);
  const input: CreateOrder = {
    idempotencyKey: randomUUID(),
    items: lines,
    fingerprint: quoted.json().fingerprint,
    deliveries: quoted.json().stores.map((s: { storeId: string }) => ({
      storeId: s.storeId,
      method: ship.includes(s.storeId) ? 'ship' : 'pickup',
      contactName: `Contacto ${s.storeId}`,
      contactPhone: ship.includes(s.storeId) ? '70000000' : '',
      city: ship.includes(s.storeId) ? 'La Paz' : '',
      address: ship.includes(s.storeId) ? 'Dirección ficticia' : '',
    })),
  };
  const response = await mutate('/api/orders', input);
  assert.equal(response.statusCode, 201, response.body);
  return response.json();
}
/** @param o Pedido propio. @param decision Resultado ficticio. @returns Detalle tras resolver. */
async function pay(o: OrderDetails, decision = 'approved'): Promise<OrderDetails> {
  const response = await mutate(`/api/orders/${o.id}/payment`, { decision });
  assert.equal(response.statusCode, 200, response.body);
  return response.json();
}
/** @param id Subpedido. @param from Estado observado. @param to Siguiente explícito. @param seller Cookie de tienda. @returns Respuesta del avance. */
function advance(id: string, from: FulfillmentStatus, to: FulfillmentStatus, seller = cookies[0]!) {
  return mutate(
    `/api/seller/suborders/${id}/status`,
    { expectedStatus: from, nextStatus: to },
    seller,
    'PATCH',
  );
}
/** @param id Tienda temporal. @returns Revisión administrativa actual sin asumir que empieza en uno. */
async function store(id = stores[0]!): Promise<AdminStore> {
  const r = await get('/api/admin/stores', cookies[2]);
  assert.equal(r.statusCode, 200, r.body);
  return r.json().items.find((s: AdminStore) => s.id === id);
}
/** @param id Producto temporal. @returns Publicación y revisión administrativas. */
async function administrativeProduct(id: string): Promise<AdminProduct> {
  const r = await get(`/api/admin/products?q=${id}`, cookies[2]);
  assert.equal(r.statusCode, 200, r.body);
  return r.json().items.find((p: AdminProduct) => p.id === id);
}
/** @param id Producto propio. @param version Revisión observada. @returns Edición normal de vendedor, sin campos de moderación. */
function edit(id: string, version: number): ProductWrite & { expectedVersion: number } {
  return {
    name: `Producto operativo ${id}`,
    description: 'Edición ficticia',
    categoryId: category,
    imagePath: '/assets/products/audio.svg',
    priceCents: 1000,
    stock: 50,
    published: true,
    expectedVersion: version,
  };
}

describe('Operación por vendedor y supervisión administrativa', { concurrency: false }, () => {
  before(async () => {
    app = await createApp({ config, pool: createPool(config.databaseUrl), logging: false });
    const response = await mutate(
      '/api/auth/register',
      {
        name: 'Comprador operativo',
        email: buyerEmail,
        password: randomBytes(18).toString('base64url'),
      },
      '',
    );
    assert.equal(response.statusCode, 201, response.body);
    buyerId = response.json().user.id;
    buyerCookie = `trade_e_session=${response.cookies.find((c) => c.name === 'trade_e_session')!.value}`;
    category = (await owner.query('SELECT id FROM trade_e.categories ORDER BY id LIMIT 1')).rows[0]
      .id;
    for (let i = 0; i < users.length; i++) {
      await owner.query(
        'INSERT INTO trade_e.users(id,email,display_name,password_hash,role) VALUES($1,$2,$3,$4,$5)',
        [
          users[i],
          `${users[i]}@operacion.example`,
          'Cuenta operativa temporal',
          'no-utilizable',
          i < 2 ? 'seller' : 'admin',
        ],
      );
      const token = randomBytes(32).toString('base64url');
      cookies.push(`trade_e_session=${token}`);
      await owner.query(
        "INSERT INTO trade_e.sessions(token_hash,user_id,expires_at) VALUES($1,$2,now()+interval '1 hour')",
        [createHash('sha256').update(token).digest('hex'), users[i]],
      );
    }
    for (let i = 0; i < stores.length; i++)
      await owner.query(
        "INSERT INTO trade_e.stores(id,seller_id,name,city,pickup_point) VALUES($1,$2,$3,'La Paz','Punto operativo ficticio')",
        [stores[i], users[i], `Tienda operativa ${i}`],
      );
  });
  after(async () => {
    // Se localiza al comprador por su correo exclusivo incluso si falló la respuesta de registro.
    const found = await owner.query('SELECT id FROM trade_e.users WHERE email=$1', [buyerEmail]);
    const buyer = found.rows[0]?.id;
    if (buyer) {
      await owner.query(
        'DELETE FROM trade_e.payments WHERE order_id IN(SELECT id FROM trade_e.orders WHERE buyer_id=$1)',
        [buyer],
      );
      await owner.query(
        'DELETE FROM trade_e.order_items WHERE suborder_id IN(SELECT s.id FROM trade_e.suborders s JOIN trade_e.orders o ON o.id=s.order_id WHERE o.buyer_id=$1)',
        [buyer],
      );
      await owner.query(
        'DELETE FROM trade_e.suborders WHERE order_id IN(SELECT id FROM trade_e.orders WHERE buyer_id=$1)',
        [buyer],
      );
      await owner.query('DELETE FROM trade_e.orders WHERE buyer_id=$1', [buyer]);
    }
    await owner.query('DELETE FROM trade_e.products WHERE id=ANY($1::uuid[])', [products]);
    await owner.query('DELETE FROM trade_e.media_assets WHERE id=ANY($1::uuid[])', [media]);
    await owner.query('DELETE FROM trade_e.stores WHERE id=ANY($1::uuid[])', [stores]);
    await owner.query('DELETE FROM trade_e.users WHERE id=ANY($1::uuid[]) OR email=$2', [
      users,
      buyerEmail,
    ]);
    await app.close();
    await owner.end();
  });

  test('el comprador recién registrado compra y cada vendedor ve solo su parte', async () => {
    const a = await product();
    const b = await product(stores[1]);
    const o = await order([
      { productId: a, quantity: 1 },
      { productId: b, quantity: 2 },
    ]);
    const first = o.suborders.find((s) => s.storeId === stores[0])!;
    const other = o.suborders.find((s) => s.storeId === stores[1])!;
    assert.equal(
      (await owner.query('SELECT buyer_id FROM trade_e.orders WHERE id=$1', [o.id])).rows[0]
        .buyer_id,
      buyerId,
    );
    const own = await get(`/api/seller/suborders/${first.id}`, cookies[0]);
    assert.equal(own.statusCode, 200, own.body);
    assert.equal(own.json().totalCents, 1000);
    assert.equal(own.json().nextStatus, null);
    assert.equal(own.json().items.length, 1);
    for (const value of [other.id, b, other.contactName, stores[1]!])
      assert.ok(!own.body.includes(value));
    assert.ok(!own.body.includes('buyerId'));
    assert.ok(!own.body.includes('suborders'));
    assert.equal((await get(`/api/seller/suborders/${other.id}`, cookies[0])).statusCode, 404);
    assert.equal((await advance(other.id, 'ready_to_prepare', 'preparing')).statusCode, 404);
    const list = await get('/api/seller/suborders', cookies[0]);
    assert.equal(list.statusCode, 200, list.body);
    assert.ok(list.json().items.every((s: SellerSuborder) => s.id !== other.id));
    assert.ok(!list.body.includes('contactName'));
    assert.equal(
      (await get(`/api/seller/suborders?store=${stores[1]}`, cookies[0])).statusCode,
      400,
    );
  });
  test('las rutas administrativas y operativas rechazan perfiles insuficientes y visitantes', async () => {
    const id = randomUUID();
    for (const url of [
      '/api/admin/stores',
      '/api/admin/products',
      '/api/admin/orders',
      `/api/admin/orders/${id}`,
    ]) {
      assert.equal((await get(url, '')).statusCode, 401);
      for (const cookie of [buyerCookie, cookies[0]!])
        assert.equal((await get(url, cookie)).statusCode, 403);
    }
    for (const url of ['/api/seller/suborders', `/api/seller/suborders/${id}`])
      for (const cookie of [buyerCookie, cookies[2]!])
        assert.equal((await get(url, cookie)).statusCode, 403);
    assert.equal(
      (
        await mutate(
          `/api/admin/stores/${stores[0]}/activation`,
          { active: false, expectedVersion: 1 },
          cookies[0],
          'PATCH',
        )
      ).statusCode,
      403,
    );
    assert.equal(
      (
        await mutate(
          `/api/admin/products/${id}/moderation`,
          { moderated: true, expectedVersion: 1 },
          buyerCookie,
          'PATCH',
        )
      ).statusCode,
      403,
    );
    assert.equal((await advance(id, 'ready_to_prepare', 'preparing', cookies[2])).statusCode, 403);
  });
  test('un pago pendiente, rechazado o cancelado impide preparar', async () => {
    for (const decision of ['pending', 'rejected', 'cancelled']) {
      const p = await product();
      const o = await order([{ productId: p, quantity: 1 }]);
      if (decision !== 'pending') await pay(o, decision);
      const response = await advance(o.suborders[0]!.id, 'ready_to_prepare', 'preparing');
      assert.equal(response.statusCode, 409, response.body);
      assert.equal(response.json().code, 'PAYMENT_NOT_APPROVED');
    }
  });
  test('envío y retiro siguen pasos distintos y el comprador observa entrega parcial y completada', async () => {
    const a = await product();
    const b = await product(stores[1]);
    const o = await pay(
      await order(
        [
          { productId: a, quantity: 1 },
          { productId: b, quantity: 1 },
        ],
        [stores[0]!],
      ),
    );
    const ship = o.suborders.find((s) => s.storeId === stores[0])!;
    const pickup = o.suborders.find((s) => s.storeId === stores[1])!;
    const inventory = await owner.query(
      'SELECT id,stock,reserved,version FROM trade_e.products WHERE id=ANY($1::uuid[]) ORDER BY id',
      [[a, b]],
    );
    for (const [from, to] of [
      ['ready_to_prepare', 'preparing'],
      ['preparing', 'shipped'],
      ['shipped', 'delivered'],
    ] as [FulfillmentStatus, FulfillmentStatus][])
      assert.equal((await advance(ship.id, from, to)).statusCode, 200);
    assert.equal((await get(`/api/orders/${o.id}`)).json().status, 'Entrega parcial');
    for (const [from, to] of [
      ['ready_to_prepare', 'preparing'],
      ['preparing', 'ready_for_pickup'],
      ['ready_for_pickup', 'picked_up'],
    ] as [FulfillmentStatus, FulfillmentStatus][])
      assert.equal((await advance(pickup.id, from, to, cookies[1])).statusCode, 200);
    const completed = await get(`/api/orders/${o.id}`);
    assert.equal(completed.json().status, 'Completado');
    assert.equal(completed.json().totalCents, 3500);
    assert.equal((await get(`/api/admin/orders/${o.id}`, cookies[2])).json().status, 'Completado');
    assert.deepEqual(
      (
        await owner.query(
          'SELECT id,stock,reserved,version FROM trade_e.products WHERE id=ANY($1::uuid[]) ORDER BY id',
          [[a, b]],
        )
      ).rows,
      inventory.rows,
    );
  });
  test('rechaza saltos, retrocesos y modalidades incompatibles sin cambiar el estado', async () => {
    const p = await product();
    const o = await pay(await order([{ productId: p, quantity: 1 }]));
    const sub = o.suborders[0]!;
    assert.equal((await advance(sub.id, 'ready_to_prepare', 'picked_up')).statusCode, 400);
    assert.equal((await advance(sub.id, 'ready_to_prepare', 'shipped')).statusCode, 400);
    assert.equal((await advance(sub.id, 'ready_to_prepare', 'preparing')).statusCode, 200);
    assert.equal((await advance(sub.id, 'preparing', 'ready_to_prepare')).statusCode, 400);
    assert.equal((await advance(sub.id, 'shipped', 'delivered')).statusCode, 400);
    assert.equal(
      (await get(`/api/seller/suborders/${sub.id}`, cookies[0])).json().status,
      'preparing',
    );
  });
  test('dos avances simultáneos del mismo paso no saltan otra etapa y una revisión antigua no avanza', async () => {
    const p = await product();
    const o = await pay(await order([{ productId: p, quantity: 1 }]));
    const id = o.suborders[0]!.id;
    const responses = await Promise.all([
      advance(id, 'ready_to_prepare', 'preparing'),
      advance(id, 'ready_to_prepare', 'preparing'),
    ]);
    assert.deepEqual(
      responses.map((r) => r.statusCode),
      [200, 200],
    );
    assert.equal((await get(`/api/seller/suborders/${id}`, cookies[0])).json().status, 'preparing');
    assert.equal((await advance(id, 'preparing', 'ready_for_pickup')).statusCode, 200);
    assert.equal((await advance(id, 'ready_to_prepare', 'preparing')).statusCode, 409);
  });
  test('administración consulta pedidos completos pero no resuelve pagos ni prepara por otra cuenta', async () => {
    const a = await product();
    const b = await product(stores[1]);
    const o = await order([
      { productId: a, quantity: 1 },
      { productId: b, quantity: 1 },
    ]);
    const inspection = await get(`/api/admin/orders/${o.id}`, cookies[2]);
    assert.equal(inspection.statusCode, 200, inspection.body);
    assert.equal(inspection.json().suborders.length, 2);
    assert.ok(!inspection.body.includes('password'));
    assert.equal((await get(`/api/orders/${o.id}`, cookies[2])).statusCode, 403);
    assert.equal(
      (await mutate(`/api/orders/${o.id}/payment`, { decision: 'approved' }, cookies[2]))
        .statusCode,
      403,
    );
    assert.equal((await get('/api/admin/orders', cookies[2])).statusCode, 200);
  });
  test('pausar una tienda oculta nuevas compras y conserva reservas y operación existente', async () => {
    const p = await product();
    const o = await order([{ productId: p, quantity: 1 }]);
    const current = await store();
    const response = await mutate(
      `/api/admin/stores/${current.id}/activation`,
      { active: false, expectedVersion: current.version },
      cookies[2],
      'PATCH',
    );
    assert.equal(response.statusCode, 200, response.body);
    try {
      assert.equal((await get(`/api/stores/${current.id}`)).statusCode, 404);
      assert.equal((await get(`/api/products/${p}`)).statusCode, 404);
      const q = await mutate('/api/cart/quote', { items: [{ productId: p, quantity: 1 }] });
      assert.deepEqual(q.json().unavailable, [p]);
      const paid = await pay(o);
      assert.equal(
        (await advance(paid.suborders[0]!.id, 'ready_to_prepare', 'preparing')).statusCode,
        200,
      );
      assert.equal((await get(`/api/seller/products/${p}`, cookies[0])).statusCode, 200);
    } finally {
      const latest = await store();
      assert.equal(
        (
          await mutate(
            `/api/admin/stores/${latest.id}/activation`,
            { active: true, expectedVersion: latest.version },
            cookies[2],
            'PATCH',
          )
        ).statusCode,
        200,
      );
    }
    assert.equal((await get(`/api/products/${p}`)).statusCode, 200);
  });
  test('dos cambios administrativos de la misma revisión de tienda producen éxito y conflicto', async () => {
    const s = await store();
    const url = `/api/admin/stores/${s.id}/activation`;
    const responses = await Promise.all([
      mutate(url, { active: false, expectedVersion: s.version }, cookies[2], 'PATCH'),
      mutate(url, { active: true, expectedVersion: s.version }, cookies[2], 'PATCH'),
    ]);
    assert.deepEqual(responses.map((r) => r.statusCode).sort(), [200, 409]);
    const latest = await store();
    assert.equal(latest.version, s.version + 1);
    if (!latest.active)
      assert.equal(
        (await mutate(url, { active: true, expectedVersion: latest.version }, cookies[2], 'PATCH'))
          .statusCode,
        200,
      );
  });
  test('la retirada administrativa prevalece sobre republicación y conserva el pedido histórico', async () => {
    const p = await product();
    const o = await order([{ productId: p, quantity: 1 }]);
    const current = await administrativeProduct(p);
    const url = `/api/admin/products/${p}/moderation`;
    const items = [{ productId: p, quantity: 1 }];
    const oldQuote = (await mutate('/api/cart/quote', { items })).json();
    const beforeCount = (await get('/api/platform')).json().productCount;
    const hidden = await mutate(
      url,
      { moderated: true, expectedVersion: current.version },
      cookies[2],
      'PATCH',
    );
    assert.equal(hidden.statusCode, 200, hidden.body);
    assert.equal(hidden.json().published, true);
    assert.equal((await get(`/api/products/${p}`)).statusCode, 404);
    assert.equal((await get(`/api/products?q=${p}`)).json().total, 0);
    assert.equal((await get('/api/platform')).json().productCount, beforeCount - 1);
    assert.deepEqual((await mutate('/api/cart/quote', { items })).json().unavailable, [p]);
    const staleKey = randomUUID();
    assert.equal(
      (
        await mutate('/api/orders', {
          idempotencyKey: staleKey,
          items,
          fingerprint: oldQuote.fingerprint,
          deliveries: [
            {
              storeId: stores[0],
              method: 'pickup',
              contactName: 'Contacto ficticio',
              contactPhone: '',
              city: '',
              address: '',
            },
          ],
        })
      ).statusCode,
      409,
    );
    assert.equal(
      (await owner.query('SELECT id FROM trade_e.orders WHERE idempotency_key=$1', [staleKey]))
        .rowCount,
      0,
    );
    const edited = await mutate(
      `/api/seller/products/${p}`,
      edit(p, hidden.json().version),
      cookies[0],
      'PUT',
    );
    assert.equal(edited.statusCode, 200, edited.body);
    assert.equal(edited.json().moderated, true);
    assert.equal((await get(`/api/products/${p}`)).statusCode, 404);
    assert.equal(
      (
        await mutate(
          `/api/seller/products/${p}`,
          { ...edit(p, edited.json().version), moderated: false },
          cookies[0],
          'PUT',
        )
      ).statusCode,
      400,
    );
    const paid = await pay(o);
    assert.equal(paid.totalCents, 1000);
    assert.equal(paid.suborders[0]!.items[0]!.name, `Producto operativo ${p}`);
    assert.equal(
      (
        await mutate(
          url,
          { moderated: false, expectedVersion: current.version },
          cookies[2],
          'PATCH',
        )
      ).statusCode,
      409,
    );
    assert.equal(
      (
        await mutate(
          url,
          { moderated: false, expectedVersion: edited.json().version + 1 },
          cookies[2],
          'PATCH',
        )
      ).statusCode,
      200,
    ); // Aprobar incrementó la revisión del producto.
    assert.equal((await get(`/api/products/${p}`)).statusCode, 200);
  });
  test('levantar una retirada no publica borradores ni reactiva una tienda pausada', async () => {
    const p = await product();
    const current = await administrativeProduct(p);
    const url = `/api/admin/products/${p}/moderation`;
    const hidden = await mutate(
      url,
      { moderated: true, expectedVersion: current.version },
      cookies[2],
      'PATCH',
    );
    assert.equal(hidden.statusCode, 200, hidden.body);
    const draft = await mutate(
      `/api/seller/products/${p}`,
      { ...edit(p, hidden.json().version), published: false },
      cookies[0],
      'PUT',
    );
    assert.equal(draft.statusCode, 200, draft.body);
    const restored = await mutate(
      url,
      { moderated: false, expectedVersion: draft.json().version },
      cookies[2],
      'PATCH',
    );
    assert.equal(restored.statusCode, 200);
    assert.equal(restored.json().published, false);
    assert.equal((await get(`/api/products/${p}`)).statusCode, 404);
    const s = await store();
    const paused = await mutate(
      `/api/admin/stores/${s.id}/activation`,
      { active: false, expectedVersion: s.version },
      cookies[2],
      'PATCH',
    );
    assert.equal(paused.statusCode, 200);
    try {
      assert.equal(
        (
          await mutate(
            `/api/seller/products/${p}`,
            edit(p, restored.json().version),
            cookies[0],
            'PUT',
          )
        ).statusCode,
        200,
      );
      assert.equal((await get(`/api/products/${p}`)).statusCode, 404);
    } finally {
      const latest = await store();
      assert.equal(
        (
          await mutate(
            `/api/admin/stores/${s.id}/activation`,
            { active: true, expectedVersion: latest.version },
            cookies[2],
            'PATCH',
          )
        ).statusCode,
        200,
      );
    }
    assert.equal((await get(`/api/products/${p}`)).statusCode, 200);
  });
  test('una imagen vinculada solo a publicaciones moderadas deja de ser pública y sigue disponible a su dueño', async () => {
    const p = await product();
    const imageId = randomUUID();
    media.push(imageId);
    const bytes = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=',
      'base64',
    );
    await owner.query(
      "INSERT INTO trade_e.media_assets(id,store_id,content_type,digest,bytes) VALUES($1,$2,'image/png',$3,$4)",
      [imageId, stores[0], createHash('sha256').update(bytes).digest('hex'), bytes],
    );
    await owner.query('UPDATE trade_e.products SET image_path=$2 WHERE id=$1', [
      p,
      `/api/media/${imageId}`,
    ]);
    assert.equal((await get(`/api/media/${imageId}`, '')).statusCode, 200);
    const current = await administrativeProduct(p);
    assert.equal(
      (
        await mutate(
          `/api/admin/products/${p}/moderation`,
          { moderated: true, expectedVersion: current.version },
          cookies[2],
          'PATCH',
        )
      ).statusCode,
      200,
    );
    assert.equal((await get(`/api/media/${imageId}`, '')).statusCode, 404);
    assert.equal((await get(`/api/media/${imageId}`, cookies[0])).statusCode, 200);
  });
  test('una edición de vendedor y una retirada administrativa con la misma revisión no se sobrescriben', async () => {
    const p = await product();
    const current = await administrativeProduct(p);
    const results = await Promise.all([
      mutate(`/api/seller/products/${p}`, edit(p, current.version), cookies[0], 'PUT'),
      mutate(
        `/api/admin/products/${p}/moderation`,
        { moderated: true, expectedVersion: current.version },
        cookies[2],
        'PATCH',
      ),
    ]);
    assert.deepEqual(results.map((r) => r.statusCode).sort(), [200, 409]);
    assert.equal((await administrativeProduct(p)).version, current.version + 1);
  });
  test('valida entradas y conserva la separación entre supervisión y propiedad', async () => {
    const p = await product();
    const s = await store();
    assert.equal(
      (
        await mutate(
          `/api/admin/stores/${s.id}/activation`,
          { active: false, expectedVersion: s.version, sellerId: users[1] },
          cookies[2],
          'PATCH',
        )
      ).statusCode,
      400,
    );
    assert.equal(
      (
        await mutate(
          `/api/admin/products/${p}/moderation`,
          { moderated: true, expectedVersion: 1, priceCents: 1 },
          cookies[2],
          'PATCH',
        )
      ).statusCode,
      400,
    );
    assert.equal(
      (await get('/api/seller/suborders?status=desconocido', cookies[0])).statusCode,
      400,
    );
    assert.equal((await get('/api/admin/products?page=-1', cookies[2])).statusCode, 400);
    assert.equal(
      (
        await mutate(
          `/api/admin/stores/${randomUUID()}/activation`,
          { active: false, expectedVersion: 1 },
          cookies[2],
          'PATCH',
        )
      ).statusCode,
      404,
    );
    assert.equal(
      (
        await mutate(
          `/api/admin/products/${randomUUID()}/moderation`,
          { moderated: true, expectedVersion: 1 },
          cookies[2],
          'PATCH',
        )
      ).statusCode,
      404,
    );
  });
  test('la paginación administrativa y por tienda conserva conteos y filtros', async () => {
    const ids: string[] = [];
    for (let i = 0; i < 22; i++) ids.push(await product(stores[1]));
    const first = await get(`/api/admin/products?store=${stores[1]}`, cookies[2]);
    const second = await get(`/api/admin/products?store=${stores[1]}&page=2`, cookies[2]);
    assert.equal(first.statusCode, 200, first.body);
    assert.equal(first.json().items.length, 20);
    assert.equal(first.json().total, second.json().total);
    assert.ok(
      [...first.json().items, ...second.json().items].every(
        (p: AdminProduct) => p.storeId === stores[1],
      ),
    );
    const p = ids[0]!;
    for (let i = 0; i < 21; i++) await order([{ productId: p, quantity: 1 }]);
    const list = await get('/api/seller/suborders?status=awaiting_payment', cookies[1]);
    const next = await get('/api/seller/suborders?status=awaiting_payment&page=2', cookies[1]);
    assert.equal(list.statusCode, 200, list.body);
    assert.equal(list.json().items.length, 20);
    assert.equal(list.json().total, next.json().total);
    assert.ok(next.json().items.length > 0);
    const all = [...list.json().items, ...next.json().items];
    assert.equal(new Set(all.map((s: SellerSuborder) => s.id)).size, all.length);
    assert.ok(all.every((s: SellerSuborder) => s.status === 'awaiting_payment'));
  });
});
