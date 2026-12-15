-- Propósito: modelo inicial de la demostración con múltiples vendedores.
-- Responsabilidad: integridad de identidades, tiendas, catálogo, sesiones y compras.
-- Relación: scripts/database.mjs aplica esta migración en una transacción; la API
-- utiliza un rol distinto del propietario. No implementa aún los casos de compra.

CREATE SCHEMA trade_e;
REVOKE ALL ON SCHEMA public FROM PUBLIC;
REVOKE ALL ON SCHEMA trade_e FROM PUBLIC;

CREATE TYPE trade_e.user_role AS ENUM ('buyer', 'seller', 'admin');
CREATE TYPE trade_e.payment_status AS ENUM ('pending', 'approved', 'rejected', 'cancelled');
CREATE TYPE trade_e.delivery_method AS ENUM ('ship', 'pickup');
CREATE TYPE trade_e.fulfillment_status AS ENUM (
  'awaiting_payment', 'ready_to_prepare', 'preparing', 'shipped',
  'ready_for_pickup', 'delivered', 'picked_up', 'cancelled'
);

CREATE TABLE trade_e.users (
  id uuid PRIMARY KEY,
  email text NOT NULL UNIQUE CHECK (email = lower(email)),
  display_name text NOT NULL CHECK (length(trim(display_name)) BETWEEN 1 AND 100),
  password_hash text NOT NULL,
  role trade_e.user_role NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE trade_e.users IS 'Identidades del comprador, vendedor y administrador. No se elimina historial por cambios de perfil.';
COMMENT ON COLUMN trade_e.users.password_hash IS 'Derivación scrypt con sal individual; nunca contiene la contraseña en texto plano.';

CREATE TABLE trade_e.stores (
  id uuid PRIMARY KEY,
  seller_id uuid NOT NULL UNIQUE REFERENCES trade_e.users(id) ON DELETE RESTRICT,
  name text NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 100),
  city text NOT NULL,
  pickup_point text NOT NULL,
  active boolean NOT NULL DEFAULT true
);
COMMENT ON TABLE trade_e.stores IS 'Una tienda por vendedor en la demostración. Pausar impide nuevas compras y conserva pedidos anteriores.';
COMMENT ON COLUMN trade_e.stores.seller_id IS 'La API debe comprobar además que la identidad tenga perfil seller; una FK no valida el perfil.';

CREATE TABLE trade_e.categories (
  id text PRIMARY KEY,
  name text NOT NULL UNIQUE
);
COMMENT ON TABLE trade_e.categories IS 'Categorías compartidas entre tiendas, precargadas en la demostración.';

CREATE TABLE trade_e.products (
  id uuid PRIMARY KEY,
  store_id uuid NOT NULL REFERENCES trade_e.stores(id) ON DELETE RESTRICT,
  category_id text NOT NULL REFERENCES trade_e.categories(id) ON DELETE RESTRICT,
  name text NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 140),
  description text NOT NULL,
  image_path text NOT NULL,
  price_cents integer NOT NULL CHECK (price_cents > 0),
  stock integer NOT NULL CHECK (stock >= 0),
  reserved integer NOT NULL DEFAULT 0 CHECK (reserved >= 0 AND reserved <= stock),
  published boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE trade_e.products IS 'Publicaciones independientes por tienda; se retiran mediante published, sin borrar compras históricas.';
COMMENT ON COLUMN trade_e.products.price_cents IS 'Precio final de demostración en centavos BOB; evita operaciones monetarias con coma flotante.';
COMMENT ON COLUMN trade_e.products.reserved IS 'Unidades comprometidas por pedidos pendientes; stock menos reserved es la disponibilidad. Se modifica en transacciones de compra.';
-- Las claves de tienda y categoría soportan relaciones y los filtros previstos.
CREATE INDEX products_store_idx ON trade_e.products(store_id);
CREATE INDEX products_category_price_idx ON trade_e.products(category_id, price_cents);
CREATE INDEX products_public_price_idx ON trade_e.products(price_cents) WHERE published;

