/** Error de dominio HTTP con información deliberadamente pública; los detalles internos no deben viajar al navegador. */

/** Representa un rechazo esperado de validación, sesión o permisos de una operación. */
export class ApiFailure extends Error {
  /**
   * Construye un error seguro para exponer mediante el manejador central.
   * @param statusCode Estado HTTP correspondiente.
   * @param code Identificador estable para el consumidor.
   * @param message Explicación comprensible en español.
   */
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
  }
}
