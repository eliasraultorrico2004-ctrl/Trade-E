/**
 * Inicia, consulta o detiene únicamente el clúster PostgreSQL de Trade-E.
 * Ejecuta herramientas oficiales ya instaladas mediante argumentos separados,
 * sin servicios de Windows ni cambios de políticas de PowerShell.
 * La contraseña temporal de initdb se elimina al finalizar su uso.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const localDirectory = join(root, '.local');
const dataDirectory = join(localDirectory, 'postgres');
const bin = process.env.POSTGRES_BIN ?? 'C:\\Program Files\\PostgreSQL\\17\\bin';
const pgCtl = join(bin, 'pg_ctl.exe');
const action = process.argv[2] ?? 'start';
if (!existsSync(pgCtl))
  throw new Error('No se encontró PostgreSQL 17. Configura POSTGRES_BIN en .env.');

/**
 * Ejecuta una herramienta sin construir comandos de shell ni exponer secretos.
 * @param {string} executable Ruta del ejecutable.
 * @param {string[]} args Argumentos separados.
 * @param {boolean} quiet Indica si solo interesa su código de salida.
 * @returns {number} Código del proceso.
 */
function run(executable, args, quiet = false) {
  const result = spawnSync(executable, args, {
    stdio: quiet ? 'ignore' : 'inherit',
    windowsHide: true,
  });
  if (result.error) throw new Error('No se pudo ejecutar una herramienta de PostgreSQL.');
  return result.status ?? 1;
}

if (action === 'start') {
  const connection = new URL(process.env.DATABASE_ADMIN_URL ?? '');
  if (
    connection.hostname !== '127.0.0.1' ||
    connection.port !== '55432' ||
    connection.username !== 'trade_e_owner' ||
    connection.pathname !== '/trade_e'
  )
    throw new Error('La preparación requiere la base aislada trade_e en 127.0.0.1:55432.');
  if (!existsSync(join(dataDirectory, 'PG_VERSION'))) {
    mkdirSync(localDirectory, { recursive: true });
    const passwordFile = join(localDirectory, 'postgres-init-password.tmp');
    writeFileSync(passwordFile, decodeURIComponent(connection.password), {
      flag: 'wx',
      mode: 0o600,
    });
    try {
      const status = run(join(bin, 'initdb.exe'), [
        '-D',
        dataDirectory,
        '-U',
        'trade_e_owner',
        '--encoding=UTF8',
        '--locale=C',
        '--auth-host=scram-sha-256',
        '--auth-local=scram-sha-256',
        `--pwfile=${passwordFile}`,
      ]);
      if (status !== 0) throw new Error('No se pudo inicializar el clúster del proyecto.');
    } finally {
      // La ruta es fija y está dentro de .local; no se eliminan directorios ni datos de la base.
      unlinkSync(passwordFile);
    }
  }
  if (run(pgCtl, ['-D', dataDirectory, 'status'], true) === 0) {
    console.log('PostgreSQL de Trade-E ya está iniciado.');
  } else {
    mkdirSync(dirname(join(localDirectory, 'postgres.log')), { recursive: true });
    process.exitCode = run(pgCtl, [
      '-D',
      dataDirectory,
      '-l',
      join(localDirectory, 'postgres.log'),
      '-o',
      '-h 127.0.0.1 -p 55432',
      '-w',
      '-t',
      '30',
      'start',
    ]);
  }
} else if (action === 'stop') {
  process.exitCode = run(pgCtl, ['-D', dataDirectory, '-w', '-t', '30', 'stop', '-m', 'fast']);
} else if (action === 'status') {
  process.exitCode = run(pgCtl, ['-D', dataDirectory, 'status']);
} else throw new Error('Acción válida: start, stop o status.');
