/** Autenticación y autorización centralizadas. Conserva tokens fuera del contrato público y obtiene roles de PostgreSQL. */
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { LoginRequest, RegisterRequest, SessionUser, UserRole } from '@trade-e/contracts';
import { ApiFailure } from '../../core/failure.js';
import { AuthRepository } from './auth.repository.js';
import { hashPassword, verifyPassword } from './password.js';

export const SESSION_SECONDS = 8 * 60 * 60;

/** Resultado interno del acceso; token y vencimiento solo se utilizan para construir la cookie. */
interface NewSession {
  user: SessionUser;
  token: string;
  expiresAt: Date;
}

/** Servicio reutilizable por las rutas y por futuros casos de uso protegidos. */
export class AuthService {
  private readonly dummyHash = hashPassword(randomBytes(24).toString('hex'));

  /** @param repository Persistencia de credenciales y sesiones. */
  constructor(private readonly repository: AuthRepository) {}

  /**
   * Registra solo compradores y entrega una sesión nueva, sin cambiar perfiles existentes.
   * @param input Nombre ficticio, correo y contraseña de 12–128 caracteres validados por esquema.
   * @returns Identidad pública y material privado para establecer la cookie.
   * @throws ApiFailure 400 para nombre vacío o 409 si ya existe el correo.
   */
  async register(input: RegisterRequest): Promise<NewSession> {
    const name = input.name.trim();
    if (!name) throw new ApiFailure(400, 'INVALID_NAME', 'Escribe un nombre de demostración.');
    if (input.password.length < 12 || input.password.length > 128)
      throw new ApiFailure(
        400,
        'INVALID_PASSWORD',
        'La contraseña debe tener entre 12 y 128 caracteres.',
      );
    const user: SessionUser = {
      id: randomUUID(),
      name,
      email: input.email.trim().toLowerCase(),
      role: 'buyer',
      storeId: null,
    };
    const passwordHash = await hashPassword(input.password);
    const token = randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + SESSION_SECONDS * 1000);
    await this.repository.registerBuyer(user, passwordHash, this.tokenHash(token), expiresAt);
    return { user, token, expiresAt };
  }

  /**
   * Valida credenciales y crea una sesión revocable con vencimiento fijo.
   * La derivación ficticia también se comprueba para correos inexistentes, reduciendo diferencias evidentes de tiempo.
   * @param credentials Correo y contraseña previamente validados por el esquema HTTP.
   * @returns Datos públicos y token privado de la nueva sesión.
   * @throws ApiFailure 401 para cualquier combinación incorrecta.
   */
  async login(credentials: LoginRequest): Promise<NewSession> {
    const record = await this.repository.findCredentials(credentials.email.trim().toLowerCase());
    const valid = await verifyPassword(
      credentials.password,
      record?.passwordHash ?? (await this.dummyHash),
    );
    if (!record || !valid)
      throw new ApiFailure(401, 'INVALID_CREDENTIALS', 'Correo o contraseña incorrectos.');
    const token = randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + SESSION_SECONDS * 1000);
    await this.repository.createSession(record.id, this.tokenHash(token), expiresAt);
    const user: SessionUser = {
      id: record.id,
      name: record.name,
      email: record.email,
      role: record.role,
      storeId: record.storeId,
    };
    return { user, token, expiresAt };
  }

  /**
   * Exige una sesión vigente y, opcionalmente, alguno de los perfiles indicados.
   * @param token Cookie opaca; no se interpreta como un perfil o identificador de usuario.
   * @param roles Perfiles que admite la operación; vacío admite cualquier identidad autenticada.
   * @returns Identidad recuperada desde la sesión persistida.
   * @throws ApiFailure 401 sin sesión o 403 con un perfil insuficiente.
   */
  async requireSession(
    token: string | undefined,
    roles: readonly UserRole[] = [],
  ): Promise<SessionUser> {
    if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token))
      throw new ApiFailure(401, 'AUTH_REQUIRED', 'Inicia sesión para continuar.');
    const user = await this.repository.findSession(this.tokenHash(token));
    if (!user) throw new ApiFailure(401, 'AUTH_REQUIRED', 'La sesión no está disponible o venció.');
    if (roles.length && !roles.includes(user.role))
      throw new ApiFailure(403, 'FORBIDDEN', 'Tu perfil no tiene permiso para esta operación.');
    if (user.role === 'seller' && !user.storeId)
      throw new ApiFailure(
        403,
        'STORE_REQUIRED',
        'La cuenta de vendedor no tiene una tienda asignada.',
      );
    return user;
  }

  /**
   * Revoca la sesión actual; repetir el cierre no produce un error.
   * @param token Cookie actual, si existe.
   */
  async logout(token: string | undefined): Promise<void> {
    if (token) await this.repository.revokeSession(this.tokenHash(token));
  }

  /** @param token Token aleatorio que nunca se almacena en texto plano. @returns Huella para búsquedas parametrizadas. */
  private tokenHash(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }
}
