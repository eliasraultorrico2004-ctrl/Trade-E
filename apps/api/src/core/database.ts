/** Conexiones y límite transaccional de PostgreSQL. Evita crear una conexión por petición o mezclar conexiones en una transacción. */
import { Pool, PoolClient } from 'pg';

/**
 * Prepara un grupo pequeño de conexiones con tiempos de espera acotados.
 * @param connectionString Conexión privada del rol de ejecución.
 * @returns Pool compartido que debe cerrarse durante el apagado del servidor.
 */
export function createPool(connectionString: string): Pool {
  return new Pool({
    connectionString,
    max: 5,
    connectionTimeoutMillis: 3000,
    idleTimeoutMillis: 10000,
    statement_timeout: 5000,
    application_name: 'trade-e-api',
  });
}

/**
 * Ejecuta una operación en una sola conexión y revierte cualquier fallo.
 * No deben realizarse llamadas HTTP ni derivaciones de contraseña dentro del callback.
 * @param pool Grupo de conexiones de la aplicación.
 * @param operation Operación breve que empleará exclusivamente el cliente recibido.
 * @returns Resultado después de confirmar la transacción.
 * @throws El error original de la operación; la conexión siempre se devuelve al pool.
 */
export async function withTransaction<T>(
  pool: Pool,
  operation: (client: PoolClient) => Promise<T>,
): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await operation(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}
