/** Integración del registro público: perfil impuesto por SQL/API, sesión atómica, correos duplicados y límite de intentos. Elimina solo cuentas cuyos correos se generan en esta suite. */
import assert from 'node:assert/strict';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { before, after, describe, test } from 'node:test';
import { Pool } from 'pg';
import { FastifyInstance } from 'fastify';
import { createApp } from '../src/app.js';
import { loadConfig } from '../src/config.js';
import { createPool } from '../src/core/database.js';
import { verifyPassword } from '../src/modules/auth/password.js';
const config = loadConfig();
const owner = new Pool({ connectionString: process.env['DATABASE_ADMIN_URL'] });
const pool = createPool(config.databaseUrl);
const emails: string[] = [];
let app: FastifyInstance;
let ip = 1;
/** @returns Datos ficticios exclusivos; registra el correo incluso si se pierde la respuesta de creación. */
function input() {
  const email = `registro-${randomUUID()}@trade-e.example`;
  emails.push(email);
  return {
    name: 'Persona de demostración',
    email,
    password: randomBytes(18).toString('base64url'),
  };
}
/** @param payload Datos públicos manipulables. @param remoteAddress IP de documentación para aislar contadores de distintas pruebas. @returns Respuesta HTTP inyectada, sin puerto. */
function register(payload: object, remoteAddress = `192.0.2.${ip++}`) {
  return app.inject({
    method: 'POST',
    url: '/api/auth/register',
    remoteAddress,
    headers: { origin: config.webOrigin },
    payload,
  });
}

describe('Registro público de compradores', { concurrency: false }, () => {
  before(async () => {
    app = await createApp({ config, pool, logging: false });
  });
  after(async () => {
    await owner.query('DELETE FROM trade_e.users WHERE email=ANY($1::text[])', [emails]);
    await app.close();
    await owner.end();
  });
  test('crea solo comprador, deriva la contraseña y establece una cookie HttpOnly verificable', async () => {
    const data = input();
    const response = await register({
      ...data,
      name: '  Persona ficticia  ',
      email: data.email.toUpperCase(),
    });
    assert.equal(response.statusCode, 201, response.body);
    const user = response.json().user;
    assert.equal(user.role, 'buyer');
    assert.equal(user.storeId, null);
    assert.equal(user.name, 'Persona ficticia');
    assert.equal(user.email, data.email);
    const cookie = response.cookies.find((c) => c.name === 'trade_e_session')!;
    assert.ok(cookie);
    assert.equal(cookie.httpOnly, true);
    assert.equal(cookie.sameSite, 'Strict');
    assert.equal(cookie.path, '/api');
    const stored = (
      await owner.query('SELECT role,password_hash FROM trade_e.users WHERE id=$1', [user.id])
    ).rows[0];
    assert.equal(stored.role, 'buyer');
    assert.equal(await verifyPassword(data.password, stored.password_hash), true);
    assert.ok(!response.body.includes(data.password));
    assert.ok(!response.body.includes(stored.password_hash));
    assert.ok(!response.body.includes(cookie.value));
    assert.equal(
      (
        await owner.query('SELECT user_id FROM trade_e.sessions WHERE token_hash=$1', [
          createHash('sha256').update(cookie.value).digest('hex'),
        ])
      ).rows[0].user_id,
      user.id,
    );
    assert.equal(
      (
        await app.inject({
          url: '/api/auth/me',
          headers: { cookie: `trade_e_session=${cookie.value}` },
        })
      ).json().user.id,
      user.id,
    );
  });
  test('rechaza perfiles/tiendas inyectados y no puede insertar un rol privilegiado con el rol API', async () => {
    const data = input();
    for (const extra of [{ role: 'admin' }, { role: 'seller' }, { storeId: randomUUID() }])
      assert.equal((await register({ ...data, ...extra })).statusCode, 400);
    assert.equal(
      (await owner.query('SELECT id FROM trade_e.users WHERE email=$1', [data.email])).rowCount,
      0,
    );
    await assert.rejects(
      pool.query(
        "INSERT INTO trade_e.users(id,email,display_name,password_hash,role) VALUES($1,$2,'Prueba','no-utilizable','admin')",
        [randomUUID(), data.email],
      ),
      { code: '42501' },
    );
  });
  test('dos registros simultáneos del mismo correo producen una cuenta y una sesión', async () => {
    const data = input();
    const results = await Promise.all([
      register(data),
      register({ ...data, email: data.email.toUpperCase() }),
    ]);
    assert.deepEqual(results.map((r) => r.statusCode).sort(), [201, 409]);
    const users = await owner.query('SELECT id FROM trade_e.users WHERE email=$1', [data.email]);
    assert.equal(users.rowCount, 1);
    assert.equal(
      (
        await owner.query('SELECT count(*)::int AS n FROM trade_e.sessions WHERE user_id=$1', [
          users.rows[0].id,
        ])
      ).rows[0].n,
      1,
    );
  });
  test('un correo ya registrado no reemplaza su nombre, contraseña o perfil', async () => {
    const data = input();
    assert.equal((await register(data)).statusCode, 201);
    assert.equal(
      (
        await register({
          ...data,
          name: 'Otro nombre',
          password: randomBytes(18).toString('base64url'),
        })
      ).statusCode,
      409,
    );
    const user = (
      await owner.query(
        'SELECT display_name,password_hash,role FROM trade_e.users WHERE email=$1',
        [data.email],
      )
    ).rows[0];
    assert.equal(user.display_name, data.name);
    assert.equal(user.role, 'buyer');
    assert.equal(await verifyPassword(data.password, user.password_hash), true);
  });
  test('valida nombre, correo, contraseña y origen antes de crear una cuenta', async () => {
    const data = input();
    for (const changed of [
      { name: '   ' },
      { name: '' },
      { email: 'incorrecto' },
      { password: 'corta' },
      { password: 'x'.repeat(129) },
      { password: '😀'.repeat(100) },
    ])
      assert.equal((await register({ ...data, ...changed })).statusCode, 400);
    assert.equal(
      (
        await app.inject({
          method: 'POST',
          url: '/api/auth/register',
          headers: { origin: 'https://otro.example' },
          payload: data,
        })
      ).statusCode,
      403,
    );
    assert.equal(
      (await owner.query('SELECT id FROM trade_e.users WHERE email=$1', [data.email])).rowCount,
      0,
    );
  });
  test('el registro limita intentos por IP sin compartir el contador con otras pruebas', async () => {
    const data = input();
    for (let i = 0; i < 5; i++)
      assert.equal((await register({ ...data, name: '   ' }, '192.0.2.250')).statusCode, 400);
    assert.equal((await register(data, '192.0.2.250')).statusCode, 429);
  });
});
