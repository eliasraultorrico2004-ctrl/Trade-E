/** Conversión de entradas decimales a centavos sin redondear decimales adicionales ni aceptar separadores de miles. */
import { CATALOG_LIMITS } from '@trade-e/contracts';

/**
 * Interpreta bolivianos con coma o punto decimal y como máximo dos cifras decimales.
 * @param value Texto del formulario; una cadena vacía no representa un importe.
 * @returns Entero acotado de centavos o null si no es válido; admite cero para filtros.
 */
export function priceToCents(value: string): number | null {
  const match = /^(\d{1,7})(?:[.,](\d{1,2}))?$/.exec(value.trim());
  if (!match?.[1]) return null;
  const cents = Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'));
  return cents <= CATALOG_LIMITS.priceCents ? cents : null;
}

/**
 * @param cents Importe entero de la API.
 * @returns Texto decimal editable con dos cifras.
 */
export function editablePrice(cents: number): string {
  return `${Math.floor(cents / 100)},${String(cents % 100).padStart(2, '0')}`;
}
