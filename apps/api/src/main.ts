/** Entrada del proceso HTTP. Valida el entorno, comparte el pool y cierra conexiones al recibir una señal de parada. */
import { createApp } from './app.js';
import { loadConfig } from './config.js';
import { createPool } from './core/database.js';

const config = loadConfig();
const pool = createPool(config.databaseUrl);
const app = await createApp({ config, pool });

/** Cierra el servidor y su pool antes de finalizar el proceso. */
async function shutdown(): Promise<void> {
  await app.close();
}

process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);
try {
  await app.listen({ host: config.host, port: config.port });
} catch (error) {
  app.log.error(error, 'No se pudo iniciar la API.');
  await app.close();
  process.exitCode = 1;
}
