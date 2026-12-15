/**
 * Administración reproducible de la base local: setup, migrate, seed y check.
 * Usa pg y la conexión propietaria únicamente para estructura y datos iniciales.
 * Las migraciones se verifican por SHA-256 y se aplican con bloqueo y transacción.
 * No contiene órdenes de borrado ni modifica una instalación PostgreSQL ajena.
 */
import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import pg from 'pg';
import { hashPassword } from '../apps/api/src/modules/auth/password.ts';

const { Client } = pg;
const action = process.argv[2];
const adminUrl = process.env.DATABASE_ADMIN_URL;
const runtimeUrl = process.env.DATABASE_URL;
if (!adminUrl || !runtimeUrl) throw new Error('Falta la configuración de PostgreSQL en .env.');

/**
 * Impide que las utilidades preparatorias alteren bases remotas o de otros proyectos.
 * @param {string} connectionString Dirección de conexión privada.
 * @returns {URL} Dirección local validada.
 */
function localUrl(connectionString) {
  const url = new URL(connectionString);
  if (url.hostname !== '127.0.0.1' || url.port !== '55432' || url.pathname !== '/trade_e') {
    throw new Error('Esta utilidad solo administra la base aislada trade_e en 127.0.0.1:55432.');
  }
  return url;
}

localUrl(adminUrl);
localUrl(runtimeUrl);

/**
 * Crea el rol de ejecución sin privilegios administrativos y la base del proyecto.
 * Las instrucciones CREATE DATABASE se ejecutan fuera de una transacción por exigencia de PostgreSQL.
 */
async function setup() {
  const connection = localUrl(adminUrl);
  connection.pathname = '/postgres';
  const client = new Client({ connectionString: connection.href });
  await client.connect();
  try {
    const role = await client.query("SELECT 1 FROM pg_roles WHERE rolname = 'trade_e_app'");
    if (!role.rowCount) {
      // PostgreSQL no admite parámetros en CREATE ROLE; format(%L) escapa el secreto sin registrarlo.
      const statement = await client.query(
        "SELECT format('CREATE ROLE trade_e_app LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION PASSWORD %L', $1::text) AS sql",
        [decodeURIComponent(localUrl(runtimeUrl).password)],
      );
      await client.query(statement.rows[0].sql);
    }
    const database = await client.query("SELECT 1 FROM pg_database WHERE datname = 'trade_e'");
    if (!database.rowCount) await client.query('CREATE DATABASE trade_e OWNER trade_e_owner');
    await client.query('REVOKE ALL ON DATABASE trade_e FROM PUBLIC');
    await client.query('GRANT CONNECT ON DATABASE trade_e TO trade_e_app');
    console.log('Base y rol de ejecución preparados. Se conservaron los elementos existentes.');
  } finally {
    await client.end();
  }
}

/**
 * Aplica archivos SQL inmutables en orden y detecta modificaciones posteriores.
 * @param {pg.Client} client Conexión propietaria exclusiva durante la operación.
 */
