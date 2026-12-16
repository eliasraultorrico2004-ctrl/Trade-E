/** Consultas públicas mínimas para conectar la portada Angular con los datos ficticios persistidos. No implementa el catálogo completo. */
import { FastifyInstance } from 'fastify';
import { Pool } from 'pg';
import { PlatformInfo, StoreSummary } from '@trade-e/contracts';

/**
 * Registra GET /api/platform: información pública, sin parámetros ni credenciales.
 * @param app Servidor con el manejador central de errores.
 * @param pool Conexiones de ejecución con permisos de lectura.
 */
export function registerPlatformRoutes(app: FastifyInstance, pool: Pool): void {
  app.get('/api/platform', async (): Promise<PlatformInfo> => {
    // Solo se presentan tiendas activas y publicaciones visibles; no se exponen propietarios ni hashes.
    const stores = await pool.query<StoreSummary>(
      'SELECT id,name,city FROM trade_e.stores WHERE active ORDER BY name',
    );
    const count = await pool.query<{ count: number }>(
      'SELECT count(*)::int AS count FROM trade_e.products p JOIN trade_e.stores s ON s.id = p.store_id WHERE p.published AND NOT p.moderated AND s.active',
    );
    return {
      name: 'Trade-E',
      country: 'BO',
      currency: 'BOB',
      demoMode: true,
      stores: stores.rows,
      productCount: count.rows[0]?.count ?? 0,
    };
  });
}
