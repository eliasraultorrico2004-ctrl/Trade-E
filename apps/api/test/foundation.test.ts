/**
 * Pruebas de integración de la base técnica contra el PostgreSQL aislado.
 * Verifican sesión persistida, origen, perfiles, revocación e integridad.
 * Solo eliminan las sesiones creadas por esta suite; los cambios de catálogo
 * se realizan dentro de transacciones revertidas. No prueban compras futuras.
 */
import assert from 'node:assert/strict';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { after, before, describe, test } from 'node:test';
import { Pool } from 'pg';
import { FastifyInstance } from 'fastify';
import { createApp } from '../src/app.js';
import { loadConfig } from '../src/config.js';
import { createPool, withTransaction } from '../src/core/database.js';
import { hashPassword, verifyPassword } from '../src/modules/auth/password.js';

const config = loadConfig();
const createdHashes: string[] = [];
const owner = new Pool({ connectionString: process.env['DATABASE_ADMIN_URL'], max: 1 });
const pool = createPool(config.databaseUrl);
let app: FastifyInstance;

/**
 * Accede con una cuenta ficticia y registra la sesión para su limpieza selectiva.
 * @param email Correo precargado del perfil que se desea comprobar.
 * @returns Cookie de la sesión; no se registra ni se incluye en mensajes de prueba.
 */
async function login(email: string): Promise<string> {
  const response = await app.inject({
    method: 'POST',
    url: '/api/auth/login',
    headers: { origin: config.webOrigin },
    payload: { email, password: process.env['DEMO_PASSWORD'] },
  });
  assert.equal(response.statusCode, 200);
  const cookie = response.cookies.find((item) => item.name === 'trade_e_session');
  assert.ok(cookie);
  assert.equal(cookie.httpOnly, true);
  assert.equal(cookie.sameSite, 'Strict');
  assert.equal(cookie.path, '/api');
  const tokenHash = createHash('sha256').update(cookie.value).digest('hex');
  createdHashes.push(tokenHash);
  const stored = await owner.query('SELECT token_hash FROM trade_e.sessions WHERE token_hash=$1', [
    tokenHash,
  ]);
  assert.equal(stored.rowCount, 1);
  assert.ok(!response.body.includes('passwordHash'));
  assert.ok(!response.body.includes(cookie.value));
  return `trade_e_session=${cookie.value}`;
}

