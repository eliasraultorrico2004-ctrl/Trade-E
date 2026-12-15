# Trade-E

Demostración de una plataforma de comercio electrónico con múltiples vendedores, orientada a Bolivia, con precios en bolivianos (BOB). La interfaz se desarrollará con Angular y se trabajará en Visual Studio Code.

## Estado del proyecto

Fase 1 completada: alcance inicial de la demostración definido. El siguiente paso es el diseño de la experiencia en la fase 2. El repositorio contiene documentación preparatoria; todavía no contiene una aplicación ejecutable.

El alcance incluye accesorios tecnológicos y de escritorio, tres tiendas ficticias, dieciocho productos, carrito con varias tiendas, pago QR simulado y envío o retiro de demostración. Estas funciones están definidas, no implementadas. No se realizarán cobros ni entregas reales.

## Documentación

- [Alcance y requisitos de la fase 1](docs/fase-1-alcance.md): decisiones del usuario, decisiones de diseño, permisos, funcionalidades, reglas y exclusiones de la primera versión.
- [Estándares de desarrollo](docs/estandares-desarrollo.md): directrices del usuario para documentación y calidad del código.
- [Instrucciones del repositorio](AGENTS.md): reglas aplicables al trabajo de desarrollo.

## Tecnologías y arquitectura

Angular es el framework definido para la interfaz. Visual Studio Code es el entorno de desarrollo solicitado. Las versiones, la arquitectura detallada, el backend, la base de datos y el alojamiento se seleccionarán en la fase 3, a partir de los requisitos acordados.

## Estructura actual

```text
Trade-E/
├── AGENTS.md
├── README.md
└── docs/
    ├── estandares-desarrollo.md
    └── fase-1-alcance.md
```

## Instalación, configuración y ejecución

Todavía no se han definido dependencias, variables de entorno ni comandos de instalación o ejecución. Estas instrucciones se incorporarán al preparar la aplicación en la fase 3.

## Flujo funcional definido

Consultar el catálogo y las tiendas → agregar productos al carrito → acceder como comprador → elegir envío o retiro por tienda → revisar el total → crear un pedido general con un subpedido por tienda → resolver el pago simulado → seguir la preparación y entrega de cada vendedor.

Los vendedores administrarán sus propias publicaciones, existencias y subpedidos. El administrador supervisará tiendas y pedidos. Los datos iniciales serán ficticios; las tarifas y la cobertura son reglas de la demostración, no condiciones de servicios reales.

## Verificación

En esta etapa se revisan la coherencia de los requisitos, el origen de las decisiones y los enlaces locales de la documentación. No existen todavía comandos de compilación, pruebas o análisis estático de una aplicación.

## Convenciones de desarrollo

El código y la documentación deben seguir los [estándares de desarrollo](docs/estandares-desarrollo.md). Cada cambio debe mantener la documentación sincronizada y comunicar las verificaciones realizadas y las limitaciones encontradas.
