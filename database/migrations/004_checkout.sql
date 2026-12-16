-- Propósito: habilitar reservas y compras de la fase 5 sobre las tablas históricas.
-- El rol de ejecución sirve a toda la API, nunca al navegador. Los permisos de
-- comprador/vendedor se verifican en cada ruta y consulta, sin acceso SQL público.
GRANT SELECT, INSERT ON trade_e.orders, trade_e.suborders, trade_e.order_items, trade_e.payments TO trade_e_app;
GRANT UPDATE (reserved) ON trade_e.products TO trade_e_app;
GRANT UPDATE (status, resolved_at) ON trade_e.payments TO trade_e_app;
GRANT UPDATE (status) ON trade_e.suborders TO trade_e_app;

-- La lista privada usa paginación por fecha e identificador, acotada a un comprador.
CREATE INDEX orders_buyer_created_idx ON trade_e.orders(buyer_id, created_at DESC, id DESC);
COMMENT ON COLUMN trade_e.orders.request_hash IS 'SHA-256 del cuerpo normalizado de confirmación, para rechazar una clave reutilizada con otra compra.';
COMMENT ON COLUMN trade_e.payments.resolved_at IS 'Resolución única del pago ficticio. No hay expiración automática de reservas en esta demostración.';
