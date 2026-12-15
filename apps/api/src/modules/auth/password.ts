/**
 * Derivación y comparación de contraseñas de Trade-E mediante scrypt nativo.
 * Compartido únicamente por el servidor y la carga de cuentas ficticias;
 * nunca forma parte del paquete de contratos ni del código Angular.
 */
import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';

const KEY_LENGTH = 64;
const OPTIONS = { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

/**
 * Ejecuta la derivación fuera del hilo de peticiones.
 * @param password Contraseña sin registrar ni persistir en texto plano.
 * @param salt Sal individual expresada en hexadecimal.
 * @returns Clave derivada de longitud constante.
 */
function derive(password: string, salt: string): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, KEY_LENGTH, OPTIONS, (error, key) => {
      if (error) reject(error);
      else resolve(key);
    });
  });
}

/**
 * Crea una derivación con sal aleatoria y formato identificable.
 * @param password Contraseña de entre 12 y 128 caracteres para cuentas nuevas.
 * @returns Valor persistible que no permite recuperar la contraseña original.
 * @throws Error cuando la longitud no cumple la política del proyecto.
 */
export async function hashPassword(password: string): Promise<string> {
  if (password.length < 12 || password.length > 128) {
    throw new Error('La contraseña debe tener entre 12 y 128 caracteres.');
  }
  const salt = randomBytes(16).toString('hex');
  const key = await derive(password, salt);
  return `scrypt-v1$${salt}$${key.toString('hex')}`;
}

/**
 * Compara una contraseña con la derivación almacenada, sin comparar bytes a mano.
 * @param password Contraseña recibida en el acceso.
 * @param encoded Derivación con versión, sal y clave.
 * @returns Verdadero cuando coincide; falso para un formato inválido.
 */
export async function verifyPassword(password: string, encoded: string): Promise<boolean> {
  const [version, salt, expected] = encoded.split('$');
  if (
    version !== 'scrypt-v1' ||
    !salt ||
    !expected ||
    !/^[a-f0-9]{32}$/.test(salt) ||
    !/^[a-f0-9]{128}$/.test(expected)
  ) {
    return false;
  }
  const actual = await derive(password, salt);
  return timingSafeEqual(Buffer.from(expected, 'hex'), actual);
}