CREATE TABLE trade_e.sessions (
  token_hash text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES trade_e.users(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE trade_e.sessions IS 'Sesiones opacas revocables. Solo se persiste SHA-256 del token que viaja en cookie HttpOnly.';
CREATE INDEX sessions_user_idx ON trade_e.sessions(user_id);
CREATE INDEX sessions_expiry_idx ON trade_e.sessions(expires_at);

CREATE TABLE trade_e.orders (
  id uuid PRIMARY KEY,
  buyer_id uuid NOT NULL REFERENCES trade_e.users(id) ON DELETE RESTRICT,
  idempotency_key uuid NOT NULL,
  request_hash text NOT NULL,
  currency char(3) NOT NULL DEFAULT 'BOB' CHECK (currency = 'BOB'),
  total_cents integer NOT NULL CHECK (total_cents > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (buyer_id, idempotency_key),
  UNIQUE (id, total_cents)
);
COMMENT ON TABLE trade_e.orders IS 'Compra general de un comprador. El estado general se deriva del pago y de los subpedidos.';
COMMENT ON COLUMN trade_e.orders.idempotency_key IS 'La misma clave y cuerpo deben recuperar el mismo pedido; otra petición con la misma clave y distinto request_hash debe rechazarse.';
-- El índice compuesto de unicidad también sirve para consultar por comprador.

CREATE TABLE trade_e.suborders (
  id uuid PRIMARY KEY,
  order_id uuid NOT NULL REFERENCES trade_e.orders(id) ON DELETE RESTRICT,
  store_id uuid NOT NULL REFERENCES trade_e.stores(id) ON DELETE RESTRICT,
  store_name text NOT NULL,
  delivery trade_e.delivery_method NOT NULL,
  status trade_e.fulfillment_status NOT NULL DEFAULT 'awaiting_payment',
  contact_name text NOT NULL CHECK (length(trim(contact_name)) > 0),
  contact_phone text,
  city text,
  address text,
  pickup_point text,
  subtotal_cents integer NOT NULL CHECK (subtotal_cents > 0),
  delivery_fee_cents integer NOT NULL,
  total_cents integer GENERATED ALWAYS AS (subtotal_cents + delivery_fee_cents) STORED,
  UNIQUE(order_id, store_id),
  CHECK (
    (delivery = 'ship' AND delivery_fee_cents = 1500 AND length(trim(contact_phone)) > 0
      AND contact_phone IS NOT NULL AND address IS NOT NULL AND length(trim(address)) > 0
      AND city IN ('La Paz', 'Cochabamba', 'Santa Cruz de la Sierra') AND city IS NOT NULL)
    OR (delivery = 'pickup' AND delivery_fee_cents = 0 AND pickup_point IS NOT NULL AND length(trim(pickup_point)) > 0)
  ),
  CHECK (delivery <> 'ship' OR status NOT IN ('ready_for_pickup', 'picked_up')),
  CHECK (delivery <> 'pickup' OR status NOT IN ('shipped', 'delivered'))
);
COMMENT ON TABLE trade_e.suborders IS 'Parte de una compra atendida por una tienda. Conserva una copia del nombre y los datos de entrega.';
COMMENT ON COLUMN trade_e.suborders.delivery_fee_cents IS 'Tarifa ficticia por tienda: 1500 para envío, cero para retiro; no representa una tarifa logística real.';
CREATE INDEX suborders_store_status_idx ON trade_e.suborders(store_id, status);

CREATE TABLE trade_e.order_items (
  id uuid PRIMARY KEY,
  suborder_id uuid NOT NULL REFERENCES trade_e.suborders(id) ON DELETE RESTRICT,
  product_id uuid NOT NULL REFERENCES trade_e.products(id) ON DELETE RESTRICT,
  product_name text NOT NULL,
  unit_price_cents integer NOT NULL CHECK (unit_price_cents > 0),
  quantity integer NOT NULL CHECK (quantity > 0),
  total_cents integer GENERATED ALWAYS AS (unit_price_cents * quantity) STORED,
  UNIQUE(suborder_id, product_id)
);
COMMENT ON TABLE trade_e.order_items IS 'Detalle histórico con nombre y precio copiados. Las reservas se asocian a estas unidades durante el pago pendiente.';
-- La unicidad cubre suborder_id; el segundo índice cubre las referencias por producto.
CREATE INDEX order_items_product_idx ON trade_e.order_items(product_id);

CREATE TABLE trade_e.payments (
  order_id uuid PRIMARY KEY,
  amount_cents integer NOT NULL,
  status trade_e.payment_status NOT NULL DEFAULT 'pending',
  resolved_at timestamptz,
  FOREIGN KEY(order_id, amount_cents) REFERENCES trade_e.orders(id, total_cents) ON DELETE RESTRICT,
  CHECK ((status = 'pending' AND resolved_at IS NULL) OR (status <> 'pending' AND resolved_at IS NOT NULL))
);
COMMENT ON TABLE trade_e.payments IS 'Un único pago simulado por compra; la referencia compuesta exige que el importe coincida con el pedido general.';

-- El servidor de la fase 3 solo necesita lectura pública e identidades/sesiones.
-- Las escrituras de catálogo y compra se concederán al implementar sus casos de uso.
GRANT USAGE ON SCHEMA trade_e TO trade_e_app;
GRANT SELECT ON trade_e.users, trade_e.stores, trade_e.categories, trade_e.products TO trade_e_app;
GRANT SELECT, INSERT, DELETE ON trade_e.sessions TO trade_e_app;
