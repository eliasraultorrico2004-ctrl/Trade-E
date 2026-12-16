-- Propósito: permitir el bloqueo FOR SHARE de tiendas durante la reserva.
-- PostgreSQL exige UPDATE sobre alguna columna incluso cuando no se escribe.
-- Se concede solo active; la fase 5 no expone ninguna ruta para modificar tiendas.
-- El bloqueo impide que una pausa concurrente cambie las condiciones a mitad de
-- la reserva. Se mantiene inmutable la migración 004 ya aplicada localmente.
GRANT UPDATE (active) ON trade_e.stores TO trade_e_app;
