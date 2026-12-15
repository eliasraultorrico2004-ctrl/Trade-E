# Trade-E

Demostración de una plataforma de comercio electrónico con múltiples vendedores, orientada a Bolivia, con precios en bolivianos (BOB). La interfaz se desarrollará con Angular y se trabajará en Visual Studio Code.

## Estado del proyecto

Fases 1 y 2 definidas: alcance inicial, navegación y diseño de la demostración preparados para revisión. El repositorio contiene documentación y un prototipo visual independiente; todavía no contiene la aplicación Angular ni un backend. El siguiente paso es la arquitectura y preparación del entorno en la fase 3.

El alcance incluye accesorios tecnológicos y de escritorio, tres tiendas ficticias, dieciocho productos, carrito con varias tiendas, pago QR simulado y envío o retiro de demostración. Estas funciones están definidas, no implementadas. No se realizarán cobros ni entregas reales.

## Documentación

- [Alcance y requisitos de la fase 1](docs/fase-1-alcance.md): decisiones del usuario, decisiones de diseño, permisos, funcionalidades, reglas y exclusiones de la primera versión.
- [Diseño de la fase 2](docs/fase-2-diseno.md): pantallas, rutas previstas, recorridos, sistema visual, estados y accesibilidad.
- [Prototipo navegable](docs/diseno/prototipo.html): catálogo, compra y paneles con interacciones locales y datos ficticios.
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
    ├── fase-1-alcance.md
    ├── fase-2-diseno.md
    └── diseno/
        └── prototipo.html
```

## Instalación, configuración y ejecución

Para revisar el diseño, abrir docs/diseno/prototipo.html directamente en un navegador. No requiere paquetes, servidor ni variables de entorno. Los cambios se pierden al recargar. El selector de perfil pertenece al prototipo y no representa autenticación ni cambio de roles real.

Todavía no se han definido dependencias, variables de entorno ni comandos de instalación o ejecución de Angular o del backend. Estas instrucciones se incorporarán al preparar la aplicación en la fase 3.

## Flujo funcional definido

Consultar el catálogo y las tiendas → agregar productos al carrito → acceder como comprador → elegir envío o retiro por tienda → revisar el total → crear un pedido general con un subpedido por tienda → resolver el pago simulado → seguir la preparación y entrega de cada vendedor.

Los vendedores administrarán sus propias publicaciones, existencias y subpedidos. El administrador supervisará tiendas y pedidos. Los datos iniciales serán ficticios; las tarifas y la cobertura son reglas de la demostración, no condiciones de servicios reales.

## Verificación

Se verificaron los enlaces documentales y la sintaxis JavaScript del prototipo, y se comprobaron sus cálculos y transiciones locales en un entorno de memoria. Se revisó visualmente el catálogo en Edge de escritorio. El [documento de diseño](docs/fase-2-diseno.md) detalla los resultados y los límites de estas comprobaciones.

Las comprobaciones del prototipo no validan autenticación real, concurrencia ni persistencia. No existen todavía comandos de compilación, pruebas o análisis estático de la aplicación Angular.

## Convenciones de desarrollo

El código y la documentación deben seguir los [estándares de desarrollo](docs/estandares-desarrollo.md). Cada cambio debe mantener la documentación sincronizada y comunicar las verificaciones realizadas y las limitaciones encontradas.