async function migrate(client) {
  const directory = new URL('../database/migrations/', import.meta.url);
  const files = (await readdir(directory)).filter((name) => name.endsWith('.sql')).sort();
  // El bloqueo pertenece a la misma transacción y conexión que registra las migraciones.
  await client.query('BEGIN');
  try {
    await client.query('SELECT pg_advisory_xact_lock(74920318)');
    await client.query(
      'CREATE TABLE IF NOT EXISTS public.schema_migrations (name text PRIMARY KEY, checksum text NOT NULL, applied_at timestamptz NOT NULL DEFAULT now())',
    );
    for (const name of files) {
      const sql = await readFile(new URL(name, directory), 'utf8');
      const checksum = createHash('sha256').update(sql).digest('hex');
      const previous = await client.query(
        'SELECT checksum FROM public.schema_migrations WHERE name = $1',
        [name],
      );
      if (previous.rowCount) {
        if (previous.rows[0].checksum !== checksum)
          throw new Error(`La migración ${name} ya aplicada cambió. Crea otra migración.`);
        continue;
      }
      await client.query(sql);
      await client.query('INSERT INTO public.schema_migrations(name, checksum) VALUES ($1, $2)', [
        name,
        checksum,
      ]);
      console.log(`Migración aplicada: ${name}`);
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  }
}

/**
 * Carga identidades y catálogo ficticios sin sobrescribir cambios del desarrollador.
 * Calcula las derivaciones antes de abrir la transacción para mantenerla corta.
 * @param {pg.Client} client Conexión propietaria para los datos iniciales.
 */
async function seed(client) {
  const password = process.env.DEMO_PASSWORD;
  if (!password) throw new Error('Falta DEMO_PASSWORD en el entorno local.');
  const fixture = JSON.parse(
    await readFile(new URL('../database/seeds/demo.json', import.meta.url), 'utf8'),
  );
  const users = await Promise.all(
    fixture.users.map(async (user) => ({ ...user, hash: await hashPassword(password) })),
  );
  await client.query('BEGIN');
  try {
    for (const user of users)
      await client.query(
        'INSERT INTO trade_e.users(id,email,display_name,password_hash,role) VALUES ($1,$2,$3,$4,$5) ON CONFLICT (id) DO NOTHING',
        [user.id, user.email, user.name, user.hash, user.role],
      );
    for (const store of fixture.stores)
      await client.query(
        'INSERT INTO trade_e.stores(id,seller_id,name,city,pickup_point) VALUES ($1,$2,$3,$4,$5) ON CONFLICT (id) DO NOTHING',
        [store.id, store.sellerId, store.name, store.city, store.pickupPoint],
      );
    for (const category of fixture.categories)
      await client.query(
        'INSERT INTO trade_e.categories(id,name) VALUES ($1,$2) ON CONFLICT (id) DO NOTHING',
        [category.id, category.name],
      );
    for (const product of fixture.products)
      await client.query(
        'INSERT INTO trade_e.products(id,store_id,category_id,name,description,image_path,price_cents,stock,published) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,true) ON CONFLICT (id) DO NOTHING',
        [
          product.id,
          product.storeId,
          product.categoryId,
          product.name,
          product.description,
          product.imagePath,
          product.priceCents,
          product.stock,
        ],
      );
    await client.query('COMMIT');
    console.log(
      'Carga completada: 5 cuentas ficticias, 3 tiendas, 4 categorías y 18 productos de referencia.',
    );
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  }
}

/** Consulta conteos y confirma que la conexión de la API no sea propietaria ni superusuario. */
async function check() {
  const client = new Client({ connectionString: runtimeUrl });
  await client.connect();
  try {
    const counts = await client.query(
      'SELECT (SELECT count(*)::int FROM trade_e.users) AS users, (SELECT count(*)::int FROM trade_e.stores) AS stores, (SELECT count(*)::int FROM trade_e.categories) AS categories, (SELECT count(*)::int FROM trade_e.products) AS products',
    );
    const role = await client.query(
      'SELECT current_user AS role, rolsuper AS superuser, rolcreatedb AS create_database FROM pg_roles WHERE rolname = current_user',
    );
    if (
      role.rows[0].role !== 'trade_e_app' ||
      role.rows[0].superuser ||
      role.rows[0].create_database
    )
      throw new Error('La conexión de ejecución tiene privilegios inesperados.');
    console.log(
      JSON.stringify({ ...counts.rows[0], runtimeRole: role.rows[0].role, superuser: false }),
    );
  } finally {
    await client.end();
  }
}

try {
  if (action === 'setup') await setup();
  else if (action === 'check') await check();
  else if (action === 'migrate' || action === 'seed') {
    const client = new Client({ connectionString: adminUrl });
    await client.connect();
    try {
      if (action === 'migrate') await migrate(client);
      else await seed(client);
    } finally {
      await client.end();
    }
  } else throw new Error('Uso: node --env-file=.env scripts/database.mjs setup|migrate|seed|check');
} catch (error) {
  console.error(`No se completó la tarea de base de datos: ${error.message}`);
  process.exitCode = 1;
}
