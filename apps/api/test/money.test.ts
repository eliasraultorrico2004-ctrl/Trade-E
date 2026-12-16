/** Comprueba importes de formularios con ejemplos que evitan redondeos y ambigüedades de separadores. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { editablePrice, priceToCents } from '../../web/src/app/shared/money.js';

test('los formularios convierten coma o punto a centavos exactos sin aceptar milésimas', () => {
  assert.equal(priceToCents('125,45'), 12545);
  assert.equal(priceToCents('0.01'), 1);
  assert.equal(priceToCents('1.1'), 110);
  assert.equal(priceToCents('1,01'), 101);
  assert.equal(priceToCents('0'), 0);
  assert.equal(priceToCents('1000000.00'), 100000000);
  for (const value of ['1.005', '1.000,00', '1e3', '-1', '', '1000000.01'])
    assert.equal(priceToCents(value), null);
  assert.equal(editablePrice(101), '1,01');
  assert.equal(editablePrice(100), '1,00');
});
