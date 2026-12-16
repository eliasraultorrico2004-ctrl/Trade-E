/** Verifica que el retorno tras acceso/registro conserve el perfil y no permita destinos externos. Es independiente de Angular y cookies. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { authDestination } from '../../web/src/app/core/auth-navigation.js';
test('el retorno de autenticación admite solo rutas locales del perfil correcto', () => {
  const id = '40000000-0000-4000-8000-000000000001';
  assert.equal(authDestination('buyer', '/compra'), '/compra');
  assert.equal(authDestination('seller', `/vendedor/pedidos/${id}`), `/vendedor/pedidos/${id}`);
  assert.equal(
    authDestination('admin', '/administracion/productos?store=' + id),
    '/administracion/productos?store=' + id,
  );
  assert.equal(authDestination('buyer', '/administracion/tiendas'), '/sin-permiso');
  assert.equal(authDestination('seller', '/compras'), '/sin-permiso');
  for (const path of [
    'https://otro.example',
    '//otro.example',
    '/\\otro.example',
    '/vendedor/productos-inventados',
  ])
    assert.equal(authDestination('buyer', path), '/catalogo');
  assert.equal(authDestination('admin', null), '/administracion/tiendas');
});
