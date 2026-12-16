-- Propósito: habilitar el catálogo editable y sus imágenes de demostración.
-- La revisión evita sobrescrituras de ediciones antiguas; las migraciones previas se conservan inmutables.
ALTER TABLE trade_e.products ADD COLUMN version integer NOT NULL DEFAULT 1 CHECK (version > 0);
COMMENT ON COLUMN trade_e.products.version IS 'Revisión de la publicación; toda escritura comercial futura debe incrementarla para invalidar formularios antiguos.';

-- unaccent permite buscar nombres sin exigir tildes. Con dieciocho productos se
-- utiliza búsqueda literal; no se introduce un índice textual sin mediciones.
CREATE EXTENSION unaccent WITH SCHEMA trade_e;

CREATE TABLE trade_e.media_assets (
  id uuid PRIMARY KEY,
  store_id uuid NOT NULL REFERENCES trade_e.stores(id) ON DELETE RESTRICT,
  content_type text NOT NULL CHECK (content_type IN ('image/png','image/jpeg','image/webp')),
  digest text NOT NULL,
  bytes bytea NOT NULL CHECK (octet_length(bytes) BETWEEN 1 AND 2097152),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (store_id, digest)
);
COMMENT ON TABLE trade_e.media_assets IS 'Imagen principal raster de hasta 2 MiB en PostgreSQL para esta demostración. Sin URLs externas; la API limita acceso a borradores propios e imágenes públicas vinculadas.';
COMMENT ON COLUMN trade_e.media_assets.digest IS 'SHA-256 para reutilizar una imagen idéntica de la misma tienda sin duplicar bytes.';

-- Se conceden solo columnas de edición, nunca propiedad, reservas o versión elegida por el cliente.
GRANT INSERT (id, store_id, category_id, name, description, image_path, price_cents, stock, published)
  ON trade_e.products TO trade_e_app;
GRANT UPDATE (name, description, category_id, image_path, price_cents, stock, published, version)
  ON trade_e.products TO trade_e_app;
GRANT SELECT, INSERT ON trade_e.media_assets TO trade_e_app;
