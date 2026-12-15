/** Lee y valida configuración privada de la API; ningún valor secreto se incluye en respuestas o mensajes de error. */

/** Configuración explícita que puede sustituirse en pruebas sin modificar variables globales. */
export interface ApiConfig {
  databaseUrl: string;
  host: string;
  port: number;
  webOrigin: string;
  secureCookies: boolean;
}

/**
 * Valida el entorno antes de abrir conexiones o escuchar peticiones.
 * @param environment Variables inyectadas por Node o por las pruebas.
 * @returns Configuración normalizada de una demostración local.
 * @throws Error cuando faltan datos o se intenta usar el modo real no implementado.
 */
export function loadConfig(environment: NodeJS.ProcessEnv = process.env): ApiConfig {
  if (environment['DEMO_MODE'] !== 'true') throw new Error('Esta versión requiere DEMO_MODE=true.');
  const databaseUrl = environment['DATABASE_URL'];
  if (!databaseUrl) throw new Error('Falta DATABASE_URL.');
  let connection: URL;
  try {
    connection = new URL(databaseUrl);
  } catch {
    throw new Error('DATABASE_URL no tiene un formato válido.');
  }
  if (connection.username !== 'trade_e_app')
    throw new Error('La API requiere su rol de ejecución trade_e_app.');
  const port = Number(environment['API_PORT'] ?? '3000');
  if (!Number.isInteger(port) || port < 1024 || port > 65535)
    throw new Error('API_PORT debe ser un puerto entre 1024 y 65535.');
  const webOrigin = environment['WEB_ORIGIN'] ?? 'http://localhost:4200';
  const origin = new URL(webOrigin);
  if (origin.origin !== webOrigin || !['http:', 'https:'].includes(origin.protocol))
    throw new Error('WEB_ORIGIN debe contener únicamente un origen HTTP o HTTPS.');
  if (origin.protocol !== 'https:' && !['localhost', '127.0.0.1'].includes(origin.hostname))
    throw new Error('Los orígenes externos requieren HTTPS.');
  if (environment['NODE_ENV'] === 'production' && origin.protocol !== 'https:')
    throw new Error('Producción requiere HTTPS.');
  return {
    databaseUrl,
    host: environment['API_HOST'] ?? '127.0.0.1',
    port,
    webOrigin,
    secureCookies: origin.protocol === 'https:',
  };
}
