# Instrucciones de desarrollo de Trade-E

Estas instrucciones se aplican a todo el repositorio.

Antes de generar, modificar o refactorizar código, lee y aplica las directrices completas de [docs/estandares-desarrollo.md](docs/estandares-desarrollo.md), proporcionadas por el usuario.

- Redacta en español todos los comentarios y explicaciones técnicas.
- Documenta el propósito, las responsabilidades, las relaciones y las consideraciones técnicas de los archivos relevantes, clases, componentes, servicios e interfaces.
- Usa JSDoc o TSDoc en TypeScript para las funciones públicas y la lógica relevante; documenta parámetros, resultados, excepciones y efectos secundarios cuando correspondan.
- Explica las reglas de negocio, validaciones y decisiones importantes sin repetir operaciones evidentes.
- Documenta el frontend, los contratos del backend y el modelo de datos a medida que se implementen.
- Mantén README.md y la documentación de docs/ sincronizados con el estado real del proyecto. No describas funcionalidades previstas como si ya existieran.
- Nunca incluyas credenciales reales en código, comentarios o documentación. Usa TODO, FIXME y NOTE con el significado indicado en las directrices completas.
- Si una tarea se limita a documentar código existente, conserva su lógica, contratos, nombres y estructura; comunica los errores y mejoras por separado.
- Respeta los formatos sin comentarios y los archivos generados automáticamente.
- Antes de cerrar una tarea, revisa la coherencia entre código y documentación, ejecuta las verificaciones disponibles que correspondan e informa cuáles se realizaron y cuáles no pudieron ejecutarse.

La documentación forma parte de los criterios de finalización de cada fase y de cada cambio.