describe('Base técnica de Trade-E', { concurrency: false }, () => {
  before(async () => {
    app = await createApp({ config, pool, logging: false });
  });
  after(async () => {
    if (createdHashes.length)
      await owner.query('DELETE FROM trade_e.sessions WHERE token_hash=ANY($1::text[])', [
        createdHashes,
      ]);
    await app.close();
    await owner.end();
  });

  test('comprueba salud y datos públicos persistidos sin exponer cuentas', async () => {
    assert.equal((await app.inject('/api/health/live')).statusCode, 200);
    assert.equal((await app.inject('/api/health/ready')).statusCode, 200);
    const response = await app.inject('/api/platform');
    const body = response.json();
    assert.equal(body.demoMode, true);
    assert.equal(body.currency, 'BOB');
    const expected = await owner.query(
      'SELECT (SELECT count(*)::int FROM trade_e.stores WHERE active) AS stores,(SELECT count(*)::int FROM trade_e.products p JOIN trade_e.stores s ON s.id=p.store_id WHERE p.published AND NOT p.moderated AND s.active) AS products',
    );
    assert.equal(body.stores.length, expected.rows[0].stores);
    assert.equal(body.productCount, expected.rows[0].products);
    assert.ok(!response.body.includes('sellerId'));
    assert.ok(!response.body.includes('password'));
  });

  test('rechaza acceso anónimo y mutaciones de otro origen', async () => {
    assert.equal((await app.inject('/api/auth/me')).statusCode, 401);
    assert.equal((await app.inject('/api/seller/context')).statusCode, 401);
    const response = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      headers: { origin: 'https://otro.example' },
      payload: { email: 'comprador@trade-e.example', password: 'incorrecta' },
    });
    assert.equal(response.statusCode, 403);
    const missingOrigin = await app.inject({ method: 'POST', url: '/api/auth/logout' });
    assert.equal(missingOrigin.statusCode, 403);
  });

  test('valida JSON y no permite inyectar un rol desde el cuerpo', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      headers: { origin: config.webOrigin },
      payload: {
        email: 'comprador@trade-e.example',
        password: process.env['DEMO_PASSWORD'],
        role: 'admin',
      },
    });
    assert.equal(response.statusCode, 400);
    const text = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      headers: { origin: config.webOrigin, 'content-type': 'text/plain' },
      payload: 'datos no JSON',
    });
    assert.equal(text.statusCode, 415);
  });

  test('devuelve el mismo error público para credenciales incorrectas o correo inexistente', async () => {
    const responses = [];
    for (const email of ['comprador@trade-e.example', 'inexistente@trade-e.example']) {
      responses.push(
        await app.inject({
          method: 'POST',
          url: '/api/auth/login',
          headers: { origin: config.webOrigin },
          payload: { email, password: 'contraseña incorrecta' },
        }),
      );
    }
    assert.equal(responses[0]?.statusCode, 401);
    assert.equal(responses[1]?.statusCode, 401);
    assert.deepEqual(responses[0]?.json(), responses[1]?.json());
  });

  test('el comprador conserva su perfil y no accede a áreas operativas', async () => {
    const cookie = await login('comprador@trade-e.example');
    const response = await app.inject({ url: '/api/auth/me', headers: { cookie } });
    assert.equal(response.json().user.role, 'buyer');
    assert.equal(response.json().user.storeId, null);
    assert.equal(
      (await app.inject({ url: '/api/seller/context', headers: { cookie, 'x-role': 'seller' } }))
        .statusCode,
      403,
    );
    assert.equal(
      (await app.inject({ url: '/api/admin/context', headers: { cookie } })).statusCode,
      403,
    );
    const closed = await app.inject({
      method: 'POST',
      url: '/api/auth/logout',
      headers: { cookie, origin: config.webOrigin },
    });
    assert.equal(closed.statusCode, 204);
    assert.equal((await app.inject({ url: '/api/auth/me', headers: { cookie } })).statusCode, 401);
    assert.equal(
      (
        await app.inject({
          method: 'POST',
          url: '/api/auth/logout',
          headers: { cookie, origin: config.webOrigin },
        })
      ).statusCode,
      204,
    );
  });

  test('cada vendedor obtiene su tienda desde la sesión; el administrador tiene otro perfil', async () => {
    const seller1 = await login('vendedor1@trade-e.example');
    const seller2 = await login('vendedor2@trade-e.example');
    const first = await app.inject({
      url: '/api/seller/context',
      headers: { cookie: seller1, 'x-store-id': 'otra-tienda' },
    });
    const second = await app.inject({ url: '/api/seller/context', headers: { cookie: seller2 } });
    assert.equal(first.statusCode, 200);
    assert.notEqual(first.json().user.storeId, second.json().user.storeId);
    assert.equal(
      (await app.inject({ url: '/api/admin/context', headers: { cookie: seller1 } })).statusCode,
      403,
    );
    const admin = await login('admin@trade-e.example');
    assert.equal(
      (await app.inject({ url: '/api/admin/context', headers: { cookie: admin } })).statusCode,
      200,
    );
    assert.equal(
      (await app.inject({ url: '/api/seller/context', headers: { cookie: admin } })).statusCode,
      403,
    );
  });

  test('una sesión expirada no autentica y solo se guarda su hash', async () => {
    const token = randomBytes(32).toString('base64url');
    const hash = createHash('sha256').update(token).digest('hex');
    createdHashes.push(hash);
    await owner.query(
      "INSERT INTO trade_e.sessions(token_hash,user_id,expires_at) SELECT $1,id,now()-interval '1 minute' FROM trade_e.users WHERE email='comprador@trade-e.example'",
      [hash],
    );
    assert.equal(
      (await app.inject({ url: '/api/auth/me', headers: { cookie: `trade_e_session=${token}` } }))
        .statusCode,
      401,
    );
  });

  test('el rol de ejecución puede reservar pero no cambiar propiedad ni borrar productos', async () => {
    const privileges = await pool.query(
      "SELECT rolsuper,rolcreatedb,has_column_privilege(current_user,'trade_e.products','reserved','UPDATE') AS can_update,has_column_privilege(current_user,'trade_e.products','store_id','UPDATE') AS can_reassign FROM pg_roles WHERE rolname=current_user",
    );
    assert.equal(privileges.rows[0].rolsuper, false);
    assert.equal(privileges.rows[0].rolcreatedb, false);
    assert.equal(privileges.rows[0].can_update, true);
    assert.equal(privileges.rows[0].can_reassign, false);
    await assert.rejects(pool.query('DELETE FROM trade_e.products WHERE false'), {
      code: '42501',
    });
  });

  test('un fallo revierte la transacción y devuelve la conexión al pool', async () => {
    const hash = randomBytes(32).toString('hex');
    await assert.rejects(
      withTransaction(pool, async (client) => {
        await client.query(
          "INSERT INTO trade_e.sessions(token_hash,user_id,expires_at) SELECT $1,id,now()+interval '1 hour' FROM trade_e.users WHERE email='comprador@trade-e.example'",
          [hash],
        );
        throw new Error('Fallo controlado de integración.');
      }),
      /Fallo controlado/,
    );
    assert.equal(
      (await pool.query('SELECT 1 FROM trade_e.sessions WHERE token_hash=$1', [hash])).rowCount,
      0,
    );
    assert.equal((await pool.query('SELECT 1 AS value')).rows[0].value, 1);
  });

  test('PostgreSQL impide reservas excesivas y precios no positivos', async () => {
    for (const statement of [
      'UPDATE trade_e.products SET reserved=stock+1',
      'UPDATE trade_e.products SET price_cents=0',
    ]) {
      await owner.query('BEGIN');
      try {
        await assert.rejects(owner.query(statement), { code: '23514' });
      } finally {
        await owner.query('ROLLBACK');
      }
    }
  });

  test('el pago persistido debe tener el mismo importe que el pedido general', async () => {
    await owner.query('BEGIN');
    try {
      const id = randomUUID();
      await owner.query(
        "INSERT INTO trade_e.orders(id,buyer_id,idempotency_key,request_hash,total_cents) SELECT $1,id,$2,'huella-ficticia',10000 FROM trade_e.users WHERE email='comprador@trade-e.example'",
        [id, randomUUID()],
      );
      await assert.rejects(
        owner.query('INSERT INTO trade_e.payments(order_id,amount_cents) VALUES ($1,9999)', [id]),
        { code: '23503' },
      );
    } finally {
      await owner.query('ROLLBACK');
    }
  });

  test('un artículo de otra tienda no puede incorporarse a un subpedido', async () => {
    await owner.query('BEGIN');
    try {
      const orderId = randomUUID();
      const suborderId = randomUUID();
      await owner.query(
        "INSERT INTO trade_e.orders(id,buyer_id,idempotency_key,request_hash,total_cents) SELECT $1,id,$2,'prueba-tienda',10000 FROM trade_e.users WHERE email='comprador@trade-e.example'",
        [orderId, randomUUID()],
      );
      await owner.query(
        "INSERT INTO trade_e.suborders(id,order_id,store_id,store_name,delivery,contact_name,pickup_point,subtotal_cents,delivery_fee_cents) SELECT $1,$2,id,name,'pickup','Persona ficticia',pickup_point,10000,0 FROM trade_e.stores WHERE name='Andes Studio'",
        [suborderId, orderId],
      );
      await assert.rejects(
        owner.query(
          "INSERT INTO trade_e.order_items(id,suborder_id,store_id,product_id,product_name,unit_price_cents,quantity) SELECT $1,$2,suborder.store_id,product.id,product.name,product.price_cents,1 FROM trade_e.suborders suborder CROSS JOIN trade_e.products product JOIN trade_e.stores store ON store.id=product.store_id WHERE suborder.id=$2 AND store.name='Nexo Digital' LIMIT 1",
          [randomUUID(), suborderId],
        ),
        { code: '23503' },
      );
    } finally {
      await owner.query('ROLLBACK');
    }
  });

  test('el acceso limita intentos repetidos', async () => {
    let status = 0;
    for (let attempt = 0; attempt < 11; attempt++)
      status = (
        await app.inject({
          method: 'POST',
          url: '/api/auth/login',
          headers: { origin: config.webOrigin },
          payload: { email: 'inexistente@trade-e.example', password: 'contraseña incorrecta' },
        })
      ).statusCode;
    assert.equal(status, 429);
  });
});

test('la derivación usa sales distintas y rechaza formatos y contraseñas incorrectos', async () => {
  const password = randomBytes(18).toString('base64url');
  const first = await hashPassword(password);
  const second = await hashPassword(password);
  assert.notEqual(first, second);
  assert.equal(await verifyPassword(password, first), true);
  assert.equal(await verifyPassword('otra contraseña', first), false);
  assert.equal(await verifyPassword(password, 'formato inválido'), false);
});
