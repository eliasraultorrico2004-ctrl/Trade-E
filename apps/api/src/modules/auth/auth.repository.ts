/** Persistencia de identidades y sesiones con consultas parametrizadas. No decide permisos ni expone hashes al frontend. */
import { Pool } from 'pg';
import { SessionUser } from '@trade-e/contracts';
import { withTransaction } from '../../core/database.js';
import { ApiFailure } from '../../core/failure.js';

/** Identidad interna que añade la derivación de contraseña solo durante el acceso. */
export interface CredentialRecord extends SessionUser {
  passwordHash: string;
}

/** Repositorio de autenticación limitado a usuarios, tiendas asociadas y sesiones opacas. */
export class AuthRepository {
  /** @param pool Conexiones de ejecución sin propiedad ni privilegios de administración. */
  constructor(private readonly pool: Pool) {}

  /**
   * Crea comprador y sesión de forma indivisible; role usa el valor buyer de SQL.
   * @param user Identidad nueva con UUID generado en servidor.
   * @param passwordHash Derivación scrypt realizada fuera de la transacción.
   * @param tokenHash Única representación persistida del token opaco.
   * @param expiresAt Vencimiento fijo de sesión.
   * @throws ApiFailure 409 si el correo normalizado ya está registrado, incluso en una carrera de registro.
   */
  async registerBuyer(
    user: SessionUser,
    passwordHash: string,
    tokenHash: string,
    expiresAt: Date,
  ): Promise<void> {
    await withTransaction(this.pool, async (client) => {
      const result = await client.query(
        'INSERT INTO trade_e.users(id,email,display_name,password_hash) VALUES($1,$2,$3,$4) ON CONFLICT(email) DO NOTHING RETURNING id',
        [user.id, user.email, user.name, passwordHash],
      );
      if (!result.rowCount)
        throw new ApiFailure(
          409,
          'EMAIL_REGISTERED',
          'Este correo ya está registrado. Inicia sesión con esa cuenta.',
        );
      await client.query(
        'INSERT INTO trade_e.sessions(token_hash,user_id,expires_at) VALUES($1,$2,$3)',
        [tokenHash, user.id, expiresAt],
      );
    });
  }

  /**
   * Busca una identidad normalizada, incluyendo su tienda aunque esté pausada.
   * @param email Correo en minúsculas; se envía como parámetro SQL.
   * @returns Identidad interna o null cuando no existe.
   */
  async findCredentials(email: string): Promise<CredentialRecord | null> {
    const result = await this.pool.query<CredentialRecord>(
      `SELECT u.id, u.email, u.display_name AS name, u.role,
              u.password_hash AS "passwordHash", s.id AS "storeId"
       FROM trade_e.users u LEFT JOIN trade_e.stores s ON s.seller_id = u.id
       WHERE u.email = $1`,
      [email],
    );
    return result.rows[0] ?? null;
  }

  /**
   * Persiste únicamente el hash del token de sesión.
   * @param userId Identidad autenticada.
   * @param tokenHash Huella SHA-256 del token aleatorio.
   * @param expiresAt Vencimiento fijo de la sesión.
   */
  async createSession(userId: string, tokenHash: string, expiresAt: Date): Promise<void> {
    await this.pool.query(
      'INSERT INTO trade_e.sessions(token_hash,user_id,expires_at) VALUES ($1,$2,$3)',
      [tokenHash, userId, expiresAt],
    );
  }

  /**
   * Recupera una sesión vigente sin confiar en un rol enviado por el navegador.
   * @param tokenHash Huella del token recibido.
   * @returns Perfil público obtenido de PostgreSQL o null si expiró o fue revocado.
   */
  async findSession(tokenHash: string): Promise<SessionUser | null> {
    const result = await this.pool.query<SessionUser>(
      `SELECT u.id, u.email, u.display_name AS name, u.role, s.id AS "storeId"
       FROM trade_e.sessions session JOIN trade_e.users u ON u.id = session.user_id
       LEFT JOIN trade_e.stores s ON s.seller_id = u.id
       WHERE session.token_hash = $1 AND session.expires_at > now()`,
      [tokenHash],
    );
    return result.rows[0] ?? null;
  }

  /** @param tokenHash Huella de la única sesión que el usuario solicita revocar. */
  async revokeSession(tokenHash: string): Promise<void> {
    await this.pool.query('DELETE FROM trade_e.sessions WHERE token_hash = $1', [tokenHash]);
  }
}
