/**
 * Entrada de desarrollo compatible con el Node global existente en Windows.
 * Prepara Node 24 local mediante descarga oficial y SHA-256, y ejecuta todas las
 * tareas con ese binario. No cambia PATH persistente ni políticas del sistema.
 * Las dependencias se instalan con npm ci y el clúster pertenece solo a Trade-E.
 */
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { delimiter, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const version = (await readFile(join(root, '.node-version'), 'utf8')).trim();
if (!/^24\.\d+\.\d+$/.test(version) || process.platform !== 'win32')
  throw new Error('Este ejecutor prepara Node 24 para Windows.');
const tools = join(root, '.tools');
const runtimeDirectory = join(tools, `node-v${version}-win-x64`);
const runtime = join(runtimeDirectory, 'node.exe');
const npmCli = join(runtimeDirectory, 'node_modules', 'npm', 'bin', 'npm-cli.js');
const environment = {
  ...process.env,
  PATH: `${runtimeDirectory}${delimiter}${process.env.PATH ?? ''}`,
};

/**
 * Ejecuta un proceso con argumentos separados y propaga un fallo sin continuar tareas dependientes.
 * @param {string} executable Ejecutable de confianza local.
 * @param {string[]} args Argumentos de la tarea.
 * @returns {Promise<void>} Finaliza al terminar el proceso hijo.
 */
function run(executable, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(executable, args, {
      cwd: root,
      env: environment,
      stdio: 'inherit',
      windowsHide: true,
    });
    child.once('error', () => reject(new Error('No se pudo iniciar una herramienta local.')));
    child.once('exit', (code, signal) => {
      if (code === 0) resolve();
      else reject(new Error(signal ? 'Tarea detenida.' : `La tarea finalizó con código ${code}.`));
    });
  });
}

/**
 * Descarga la distribución oficial solo si no está preparada y verifica su SHA-256.
 * La extracción utiliza tar.exe de Windows; no ejecuta scripts descargados ni cambia el sistema.
 */
async function prepareRuntime() {
  if (existsSync(runtime)) return;
  await mkdir(tools, { recursive: true });
  const archiveName = `node-v${version}-win-x64.zip`;
  const baseUrl = `https://nodejs.org/dist/v${version}`;
  const [archiveResponse, checksumsResponse] = await Promise.all([
    fetch(`${baseUrl}/${archiveName}`),
    fetch(`${baseUrl}/SHASUMS256.txt`),
  ]);
  if (!archiveResponse.ok || !checksumsResponse.ok)
    throw new Error('No se pudo descargar Node desde el servidor oficial.');
  const archive = Buffer.from(await archiveResponse.arrayBuffer());
  const checksums = await checksumsResponse.text();
  const line = checksums.split('\n').find((item) => item.trim().endsWith(` ${archiveName}`));
  const expected = line?.trim().split(/\s+/)[0];
  const actual = createHash('sha256').update(archive).digest('hex');
  if (!expected || actual !== expected)
    throw new Error('La descarga no coincide con su suma SHA-256 publicada.');
  const archivePath = join(tools, archiveName);
  await writeFile(archivePath, archive);
  await run('tar.exe', ['-xf', archivePath, '-C', tools]);
  if (!existsSync(runtime))
    throw new Error('No se encontró el ejecutable después de extraer Node.');
}

/** @param {string[]} args Argumentos de npm ejecutados con la versión local. @returns {Promise<void>} Tarea completada. */
function npm(args) {
  return run(runtime, [npmCli, ...args]);
}

/** @param {string} action Acción de PostgreSQL local. @returns {Promise<void>} Tarea completada. */
function postgres(action) {
  return run(runtime, ['--env-file=.env', 'scripts/postgres-local.mjs', action]);
}

const action = process.argv[2] ?? 'help';
try {
  if (action === 'help') {
    console.log(
      'Uso: node scripts/trade-e.mjs setup|dev|build|lint|test|format:check|db:start|db:stop|db:status|db:migrate|db:seed|db:check|build:contracts',
    );
  } else {
    await prepareRuntime();
    if (action === 'setup') {
      await npm(['ci', '--no-audit']);
      await run(runtime, ['scripts/crear-entorno.mjs']);
      await postgres('start');
      await run(runtime, ['--env-file=.env', 'scripts/database.mjs', 'setup']);
      for (const task of ['db:migrate', 'db:seed', 'db:check', 'build:contracts'])
        await npm(['run', task]);
    } else if (action === 'db:start' || action === 'db:stop' || action === 'db:status') {
      await postgres(action.split(':')[1]);
    } else if (
      [
        'dev',
        'build',
        'lint',
        'test',
        'format',
        'format:check',
        'db:migrate',
        'db:seed',
        'db:check',
        'build:contracts',
      ].includes(action)
    ) {
      await npm(['run', action]);
    } else throw new Error('Tarea desconocida. Consulta node scripts/trade-e.mjs help.');
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
