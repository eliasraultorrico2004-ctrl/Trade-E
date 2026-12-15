-- Propósito: exigir que cada artículo pertenezca a la tienda de su subpedido.
-- Responsabilidad: complementar los permisos de la API con integridad entre entidades.
-- Se añade una migración porque 001_initial.sql ya fue aplicada y su hash es inmutable.

ALTER TABLE trade_e.products ADD CONSTRAINT products_id_store_unique UNIQUE (id, store_id);
ALTER TABLE trade_e.suborders ADD CONSTRAINT suborders_id_store_unique UNIQUE (id, store_id);

ALTER TABLE trade_e.order_items ADD COLUMN store_id uuid;
-- Recupera la tienda de cualquier detalle existente sin cambiar la compra histórica.
UPDATE trade_e.order_items item
SET store_id = suborder.store_id
FROM trade_e.suborders suborder
WHERE suborder.id = item.suborder_id;
ALTER TABLE trade_e.order_items ALTER COLUMN store_id SET NOT NULL;

ALTER TABLE trade_e.order_items DROP CONSTRAINT order_items_suborder_id_fkey;
ALTER TABLE trade_e.order_items DROP CONSTRAINT order_items_product_id_fkey;
ALTER TABLE trade_e.order_items ADD CONSTRAINT order_items_suborder_store_fk
  FOREIGN KEY (suborder_id, store_id) REFERENCES trade_e.suborders(id, store_id) ON DELETE RESTRICT;
ALTER TABLE trade_e.order_items ADD CONSTRAINT order_items_product_store_fk
  FOREIGN KEY (product_id, store_id) REFERENCES trade_e.products(id, store_id) ON DELETE RESTRICT;

COMMENT ON COLUMN trade_e.order_items.store_id IS 'Tienda redundante controlada por dos claves compuestas: producto y subpedido deben pertenecer al mismo vendedor.';
