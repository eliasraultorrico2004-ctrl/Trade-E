/**
 * Integración del catálogo con cuentas y tiendas exclusivas de esta suite.
 * Comprueba aislamiento, búsqueda, archivos, revisiones y reservas reales en PostgreSQL.
 * La limpieza elimina únicamente los identificadores que esta suite creó, sin modificar tiendas del usuario.
 */
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { before, after, describe, test } from 'node:test';
import { Pool } from 'pg';
import { FastifyInstance } from 'fastify';
import { ProductWrite, SellerProduct } from '@trade-e/contracts';
import { createApp } from '../src/app.js';
import { loadConfig } from '../src/config.js';
import { createPool } from '../src/core/database.js';
import { hashPassword } from '../src/modules/auth/password.js';

const config = loadConfig();
const owner = new Pool({ connectionString: process.env['DATABASE_ADMIN_URL'], max: 1 });
const marker = randomBytes(6).toString('hex');
const password = randomBytes(18).toString('base64url');
const userIds = [randomUUID(), randomUUID(), randomUUID()];
const storeIds = [randomUUID(), randomUUID()];
const productIds: string[] = [];
const cookies: string[] = [];
const png =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl6/eoAAAAASUVORK5CYII=';
let app: FastifyInstance;
let published: SellerProduct;
let hidden: SellerProduct;
let other: SellerProduct;

/** @param index Identidad de prueba. @returns Cookie efímera sin registrar su valor. */
async function login(index: number): Promise<string> {
  const response = await app.inject({
    method: 'POST',
    url: '/api/auth/login',
    headers: { origin: config.webOrigin },
    payload: { email: `catalog-${marker}-${index}@example.test`, password },
  });
  assert.equal(response.statusCode, 200);
  const cookie = response.cookies.find((item) => item.name === 'trade_e_session');
  assert.ok(cookie);
  return `trade_e_session=${cookie.value}`;
}
/** @param name Nombre ficticio. @param price Importe entero. @param publish Visibilidad inicial. @returns Campos editables de prueba. */
function input(name: string, price = 12345, publish = true): ProductWrite {
  return {
    name,
    description: 'Descripción ficticia de integración.',
    categoryId: 'audio',
    imagePath: '/assets/products/audio.svg',
    priceCents: price,
    stock: 10,
    published: publish,
  };
}
/** @param product Ficha propia. @param changes Cambios de prueba. @returns PUT completo con la revisión actual. */
function update(product: SellerProduct, changes: Partial<ProductWrite> = {}) {
  return {
    ...input(product.name, product.priceCents, product.published),
    description: product.description,
    categoryId: product.category.id,
    imagePath: product.imagePath,
    stock: product.stock,
    ...changes,
    expectedVersion: product.version,
  };
}
/** @param index Propietario ficticio. @param body Campos nuevos. @returns Publicación creada para su limpieza selectiva. */
async function create(index: number, body: ProductWrite): Promise<SellerProduct> {
  const response = await app.inject({
    method: 'POST',
    url: '/api/seller/products',
    headers: { cookie: cookies[index]!, origin: config.webOrigin },
    payload: body,
  });
  assert.equal(response.statusCode, 201);
  const product = response.json<SellerProduct>();
  productIds.push(product.id);
  return product;
}

