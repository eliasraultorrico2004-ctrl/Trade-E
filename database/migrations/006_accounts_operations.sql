-- Propósito: registro público de compradores, moderación y revisión de tiendas.
-- El rol API solo puede insertar columnas de identidad sin elegir role; el
-- valor predeterminado buyer evita promover cuentas desde la ruta pública.
ALTER TABLE trade_e.users ALTER COLUMN role SET DEFAULT 'buyer';
GRANT INSERT (id,email,display_name,password_hash) ON trade_e.users TO trade_e_app;

-- La revisión de tienda permite detectar formularios administrativos antiguos.
ALTER TABLE trade_e.stores ADD COLUMN version integer NOT NULL DEFAULT 1 CHECK (version > 0);
GRANT UPDATE (version) ON trade_e.stores TO trade_e_app;
COMMENT ON COLUMN trade_e.stores.version IS 'Revisión de activación administrativa; toda pausa/reactivación efectiva la incrementa.';

-- published pertenece al vendedor; moderated es una retirada administrativa
-- independiente. Editar o republicar no puede anular una retirada administrativa.
ALTER TABLE trade_e.products ADD COLUMN moderated boolean NOT NULL DEFAULT false;
GRANT UPDATE (moderated) ON trade_e.products TO trade_e_app;
COMMENT ON COLUMN trade_e.products.moderated IS 'Retirada administrativa reversible. Visibilidad pública exige published, tienda activa y moderated=false; conserva reservas y pedidos aceptados.';

-- Las rutas operativas usan filtros por tienda y paginación estable. Los índices
-- existentes de suborders/store/status y claves foráneas cubren sus relaciones.
