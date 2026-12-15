/**
 * Genera la configuración privada inicial de la demostración, sin sobrescribirla.
 * Usa criptografía nativa y guarda los secretos solo en .env, excluido de Git.
 * Debe ejecutarse desde la raíz antes de preparar PostgreSQL o arrancar la API.
 */
import { randomBytes } from 'node:crypto';
import { existsSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const target = resolve('.env');
if (existsSync(target)) {
  console.log('Se conserva el archivo .env existente.');
} else {
  const ownerPassword = randomBytes(24).toString('hex');
  const appPassword = randomBytes(24).toString('hex');
  const demoPassword = randomBytes(18).toString('base64url');
  const content = [
    '# Configuración privada generada para la demostración local. No versionar.',
    'NODE_ENV=development',
    'API_HOST=127.0.0.1',
    'API_PORT=3000',
    'WEB_ORIGIN=http://localhost:4200',
    'DEMO_MODE=true',
    `DATABASE_URL=postgresql://trade_e_app:${appPassword}@127.0.0.1:55432/trade_e`,
    `DATABASE_ADMIN_URL=postgresql://trade_e_owner:${ownerPassword}@127.0.0.1:55432/trade_e`,
    `DEMO_PASSWORD=${demoPassword}`,
    '',
  ].join('\n');
  writeFileSync(target, content, { flag: 'wx', mode: 0o600 });
  console.log(
    'Se generó .env. Consulta DEMO_PASSWORD localmente para acceder a las cuentas ficticias.',
  );
}
