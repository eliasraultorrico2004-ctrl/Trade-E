/** Pruebas del límite de confianza del carrito local: corrupción y cantidades manipuladas nunca se restauran como líneas válidas. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readCart } from '../../web/src/app/core/cart-state.js';
const id = '40000000-0000-4000-8000-000000000001';
test('restaura solo identificadores y cantidades, descartando precios o datos ajenos al contrato', () => {
  assert.deepEqual(
    readCart(
      JSON.stringify([{ productId: id, quantity: 2, priceCents: 1, address: 'No conservar' }]),
    ),
    [{ productId: id, quantity: 2 }],
  );
});
test('rechaza documentos dañados, referencias inválidas, duplicados y límites manipulados', () => {
  for (const raw of [
    null,
    '{',
    '{}',
    'null',
    JSON.stringify([{ productId: 'otro', quantity: 1 }]),
    ...[-1, 0, 100, 1.5, '2'].map((quantity) => JSON.stringify([{ productId: id, quantity }])),
    JSON.stringify([
      { productId: id, quantity: 1 },
      { productId: id, quantity: 1 },
    ]),
    JSON.stringify(Array(51).fill({ productId: id, quantity: 1 })),
  ])
    assert.deepEqual(readCart(raw), []);
});