describe('Catálogo y publicaciones por vendedor', { concurrency: false }, () => {
  before(async () => {
    const hash = await hashPassword(password);
    for (let index = 0; index < userIds.length; index++)
      await owner.query(
        'INSERT INTO trade_e.users(id,email,display_name,password_hash,role) VALUES ($1,$2,$3,$4,$5)',
        [
          userIds[index],
          `catalog-${marker}-${index}@example.test`,
          'Identidad ficticia de catálogo',
          hash,
          index < 2 ? 'seller' : 'buyer',
        ],
      );
    for (let index = 0; index < storeIds.length; index++)
      await owner.query(
        "INSERT INTO trade_e.stores(id,seller_id,name,city,pickup_point) VALUES ($1,$2,$3,'La Paz','Punto ficticio de integración')",
        [storeIds[index], userIds[index], `Tienda de integración ${marker}-${index}`],
      );
    app = await createApp({ config, pool: createPool(config.databaseUrl), logging: false });
    for (let index = 0; index < userIds.length; index++) cookies.push(await login(index));
    published = await create(0, input(`Audífonos ${marker}`, 12345));
    hidden = await create(0, input(`Borrador ${marker}`, 5000, false));
    other = await create(1, input(`Otro artículo ${marker}`, 30000));
  });
  after(async () => {
    await owner.query('DELETE FROM trade_e.products WHERE id=ANY($1::uuid[])', [productIds]);
    await owner.query('DELETE FROM trade_e.media_assets WHERE store_id=ANY($1::uuid[])', [
      storeIds,
    ]);
    await owner.query('DELETE FROM trade_e.stores WHERE id=ANY($1::uuid[])', [storeIds]);
    await owner.query('DELETE FROM trade_e.users WHERE id=ANY($1::uuid[])', [userIds]);
    if (app) await app.close();
    await owner.end();
  });

  test('busca sin tildes, conserva texto literal y oculta campos internos', async () => {
    const response = await app.inject({ url: `/api/products?q=AUDIFONOS%20${marker}` });
    assert.equal(response.statusCode, 200);
    const body = response.json();
    assert.equal(body.total, 1);
    assert.equal(body.items[0].id, published.id);
    assert.ok(!response.body.includes('reserved'));
    assert.ok(!response.body.includes('sellerId'));
    assert.ok(!response.body.includes('published'));
    assert.equal(
      (await app.inject(`/api/products?q=${encodeURIComponent("%' OR 1=1 --")}`)).json().total,
      0,
    );
  });
  test('filtra por tienda, categoría y precio, y pagina con total estable', async () => {
    const result = (
      await app.inject(
        `/api/products?store=${storeIds[0]}&category=audio&minPriceCents=12345&maxPriceCents=12345&pageSize=1`,
      )
    ).json();
    assert.equal(result.total, 1);
    assert.equal(result.items[0].id, published.id);
    const beyond = (await app.inject(`/api/products?store=${storeIds[0]}&page=999`)).json();
    assert.equal(beyond.total, 1);
    assert.equal(beyond.items.length, 0);
    const prices = (await app.inject(`/api/products?q=${marker}&sort=price-desc`))
      .json()
      .items.map((item: { priceCents: number }) => item.priceCents);
    assert.deepEqual(prices, [30000, 12345]);
  });
  test('rechaza intervalos invertidos, valores no enteros y órdenes no permitidos', async () => {
    for (const query of [
      'minPriceCents=200&maxPriceCents=100',
      'page=0',
      'pageSize=31',
      'minPriceCents=1.5',
      'sort=price-desc%3BDROP%20TABLE',
    ])
      assert.equal((await app.inject('/api/products?' + query)).statusCode, 400);
    assert.equal((await app.inject('/api/products/no-es-un-uuid')).statusCode, 400);
  });
  test('un borrador no se consulta públicamente y cada vendedor solo ve su tienda', async () => {
    assert.equal((await app.inject(`/api/products/${hidden.id}`)).statusCode, 404);
    const own = (
      await app.inject({
        url: '/api/seller/products',
        headers: { cookie: cookies[0]!, 'x-store-id': storeIds[1]! },
      })
    ).json();
    assert.equal(own.total, 2);
    assert.ok(own.items.every((item: SellerProduct) => item.store.id === storeIds[0]));
    assert.equal(
      (
        await app.inject({
          url: `/api/seller/products/${published.id}`,
          headers: { cookie: cookies[1]! },
        })
      ).statusCode,
      404,
    );
    assert.equal(
      (await app.inject({ url: '/api/seller/products', headers: { cookie: cookies[2]! } }))
        .statusCode,
      403,
    );
    assert.equal((await app.inject('/api/seller/products')).statusCode, 401);
  });
  test('no permite cambiar propietario, reservas o recursos de otra tienda', async () => {
    const alien = await app.inject({
      method: 'PUT',
      url: `/api/seller/products/${published.id}`,
      headers: { cookie: cookies[1]!, origin: config.webOrigin },
      payload: update(published, { priceCents: 1 }),
    });
    assert.equal(alien.statusCode, 404);
    for (const extra of [{ storeId: storeIds[1] }, { reserved: 0 }])
      assert.equal(
        (
          await app.inject({
            method: 'POST',
            url: '/api/seller/products',
            headers: { cookie: cookies[0]!, origin: config.webOrigin },
            payload: { ...input('No debe crearse'), ...extra },
          })
        ).statusCode,
        400,
      );
    const noOrigin = await app.inject({
      method: 'POST',
      url: '/api/seller/products',
      headers: { cookie: cookies[0]! },
      payload: input('No debe crearse'),
    });
    assert.equal(noOrigin.statusCode, 403);
  });
  test('valida importes enteros, categorías, contenido vacío y URLs de imagen', async () => {
    for (const changes of [
      { priceCents: 1.2 },
      { stock: -1 },
      { name: '   ' },
      { categoryId: 'no-existe' },
      { imagePath: 'https://externo.example/imagen.png' },
    ])
      assert.equal(
        (
          await app.inject({
            method: 'POST',
            url: '/api/seller/products',
            headers: { cookie: cookies[0]!, origin: config.webOrigin },
            payload: { ...input('Inválido'), ...changes },
          })
        ).statusCode,
        400,
      );
  });
  test('un cambio de precio se persiste y una edición antigua no lo sobrescribe', async () => {
    const changed = await app.inject({
      method: 'PUT',
      url: `/api/seller/products/${published.id}`,
      headers: { cookie: cookies[0]!, origin: config.webOrigin },
      payload: update(published, { priceCents: 19999 }),
    });
    assert.equal(changed.statusCode, 200);
    const previous = published;
    published = changed.json();
    assert.equal(published.version, previous.version + 1);
    assert.equal((await app.inject(`/api/products/${published.id}`)).json().priceCents, 19999);
    assert.equal(
      (
        await app.inject({
          method: 'PUT',
          url: `/api/seller/products/${published.id}`,
          headers: { cookie: cookies[0]!, origin: config.webOrigin },
          payload: update(previous, { priceCents: 1 }),
        })
      ).statusCode,
      409,
    );
  });
  test('dos ediciones simultáneas de la misma revisión producen un éxito y un conflicto', async () => {
    const responses = await Promise.all(
      [20000, 21000].map((priceCents) =>
        app.inject({
          method: 'PUT',
          url: `/api/seller/products/${published.id}`,
          headers: { cookie: cookies[0]!, origin: config.webOrigin },
          payload: update(published, { priceCents }),
        }),
      ),
    );
    assert.deepEqual(responses.map((response) => response.statusCode).sort(), [200, 409]);
    published = responses.find((response) => response.statusCode === 200)!.json();
  });
  test('las existencias no pueden bajar de las unidades reservadas', async () => {
    await owner.query('UPDATE trade_e.products SET reserved=4 WHERE id=$1', [published.id]);
    assert.equal(
      (
        await app.inject({
          method: 'PUT',
          url: `/api/seller/products/${published.id}`,
          headers: { cookie: cookies[0]!, origin: config.webOrigin },
          payload: update(published, { stock: 3 }),
        })
      ).statusCode,
      409,
    );
    const row = await owner.query('SELECT stock,reserved FROM trade_e.products WHERE id=$1', [
      published.id,
    ]);
    assert.equal(row.rows[0].stock, 10);
    assert.equal(row.rows[0].reserved, 4);
    await owner.query('UPDATE trade_e.products SET reserved=0 WHERE id=$1', [published.id]);
  });
  test('retirar una publicación la oculta sin borrar el registro y puede republicarse', async () => {
    const response = await app.inject({
      method: 'PUT',
      url: `/api/seller/products/${published.id}`,
      headers: { cookie: cookies[0]!, origin: config.webOrigin },
      payload: update(published, { published: false }),
    });
    assert.equal(response.statusCode, 200);
    published = response.json();
    assert.equal((await app.inject(`/api/products/${published.id}`)).statusCode, 404);
    assert.equal(
      (await owner.query('SELECT 1 FROM trade_e.products WHERE id=$1', [published.id])).rowCount,
      1,
    );
    const again = await app.inject({
      method: 'PUT',
      url: `/api/seller/products/${published.id}`,
      headers: { cookie: cookies[0]!, origin: config.webOrigin },
      payload: update(published, { published: true }),
    });
    assert.equal(again.statusCode, 200);
    published = again.json();
  });
  test('una tienda pausada oculta fichas y listados públicos pero mantiene el panel propio', async () => {
    await owner.query('UPDATE trade_e.stores SET active=false WHERE id=$1', [storeIds[0]]);
    try {
      assert.equal((await app.inject(`/api/products/${published.id}`)).statusCode, 404);
      assert.equal((await app.inject(`/api/stores/${storeIds[0]}`)).statusCode, 404);
      assert.equal((await app.inject(`/api/products?store=${storeIds[0]}`)).json().total, 0);
      assert.equal(
        (await app.inject({ url: '/api/seller/products', headers: { cookie: cookies[0]! } })).json()
          .store.active,
        false,
      );
    } finally {
      await owner.query('UPDATE trade_e.stores SET active=true WHERE id=$1', [storeIds[0]]);
    }
  });
  test('valida y persiste imágenes, reutiliza copias y restringe borradores y referencias ajenas', async () => {
    const upload = await app.inject({
      method: 'POST',
      url: '/api/seller/images',
      headers: { cookie: cookies[0]!, origin: config.webOrigin },
      payload: { contentType: 'image/png', base64: png },
    });
    assert.equal(upload.statusCode, 201);
    const path = upload.json().imagePath;
    const duplicate = await app.inject({
      method: 'POST',
      url: '/api/seller/images',
      headers: { cookie: cookies[0]!, origin: config.webOrigin },
      payload: { contentType: 'image/png', base64: png },
    });
    assert.equal(duplicate.json().imagePath, path);
    assert.equal((await app.inject(path)).statusCode, 404);
    assert.equal(
      (await app.inject({ url: path, headers: { cookie: cookies[1]! } })).statusCode,
      404,
    );
    assert.equal(
      (await app.inject({ url: path, headers: { cookie: cookies[0]! } })).statusCode,
      200,
    );
    assert.equal(
      (
        await app.inject({
          method: 'PUT',
          url: `/api/seller/products/${other.id}`,
          headers: { cookie: cookies[1]!, origin: config.webOrigin },
          payload: update(other, { imagePath: path }),
        })
      ).statusCode,
      400,
    );
    const linked = await app.inject({
      method: 'PUT',
      url: `/api/seller/products/${published.id}`,
      headers: { cookie: cookies[0]!, origin: config.webOrigin },
      payload: update(published, { imagePath: path }),
    });
    assert.equal(linked.statusCode, 200);
    published = linked.json();
    const publicImage = await app.inject(path);
    assert.equal(publicImage.statusCode, 200);
    assert.ok(String(publicImage.headers['content-type']).startsWith('image/png'));
    assert.deepEqual(publicImage.rawPayload, Buffer.from(png, 'base64'));
  });
  test('rechaza archivos disfrazados, contenido no canónico y cargas de compradores', async () => {
    for (const payload of [
      { contentType: 'image/jpeg', base64: png },
      { contentType: 'image/png', base64: Buffer.from('<svg></svg>').toString('base64') },
      { contentType: 'image/png', base64: png + ' ' },
    ])
      assert.equal(
        (
          await app.inject({
            method: 'POST',
            url: '/api/seller/images',
            headers: { cookie: cookies[0]!, origin: config.webOrigin },
            payload,
          })
        ).statusCode,
        400,
      );
    assert.equal(
      (
        await app.inject({
          method: 'POST',
          url: '/api/seller/images',
          headers: { cookie: cookies[2]!, origin: config.webOrigin },
          payload: { contentType: 'image/png', base64: png },
        })
      ).statusCode,
      403,
    );
  });
});
