# CineApp

Aplicación web progresiva (PWA) para un complejo de cine: cartelera, compra de entradas con mapa de butacas en vivo, candy bar, cupones, puntos, crédito por cancelación, reseñas, lista de espera para funciones agotadas, propuestas de películas, notificaciones en vivo, validación de entradas con QR para el personal y un panel de administración (incluida la cancelación de una función completa) con roles personalizados que dan acceso solo a algunas secciones.

Trabajo práctico final de **Programación IV** (UTN). Autora: **Yamila Dionicio**.

**Aplicación publicada:** https://cineapp-yd.netlify.app

---

## Índice

1. [Stack y por qué](#stack-y-por-qué)
2. [Sin backend propio](#sin-backend-propio)
3. [Arquitectura](#arquitectura)
4. [Estructura de carpetas](#estructura-de-carpetas)
5. [Modelo de datos usado por la aplicación](#modelo-de-datos-usado-por-la-aplicación)
6. [Roles y permisos](#roles-y-permisos)
7. [Decisiones de diseño](#decisiones-de-diseño)
8. [Cómo correrlo localmente](#cómo-correrlo-localmente)
9. [Cómo desplegarlo](#cómo-desplegarlo)
10. [Pruebas](#pruebas)
11. [Temas de la cursada aplicados](#temas-de-la-cursada-aplicados)
12. [Limitaciones conocidas y decisiones abiertas](#limitaciones-conocidas-y-decisiones-abiertas)

---

## Stack y por qué

| Pieza | Uso en CineApp | Por qué |
|---|---|---|
| **Angular 22** con componentes *standalone* | Toda la interfaz. | Sin NgModules: cada componente declara lo que importa y las rutas cargan los componentes de forma diferida (*lazy loading*). |
| **Signals** y detección de cambios **zoneless** | El estado de cada pantalla (`signal`, `computed`, `input`, `output`). La app no incluye `zone.js`. | La vista se actualiza solo donde cambió un signal, sin depender de que zone.js intercepte cada evento. El código queda más explícito y liviano. |
| **Supabase Auth** | Registro, inicio de sesión y sesión persistente. | El login sale resuelto y seguro sin escribir un servidor. El rol del usuario se guarda en la tabla `usuarios`. |
| **Supabase Postgres** | Datos y reglas de negocio (RLS, funciones PL/pgSQL y triggers). | Las reglas importantes (precio final, butacas libres, edad, cupones, puntos) se validan en la base, donde el navegador no las puede saltear. |
| **Supabase Realtime** | Mapa de butacas en vivo (cambios en `entradas`), campana de notificaciones y "Mis esperas" (cambios en `notificaciones` y `lista_espera` del usuario). | Dos personas comprando a la vez ven las butacas ocupadas al instante, y los avisos llegan sin recargar. |
| **Supabase Storage** | Pósters de las películas (bucket `posters`). | Las imágenes se suben desde el panel y se sirven por URL pública. |
| **PWA** (`@angular/service-worker`) | Instalación, caché de la app y de datos de lectura, aviso sin conexión. | Se puede instalar en el celular y consultar cartelera, horarios y reseñas guardados sin conexión. |
| pdfmake, qrcode, html5-qrcode, chart.js, xlsx | Entrada en PDF con QR, lectura del QR con la cámara, gráficos y exportación de reportes. | Librerías del navegador: no necesitan servidor. |

Los estilos son propios, en SCSS, con los tokens del sistema de diseño *Obsidian Cyan Cinema* ([src/styles/_tokens.scss](src/styles/_tokens.scss)). No se usa Tailwind ni librerías de componentes.

## Sin backend propio

La cátedra pide **solo frontend y base de datos**. El navegador habla directo con Supabase usando la **clave pública** (*publishable*). Esa clave no da permisos por sí sola: todo lo que puede hacer cada persona lo decide la base. Lo que haría un backend se reemplaza con tres mecanismos:

1. **GRANT**: qué tablas, vistas y funciones puede tocar cada rol de Postgres (`anon` para invitados y `authenticated` para usuarios con sesión).
2. **Row Level Security (RLS)**: políticas por fila. Por ejemplo, cada cliente lee solo sus propias compras y su propio perfil, y solo el administrador puede escribir en las tablas del catálogo (políticas con `public.es_admin()`).
3. **Funciones PL/pgSQL y triggers**: las operaciones que no pueden quedar en manos del navegador se hacen en una sola transacción dentro de la base:
   - `confirmar_compra`: revalida las butacas, calcula precios, recargo VIP, cupón, puntos y crédito, controla la edad y registra la compra con sus entradas y productos.
   - `cancelar_compra`: devuelve el total como crédito (`cancelada_por = 'cliente'`).
   - `cancelar_funcion`: el cine cancela una función completa; acredita, revierte puntos y notifica a todos en una transacción.
   - Lista de espera (`unirse_lista_espera`, `procesar_lista_espera`, etc.) y una tarea de la base que vence las ofertas cada minuto.
   - `validar_qr`: aplica la ventana horaria y el uso único del QR.
   - `programar_funciones` y `editar_funcion`: programan y reprograman funciones para el panel.
   - Triggers como `funciones_sala_activa` (no se programan funciones en una sala desactivada) y el que impide comprar en una función cancelada.

   `confirmar_compra`, `cancelar_funcion` y `procesar_lista_espera` toman el mismo **candado por función**: un bloqueo transaccional (`pg_advisory_xact_lock` sobre el id de la función). Así, dos compras o una cancelación sobre la misma función nunca se pisan: la segunda espera y ve el resultado de la primera.

El front muestra precios y totales **informativos** ([src/app/core/utils/precios.ts](src/app/core/utils/precios.ts)), pero el total que se cobra lo calcula `confirmar_compra`. Si la base rechaza algo, el front traduce el error a un mensaje claro ([src/app/core/utils/mensaje-error.ts](src/app/core/utils/mensaje-error.ts)).

## Arquitectura

```mermaid
flowchart LR
  subgraph Navegador["Navegador (PWA)"]
    UI["Componentes standalone<br/>(features/*)"]
    SRV["Servicios core/services<br/>(signals)"]
    GU["Guards de rutas"]
    SW["Service worker (ngsw)<br/>caché de app y datos de lectura"]
    UI --> SRV
    GU --> SRV
  end

  subgraph Supabase
    AUTH["Auth"]
    REST["PostgREST<br/>(tablas y vistas)"]
    RPC["Funciones PL/pgSQL<br/>(rpc)"]
    RT["Realtime<br/>(entradas, notificaciones,<br/>lista_espera)"]
    ST["Storage<br/>(bucket posters)"]
    DB[("Postgres<br/>GRANT + RLS + triggers")]
    REST --> DB
    RPC --> DB
    RT --> DB
  end

  SRV -- "login / sesión" --> AUTH
  SRV -- "select / insert / update" --> SW
  SW -- "red (o caché sin conexión)" --> REST
  SRV -- "confirmar_compra, validar_qr, ..." --> RPC
  SRV -- "suscripción" --> RT
  SRV -- "subir / leer pósters" --> ST
  HOST["Netlify<br/>(archivos estáticos)"] -- "index.html, JS, CSS,<br/>ngsw-worker.js" --> Navegador
```

No hay servidor de aplicación: Netlify solo entrega archivos estáticos, y toda la lógica de negocio que no puede quedar en el navegador vive en Postgres.

## Estructura de carpetas

```text
src/
├── app/
│   ├── app.ts / app.html / app.routes.ts / app.config.ts   # shell: navbar, avisos PWA, rutas raíz
│   ├── core/                          # lo compartido por toda la app
│   │   ├── componentes/               # diálogo de confirmación, estado "Sin conexión", campana de notificaciones,
│   │   │                              #   "Función cancelada"
│   │   ├── directives/                # alternar-password, img-fallback, solo-rol
│   │   ├── guards/                    # auth, staff, solo-invitados, panel y sección (permisos) y desvío a /sin-conexion
│   │   ├── models/                    # interfaces de datos (película, función, butaca, ...)
│   │   ├── pipes/                     # precio-ars, fecha-local, duracion, fuerza-password
│   │   ├── services/                  # acceso a Supabase y estado de la compra (uno por dominio)
│   │   └── utils/                     # funciones puras (con pruebas): comprobante, precios, validadores, red,
│   │                                  #   errores, notificaciones, propuestas, cancelacion, lista-espera, permisos
│   └── features/                      # una carpeta por área, con carga diferida
│       ├── movies/                    # cartelera, detalle, búsqueda, reseñas
│       ├── compra/                    # selección de función, mapa de butacas, checkout, confirmación
│       ├── auth/                      # login, registro y perfil (mis entradas, mis películas, mis esperas,
│       │                              #   mis propuestas, puntos y crédito)
│       ├── empleado/                  # validación de QR (ingreso y candy)
│       ├── admin/                     # panel: películas, géneros, salas, funciones, candy, cupones,
│       │                              #   recompensas, propuestas, usuarios, roles, reportes, log
│       ├── sin-conexion/              # ruta protegida abierta sin red (la sesión sigue abierta)
│       └── no-encontrada/             # página 404
├── environments/                      # URL de Supabase y clave pública
├── styles/                            # tokens y estilos base (Obsidian Cyan)
└── index.html
public/                                # manifest, íconos, robots.txt
docs/                                  # guion de la demo, guía de la defensa y pruebas de punta a punta
ngsw-config.json                       # qué cachea el service worker
netlify.toml                           # build, carpeta publicada, redirección SPA y encabezados
design_ref/, auth_design_ref/          # referencias visuales y DESIGN.md del sistema de diseño
```

## Modelo de datos usado por la aplicación

Esta lista se armó leyendo el código: qué `.from()`, `.rpc()`, canales de Realtime y buckets de Storage llama cada servicio. El esquema completo (columnas, políticas y cuerpos de las funciones) vive en el proyecto de Supabase.

### Tablas

| Tabla | Para qué | Servicios que la usan |
|---|---|---|
| `usuarios` | Perfil (nombre, fecha de nacimiento, rol, puntos, crédito). | `auth.service`, `admin.service` |
| `peliculas`, `generos`, `pelicula_generos` | Catálogo. | `movies.service`, `cartelera.service`, `admin.service` |
| `salas`, `butacas` | Salas (con `activa`) y su distribución de butacas. | `butacas.service`, `admin.service` |
| `funciones` | Película + sala + fecha y hora + precios (base y preventa). `cancelada`, `motivo_cancelacion` y `cancelada_en` cuando el cine la cancela: las consultas públicas filtran `cancelada = false`. | `funciones.service`, `cartelera.service`, `admin.service` |
| `compras`, `entradas` | Compra (total, cupón, crédito, puntos, QR) y una entrada por butaca. Si se cancela: `estado = 'cancelada'`, `cancelada_por` (`'cliente'` o `'cine'`) y `motivo_cancelacion`. Un trigger impide comprar en una función cancelada. | `compra.service`, `cupones.service`, `empleado.service`, `admin.service` |
| `productos`, `categorias_producto`, `combos`, `combo_productos` | Candy bar: productos por categoría (con `orden`) y combos con su contenido. | `candy.service`, `admin.service` |
| `cupones` | Cupones generales y descuentos automáticos (primera compra, mayores de 50). | `cupones.service`, `admin.service` |
| `recompensas`, `movimientos_puntos` | Canje de puntos e historial de puntos. | `recompensas.service` |
| `resenas` | Reseñas (una por usuario y película). | `reviews.service` |
| `alertas_estreno` | "Avisarme del estreno" de películas en preventa futura. | `alertas-estreno.service`, `cartelera.service` |
| `configuracion` | Parámetros: `recargo_vip_pct` y `espera_minutos` (minutos para comprar una oferta de la lista de espera, 15 por defecto), editables en Cupones y Config. | `compra.service`, `admin.service` |
| `log_actividad` | Registro de actividad (acción, entidad, usuario y fecha) que el panel muestra con filtros. | `admin.service` |
| `notificaciones` | Avisos para cada usuario (tipo, título, mensaje, url, leída). Las filas las crea solo la base; el usuario lee las suyas y solo puede cambiar `leida`. | `notificaciones.service` |
| `propuestas_peliculas` | Películas que proponen los clientes (título, descripción, motivo; estado pendiente, aceptada o rechazada). Un índice único permite una sola pendiente por usuario. El cliente lee las suyas e inserta solo título, descripción y motivo; el administrador lee todas. | `propuestas.service` |
| `lista_espera` | Lista de espera de funciones agotadas: usuario, función, cantidad (1 a 6), estado (`esperando`, `notificada`, `comprada`, `vencida`, `cancelada`), `vence_en` y butacas reservadas. Una sola entrada activa por usuario y función. El usuario lee las suyas y el administrador todas; está en Realtime. | `lista-espera.service` |
| `roles_personalizados`, `roles_permisos`, `usuario_rol_personalizado` | Roles personalizados: nombre y descripción, los permisos por sección de cada rol y qué usuario tiene cuál (uno por usuario). El administrador las lee; cada usuario lee su propia asignación. Nadie escribe directo: solo por RPC. | `roles.service` |

### Vistas

| Vista | Para qué | Servicio |
|---|---|---|
| `resenas_publicas` | Reseñas con el autor abreviado ("María E."), legibles con y sin sesión. | `reviews.service` |
| `peliculas_puntuacion`, `peliculas_mas_vendidas` | Promedio de estrellas y ranking para la cartelera. | `cartelera.service` |
| `reporte_facturacion_diaria`, `reporte_peliculas_vistas`, `reporte_candy_vendido` | Reportes del panel: facturación por día, películas más vistas por semana y mes (dashboard y reportes), y productos y combos más vendidos del candy (solo reportes). | `admin.service` |

### Funciones (RPC)

| Función | Qué hace | Servicio |
|---|---|---|
| `confirmar_compra` | Compra completa en una transacción (ver [Decisiones de diseño](#decisiones-de-diseño)). | `compra.service` |
| `cancelar_compra` | Cancela hasta 2 h antes y acredita el total (`cancelada_por = 'cliente'`). | `compra.service` |
| `cancelar_funcion` | `(p_funcion_id, p_motivo)` → `{compras_canceladas, credito_total, usuarios_notificados, invitados: [{compra_id, codigo_manual, total}]}`. Solo el administrador, solo funciones futuras no canceladas, motivo de 5 a 500. En una transacción (con el mismo candado que `confirmar_compra`): cancela cada compra confirmada (`cancelada_por = 'cine'`), le devuelve `total + credito_usado`, revierte los puntos acumulados y devuelve los canjeados; a los compradores con cuenta les acredita el crédito y les envía una notificación `funcion_cancelada`; libera las butacas y registra `cancelar_funcion` en el log. `credito_total` incluye lo de los invitados, que vuelven en `invitados` para reintegrarse en boletería. | `admin.service` |
| `obtener_comprobante_invitado` | Comprobante de una compra hecha sin sesión (solo si la compra no tiene usuario). Es la única forma en que un invitado lee su compra: no tiene acceso a `compras`. | `compra.service` |
| `butacas_ocupadas` | Butacas vendidas de una función, sin exponer datos de otras compras. | `butacas.service` |
| `validar_qr` | Validación de ingreso o candy, con ventana horaria y uso único. | `empleado.service` |
| `hora_servidor` | Hora de la base, para no depender del reloj del dispositivo. | `compra.service`, `admin.service` |
| `programar_funciones`, `editar_funcion` | Programación y reprogramación de funciones. | `admin.service` |
| `asignar_rol` | Cambio de rol de un usuario. | `admin.service` |
| `resolver_propuesta` | El administrador acepta o rechaza una propuesta (con motivo opcional); la base genera la notificación para el cliente. | `propuestas.service` |
| `vincular_propuesta_pelicula` | Asocia una propuesta aceptada con la película creada a partir de ella. | `propuestas.service` |
| `cupo_funciones` | Butacas libres (sin vender ni reservar) de varias funciones; sin sesión. Con 0 la función se muestra "Agotada". | `lista-espera.service` |
| `unirse_lista_espera`, `salir_lista_espera` | Anotarse (solo si no quedan butacas, 1 a 6) y salir o rechazar una oferta. | `lista-espera.service` |
| `mis_listas_espera` | Listas propias (activas y de los últimos 7 días) con posición, oferta y `vence_en`; procesa los vencimientos propios al llamarla. | `lista-espera.service` |
| `procesar_lista_espera` | Reparte butacas liberadas y vence ofertas de una función (respaldo de la tarea periódica; el mapa la llama al abrirse). | `lista-espera.service` |
| `mis_permisos` | Permisos del panel del usuario con sesión: todos para el administrador (incluido `usuarios`), los de su rol personalizado para el resto, o ninguno. | `permisos.service` |
| `guardar_rol_personalizado`, `eliminar_rol_personalizado` | Crear o editar un rol (nombre 2 a 50 y único, al menos un permiso) y eliminarlo (devuelve cuántos usuarios lo perdieron). Solo el administrador. | `roles.service` |
| `asignar_rol_personalizado` | Asignar o quitar (`null`) el rol personalizado de un usuario; le envía una notificación `rol_asignado`. Solo el administrador. | `roles.service` |

### Realtime y Storage

- **Realtime:**
  - Canal sobre `entradas` (INSERT, UPDATE y DELETE) en `butacas.service`. Cada evento vuelve a pedir `butacas_ocupadas` (con un *debounce* de 300 ms), y hay un refresco de respaldo cada 30 s y al volver a la pestaña.
  - Canal sobre `notificaciones` (INSERT filtrado por `usuario_id` del usuario con sesión) en `notificaciones.service`: la campana se actualiza en vivo. Se cierra al cerrar sesión.
  - Canal sobre `lista_espera` (cambios filtrados por `usuario_id`) en "Mis esperas": la posición, la oferta y su vencimiento se actualizan en vivo.
- **Storage:** bucket `posters` en `admin.service` (subida desde el panel y URL pública).

## Roles y permisos

El front oculta lo que no corresponde (guards y la directiva `*appSoloRol`), pero **quien decide es la base** (GRANT, RLS y validaciones en las funciones). Saltear el front no da más permisos.

| Acción | Invitado | Cliente | Empleado | Administrador |
|---|:-:|:-:|:-:|:-:|
| Ver cartelera, detalle, horarios y reseñas | ✅ | ✅ | ✅ | ✅ |
| Comprar entradas de películas ATP (compra anónima) | ✅ | ✅ | ✅ | ✅ |
| Comprar películas +13 / +18 | ❌ (inicia sesión) | ✅ según su edad | ✅ según su edad | ✅ según su edad |
| Cupones, canje de puntos y crédito de la cuenta | ❌ | ✅ | ✅ | ✅ |
| Mis entradas (QR y PDF) y cancelar con crédito | Solo su comprobante | ✅ | ✅ | ✅ |
| Reseñar una película | ❌ | ✅ si ya la vio | ✅ si ya la vio | ✅ si ya la vio |
| Alertas de estreno | ❌ | ✅ | ✅ | ✅ |
| Notificaciones (campana) y avisos del navegador | ❌ | ✅ | ✅ | ✅ |
| Lista de espera de funciones agotadas (Mis esperas) | Ve "Iniciá sesión para anotarte" | ✅ | ✅ | ✅ |
| Proponer películas (una pendiente a la vez) en Mis propuestas | ❌ | ✅ | ✅ | ✅ |
| Validar QR (ingreso y candy) en `/empleado` | ❌ | ❌ | ✅ | ✅ |
| Panel `/admin`: catálogo, salas, funciones (incluida cancelar una función completa), candy, cupones, recompensas, propuestas, reportes, log | ❌ | Solo las secciones de su rol personalizado | Solo las secciones de su rol personalizado | ✅ todas |
| Usuarios y Roles del panel (asignar roles y roles personalizados) | ❌ | ❌ | ❌ | ✅ |
| Reubicarse con el crédito si el cine cancela la función | Reintegro en boletería | ✅ | ✅ | ✅ |

**Roles personalizados.** Los tres roles (cliente, empleado, administrador) no cambian. Un rol personalizado es un conjunto de permisos por sección del panel que se asigna aparte a un usuario: `reportes` (Dashboard y Reportes), `peliculas` (Películas y Géneros), `salas`, `funciones`, `candy`, `cupones` (Cupones y Config), `recompensas`, `log` y `propuestas`. El administrador siempre puede todo.

Guards: `authGuard` (perfil), `staffGuard` (empleado o administrador), `panelGuard` (administrador o alguien con al menos un permiso), `seccionGuard` (el permiso de cada sección; si no lo tiene, lo lleva a su primera sección) y `soloInvitadosGuard` (login y registro solo sin sesión). Esperan a que cargue el perfil antes de decidir, para no expulsar a alguien que ya tenía sesión.

## Decisiones de diseño

- **Las butacas se bloquean al confirmar la compra, no al elegirlas.** Elegir butacas no reserva nada: otra persona puede comprarlas mientras tanto. El mapa lo muestra en vivo, quita de la selección la butaca que se vendió y avisa. `confirmar_compra` revalida todo en una transacción. Así no quedan butacas "trabadas" por carritos abandonados.
- **Cancelación con crédito.** Una compra se puede cancelar hasta 2 horas antes de la función. El total vuelve como **crédito en la cuenta**, no como dinero, y se puede usar en otra compra. Al cancelar, las butacas se liberan en el mapa de todos al instante (Realtime).
- **Ventana de validación del QR:** desde **2 horas antes** del inicio hasta el **fin** de la función. Fuera de esa ventana, `validar_qr` responde "fuera de horario". El mismo QR sirve una vez para el ingreso y una vez para el candy. Un segundo escaneo responde "ya usado".
- **Los combos no incluyen entrada.** Un combo agrupa productos del candy a un precio fijo. Su contenido (tabla `combo_productos`) se muestra en el checkout, la confirmación, el PDF y la pantalla del empleado.
- **Puntos con una tasa fija:** 1 punto por cada $1 pagado. Los puntos se canjean por recompensas (una entrada o un producto).
- **Compra anónima solo para películas sin restricción de edad.** Para +13 y +18 hay que iniciar sesión, porque la edad se controla con la fecha de nacimiento del perfil, y la base también lo valida.
- **Recargo VIP configurable** (`configuracion.recargo_vip_pct`, 40 % por defecto) y **precio de preventa** mientras no venció `fin_preventa`.
- **Horas en Buenos Aires.** Las fechas se muestran y agrupan en `America/Argentina/Buenos_Aires`, aunque la base las guarde en UTC.
- **Sin `alert`, `confirm` ni `prompt`.** Se usan un diálogo propio accesible y avisos (*toasts*).
- **Notificaciones dentro de la app y del navegador, sin push real.** La base crea las filas de `notificaciones` (por ejemplo, al resolver una propuesta) y la app las recibe en vivo por Realtime: campana con contador y panel. Si el usuario activa los avisos del navegador (solo con el botón del panel, nunca al cargar la página), las que llegan en vivo se muestran también como notificación del sistema con `registration.showNotification()` del service worker (`new Notification()` falla en Chrome para Android); sin permiso o sin service worker, el aviso es dentro de la app. **No hay push con la app cerrada:** requiere código del lado del servidor que firme y envíe el push (claves VAPID y, por ejemplo, una Edge Function), y eso sería un backend propio, que la cátedra no permite. Lo que no se vio en vivo se lee al abrir la app.
- **Cancelación de una función por el cine (atómica).** `cancelar_funcion` corre en una sola transacción: o se cancelan todas las compras y se acredita a todos, o no cambia nada. Para no tocar las listas, los reportes ni la validación del QR que ya entienden `'cancelada'`, se **reutiliza el mismo estado** y se distingue con `cancelada_por = 'cine'` (y el motivo). La función deja de aparecer en la cartelera y en la selección de funciones; si alguien entra por enlace directo al mapa o al checkout ve "Función cancelada" con un enlace a las demás funciones. El comprador con cuenta ve "Cancelada por el cine" en Mis entradas, el crédito acreditado (`total + credito_usado`) y un botón **Reubicarme**. Se acredita aunque alguna entrada ya se haya validado, porque la función todavía no empezó. Probado de punta a punta: [docs/PRUEBA_CANCELACION.md](docs/PRUEBA_CANCELACION.md).
- **Invitados: reintegro manual en boletería.** Una compra anónima no tiene cuenta donde acreditar ni forma de contacto (el checkout no pide email). Por eso la cancelación devuelve la lista de esas compras y el panel muestra una tabla con el código del comprobante y el total; el invitado que abre su comprobante ve "Función cancelada por el cine: presentá este código en boletería para el reintegro", sin QR.
- **`credito_total` de `cancelar_funcion` incluye a los invitados.** Es el total devuelto (crédito a cuentas + reintegros en boletería). El panel lo separa: "Crédito acreditado a cuentas" (`credito_total` menos lo de `invitados`) y "Total devuelto".
- **Lista de espera con reserva de las butacas liberadas.** Solo se puede anotar quien tiene cuenta y solo si la función está agotada; cada persona pide de 1 a 6 butacas. Cuando se libera una butaca (una cancelación, un rechazo o una oferta vencida), la base la **reserva** para la primera persona de la lista (hasta la cantidad que pidió; lo que sobra pasa a la siguiente) por `espera_minutos` minutos y le crea una notificación. Mientras dura la reserva, las butacas se ven ocupadas para los demás y libres y preseleccionadas para su dueño, que puede comprarlas con el checkout de siempre. Reservar en lugar de solo avisar evita que otra persona se las lleve mientras el avisado llega a comprar. El **vencimiento** lo hace una tarea de la base cada minuto (y además `mis_listas_espera` y el mapa lo procesan al abrirse); no depende de que el usuario tenga la app abierta. Los avisos son dentro de la app (campana y "Mis esperas" en vivo) y del navegador con la app abierta o instalada: no hay push con la app cerrada por la restricción de no tener backend propio. Si el cine cancela la función, la lista se cierra y cada persona recibe un aviso. Probado de punta a punta: [docs/PRUEBA_LISTA_ESPERA.md](docs/PRUEBA_LISTA_ESPERA.md).
- **La lista de espera es un historial.** Si alguien compró con su oferta, su entrada de la lista queda `comprada` aunque después se cancele esa compra (por el cliente o porque el cine cancela la función): la cancelación se ve en la compra (Mis entradas), no en la lista. Es el comportamiento esperado.
- **Roles personalizados por sección.** Un permiso por sección, sin separar "ver" de "gestionar": quien tiene `funciones` puede ver y operar esa sección (más simple de entender y de asignar). La asignación vive en una **tabla aparte** (`usuario_rol_personalizado`) y no en `usuarios.rol`: así un usuario no puede darse permisos editando su perfil, y solo el administrador la escribe por RPC (evita la escalada de privilegios). Las políticas RLS nuevas son **adicionales**: suman acceso a quien tiene el permiso y no reemplazan las del administrador. El front esconde el menú y protege las rutas, pero quien decide es la base (un 42501 se muestra como "tu usuario no tiene permiso"). Si `mis_permisos` fallara, el administrador conserva el panel completo. Probado de punta a punta: [docs/PRUEBA_ROLES.md](docs/PRUEBA_ROLES.md).
- **Propuestas de películas.** Al aceptar, el administrador va a Crear película con nombre y sinopsis precargados (por el *state* de la navegación); al guardar, la película se vincula con la propuesta. Si cierra sin guardar, la propuesta queda aceptada sin película y se retoma con "Crear película" desde Propuestas.

## Cómo correrlo localmente

**Requisitos:** Node.js 20.19+ o 22.12+ (lo que pide Angular 22) y npm.

```bash
git clone <url-del-repositorio>
cd cine-app
npm ci
npm start            # ng serve → http://localhost:4200
```

Todos los paquetes `@angular/*` están fijados en la **misma versión exacta**, porque tienen dependencias *peer* exactas entre sí. Para actualizar Angular, subilos todos juntos (`ng update`). Si tu npm tiene `legacy-peer-deps=true` en `~/.npmrc`, verificá la instalación con `npm ci --legacy-peer-deps=false`: así instala Netlify, y con esa opción activada no aparecen los conflictos.

**Configuración de Supabase.** La app lee la URL del proyecto y la **clave pública** (*publishable*) desde `src/environments/environment.ts` y `src/environments/environment.development.ts`:

```ts
export const environment = {
  production: false,
  supabaseUrl: 'https://<proyecto>.supabase.co',
  supabaseAnonKey: 'sb_publishable_…',
};
```

Esa clave está pensada para viajar en el navegador: no da permisos por sí sola (los decide RLS). **Nunca** pongas en el front la clave `service_role` ni una `sb_secret_…`. Para usar otro proyecto de Supabase, cambiá esos dos valores.

**Otros comandos:**

| Comando | Qué hace |
|---|---|
| `npm run build` | Build de producción en `dist/cine-app/browser` (con service worker). |
| `npm test -- --watch=false` | Pruebas unitarias una sola vez (ver [Pruebas](#pruebas)). |
| `npm run watch` | Build de desarrollo que se regenera al guardar. |

El service worker **solo se activa en el build de producción**. Para probar la PWA (instalación, modo sin conexión), serví `dist/cine-app/browser` con cualquier servidor estático que devuelva `index.html` en las rutas que no existen, igual que hace Netlify.

## Cómo desplegarlo

El repositorio incluye [netlify.toml](netlify.toml):

- Build: `npm run build` con Node 22.
- Carpeta publicada: `dist/cine-app/browser`.
- Redirección SPA: `/*` → `/index.html` con estado 200, para que funcionen los enlaces directos como `/peliculas/:id`.
- Sin caché para `ngsw-worker.js`, `ngsw.json`, `index.html` y el manifest, así los usuarios reciben la versión nueva. Caché larga para JS y CSS con hash.

Pasos:

1. En Netlify, *Add new site → Import an existing project* y elegir el repositorio. La configuración se toma del `netlify.toml`.
2. En Supabase, en *Authentication → URL Configuration*, agregar la URL de Netlify como *Site URL* y en *Redirect URLs*.
3. Cada push a `main` vuelve a publicar el sitio. La versión actual está en https://cineapp-yd.netlify.app.

Al final de `netlify.toml` hay notas equivalentes para Vercel y Firebase Hosting.

## Pruebas

### Unitarias

```bash
npm test -- --watch=false
```

Corren con el *builder* de pruebas de Angular (Vitest + jsdom). Son **128 pruebas en 15 archivos**, todas sobre lógica pura. **No consultan la base.**

| Archivo | Qué prueba |
|---|---|
| [core/pipes/pipes.spec.ts](src/app/core/pipes/pipes.spec.ts) | `precioArs` (miles, decimales, null), `fechaLocal` (hora de Buenos Aires, fecha sola sin correrse de día), `duracion` y `fuerzaPassword`. |
| [core/utils/validadores.spec.ts](src/app/core/utils/validadores.spec.ts) | Fecha DD/MM/AAAA (formato, fechas inexistentes, bisiestos, futuras, año < 1900, menores permitidos), política de contraseña y confirmación. |
| [core/utils/precios.spec.ts](src/app/core/utils/precios.spec.ts) | Recargo VIP, precio de preventa, totales del checkout (orden recompensa → cupón → crédito, redondeos, sin negativos). |
| [core/utils/comprobante.spec.ts](src/app/core/utils/comprobante.spec.ts) | Armado del comprobante desde la compra, nombres de butacas y contenido de los combos. |
| [core/utils/red.spec.ts](src/app/core/utils/red.spec.ts) | "Sin conexión" frente a errores de la base, días y fecha-hora en hora de Buenos Aires, mensajes de error del panel y partes puras de la validación del QR. |
| [core/utils/notificaciones.spec.ts](src/app/core/utils/notificaciones.spec.ts) | Contador de no leídas, alta en vivo sin duplicados y recortada a 50, hora relativa, URLs internas y destino del aviso de función cancelada (va a la reubicación). |
| [core/utils/permisos.spec.ts](src/app/core/utils/permisos.spec.ts) | Mapa sección → permiso, secciones permitidas en el orden del menú, primera sección, validación del formulario de roles e ícono de `rol_asignado`. |
| [core/utils/cancelacion.spec.ts](src/app/core/utils/cancelacion.spec.ts) | Motivo de la cancelación (5 a 500), resultado de `cancelar_funcion`, filas de invitados a reintegrar, resumen previo (crédito y reintegro) e insignia según estado y `cancelada_por`. |
| [core/utils/cupones.spec.ts](src/app/core/utils/cupones.spec.ts) | Cupón para mayores de 50 (RF-30): edad por calendario en hora de Buenos Aires (cumple hoy, cumple mañana, 29 de febrero, fechas inválidas). |
| [core/utils/alertas.spec.ts](src/app/core/utils/alertas.spec.ts) | Mensajes de la alerta de estreno (RF-07) cuando la base la rechaza (RLS), si ya existía o por un error genérico. |
| [core/utils/reubicacion.spec.ts](src/app/core/utils/reubicacion.spec.ts) | Reubicación tras una función cancelada: solo funciones futuras, no canceladas y con butacas libres para la misma cantidad, ordenadas por cercanía a la cancelada. |
| [core/utils/candy.spec.ts](src/app/core/utils/candy.spec.ts) | Formulario de productos del candy: categoría obligatoria (la base no acepta null), categoría borrada al editar, aviso sin categorías, nombre, precio e imagen. |
| [core/utils/peliculas.spec.ts](src/app/core/utils/peliculas.spec.ts) | Preventa de películas: `dias_preventa` nunca va null y la preventa se define por el precio. |
| [core/utils/lista-espera.spec.ts](src/app/core/utils/lista-espera.spec.ts) | Cantidad de la lista de espera (1 a 6), insignias por estado, cuenta regresiva, aviso de la oferta en el checkout (con tiempo o vencida), hora en Buenos Aires, mensajes y reserva vencida y el aviso "¡Quedan N butacas!" (1 a 5 libres). |
| [core/utils/propuestas.spec.ts](src/app/core/utils/propuestas.spec.ts) | Límites del formulario (2–150 y 10–1000 sin contar espacios de los extremos), mensajes de error, traducción del índice único y orden (pendientes primero). |

### Probado a mano en el navegador

Con el build de producción, en 375, 768 y 1280 px:

- Compra completa: mapa en vivo con dos navegadores, cupón, puntos y crédito, confirmación con QR y PDF.
- Control de edad, límite de 10 butacas, recargo VIP y revalidación cuando otra persona compra la misma butaca.
- Cancelación con crédito y liberación de las butacas en el otro navegador.
- Validación del empleado: válido, "ya usado", fuera de horario, código inexistente, y candy con el contenido de los combos.
- Reseñas solo después de ver la película.
- Panel: catálogo, salas, funciones (programar, mover, paginación), candy, cupones con confirmación, reportes y log.
- PWA: manifest e íconos, instalación, y modo sin conexión con la red cortada en la página y en el service worker. Se ven la cartelera, los horarios y las reseñas guardados con aviso de "pueden estar desactualizados", un estado "Sin conexión" con Reintentar y la compra deshabilitada.
- Lighthouse (móvil): Accesibilidad 100 y SEO 100 en cartelera, detalle, horarios y login.
- Propuestas y notificaciones: enviar, una segunda rechazada por el índice único con mensaje amable, aceptar (Crear película precargada) y rechazar con motivo; la notificación llega en vivo a la campana (unos 2 s) y, con permiso, como aviso del sistema por el service worker.
- Cancelación de una función por el cine, con la RPC real: 3 compras (con cuenta, con crédito usado y de invitado), crédito y puntos exactos, aviso en vivo, reubicación con el crédito, comprobante del invitado y sala liberada ([docs/PRUEBA_CANCELACION.md](docs/PRUEBA_CANCELACION.md)).
- Reubicación tras la cancelación, con la base real: desde el aviso de la campana, la oferta lista otras funciones de la misma película con lugar para la misma cantidad de butacas (la más cercana primero); el mapa y el checkout muestran "Reubicación: usá tu crédito", el crédito se aplica solo y la diferencia se paga normal ([docs/PRUEBA_REUBICACION.md](docs/PRUEBA_REUBICACION.md)).
- Demo de la lista de espera con `espera_minutos` = 1 desde el panel: "¡Quedan 3 butacas!", "¡Queda 1 butaca!", agotada con "Anotarme en la lista de espera" en la selección y en el mapa, oferta en vivo y vencimiento real a los 66 s; la configuración volvió a 15 ([docs/DEMO_LISTA_ESPERA.md](docs/DEMO_LISTA_ESPERA.md)).
- Mapa para la defensa oral, con archivo, línea y pantalla de cada tema ([docs/MAPA_DEFENSA.md](docs/MAPA_DEFENSA.md)).
- Alerta de estreno (RF-07), con las políticas nuevas de `alertas_estreno`: activarla, verla en el detalle y en Próximamente, y quitarla.
- Lista de espera en una sala de 3 butacas: Agotada, posiciones, oferta en vivo al cancelar (unos 2,5 s), butacas reservadas para el resto, compra con la oferta, vencimiento, rechazo y cierre al cancelar la función ([docs/PRUEBA_LISTA_ESPERA.md](docs/PRUEBA_LISTA_ESPERA.md)).
- Roles personalizados con la base real: "Solo reportes" asignado a un cliente (aviso en vivo, panel solo con Dashboard y Reportes, los mismos números que el administrador, redirección al abrir otras secciones por URL), ampliado con Funciones y reemplazado por "Moderación" (Propuestas y Log con nombres de usuario); al eliminar los roles, el cliente vuelve a no tener panel ([docs/PRUEBA_ROLES.md](docs/PRUEBA_ROLES.md)).
- Verificaciones de la fase 7F ([docs/PRUEBA_VERIFICACIONES.md](docs/PRUEBA_VERIFICACIONES.md)):
  - Vencimiento de una oferta con el checkout abierto: cuenta regresiva y "Se venció tu tiempo".
  - Salir de la lista sin oferta.
  - Un rol personalizado que programa y elimina una función y rechaza una propuesta con motivo.
  - Pantallas de roles a 375 px.
  - Hora de Buenos Aires en los reportes.
  - Insignia de Netlify en el celular.
  - Aviso del sistema por el service worker, con la URL correcta.
- Auditoría de los ABM del panel con datos mínimos ([docs/PRUEBA_ABM.md](docs/PRUEBA_ABM.md)): alta, edición y baja de películas, géneros, salas, funciones, categorías, productos, combos, cupones y recompensas. Se corrigieron en el front dos campos que la base exige: la categoría del producto y `dias_preventa` de la película.
- Accesibilidad de las pantallas nuevas (Mis propuestas, Mis esperas, campana abierta, Propuestas del panel, modal de cancelar función): 0 violaciones con axe-core y Lighthouse móvil 100 en accesibilidad y buenas prácticas.

## Temas de la cursada aplicados

| Tema | Dónde |
|---|---|
| Rutas y *lazy loading* | [app.routes.ts](src/app/app.routes.ts) con `loadChildren` / `loadComponent`. Rutas por área en `features/*/…routes.ts`, más una página 404. |
| Guards | [core/guards](src/app/core/guards): `authGuard`, `staffGuard`, `soloInvitadosGuard`, y `panelGuard` / `seccionGuard` / `primeraSeccionGuard` con los permisos del rol personalizado ([permisos.guard.ts](src/app/core/guards/permisos.guard.ts)). |
| Pipes propios | [core/pipes](src/app/core/pipes): `precioArs`, `fechaLocal`, `duracion`, `fuerzaPassword`. |
| Directivas propias | [core/directives](src/app/core/directives): `*appSoloRol` (estructural), `appImgFallback` y `appAlternarPassword` (de atributo). |
| Formularios reactivos con validadores | Registro con validadores propios ([core/utils/validadores.ts](src/app/core/utils/validadores.ts)): fecha, contraseña y confirmación cruzada. Propuestas de películas con largo mínimo y máximo sin contar espacios ([core/utils/propuestas.ts](src/app/core/utils/propuestas.ts)) y contadores de caracteres. También login, perfil y reseñas. |
| Servicios e inyección de dependencias | [core/services](src/app/core/services): un servicio por dominio, con `inject()`. Estado de la compra compartido entre pantallas (`EstadoCompraService`). |
| Signals | `signal`, `computed`, `input` y `output` en todos los componentes. App zoneless. |
| Realtime | Mapa de butacas en vivo ([butacas.service.ts](src/app/core/services/butacas.service.ts)), notificaciones en la campana ([notificaciones.service.ts](src/app/core/services/notificaciones.service.ts)) y "Mis esperas" ([lista-espera.service.ts](src/app/core/services/lista-espera.service.ts)). |
| Auth | Registro, login, sesión persistente y roles ([auth.service.ts](src/app/core/services/auth.service.ts)). |
| Storage | Pósters subidos desde el panel (bucket `posters`). |
| PWA | [ngsw-config.json](ngsw-config.json), manifest, botón "Instalar App", avisos de conexión y de versión nueva ([pwa.service.ts](src/app/core/services/pwa.service.ts)), estado "Sin conexión" ([estado-sin-conexion](src/app/core/componentes/estado-sin-conexion)). |
| Accesibilidad | Diálogo con foco atrapado, regiones `aria-live`, `aria-label` en cada butaca, contraste AA y área táctil mínima. Revisado con Lighthouse y axe-core. |
| Temporizadores con signals | Cuenta regresiva de la lista de espera en Mis esperas y en el mapa (`setInterval` que se limpia en `ngOnDestroy`). |

## Limitaciones conocidas y decisiones abiertas

- **Pago simulado.** No hay pasarela de pago: la compra se confirma sin datos de tarjeta.
- **Reubicación por crédito, no por compra.** La oferta no marca la compra cancelada como "ya reubicada": usa el crédito de la cuenta, así que se puede volver a abrir mientras quede saldo. Los invitados no la ven: su reintegro es manual en boletería.
- **Cupón para mayores de 50 (RF-30), probado solo con pruebas unitarias:** ninguna cuenta autorizada tiene 50 años o más.
- **`reporte_peliculas_vistas` cuenta por fecha de la función**, no de la compra. Las semanas empiezan el lunes, los meses son YYYY-MM-01 y se usa la hora de Buenos Aires: verificado con una función del domingo a las 21:15 (00:15 UTC del lunes), que cae en la semana del domingo. Por eso "Película más vista del mes" mira las funciones del mes, no las ventas del mes ([docs/PRUEBA_VERIFICACIONES.md](docs/PRUEBA_VERIFICACIONES.md)).
- **Insignia de Netlify.** En el plan gratuito, Netlify agrega una insignia fija abajo a la derecha. En el celular se sube por CSS por encima del menú inferior ([src/styles.scss](src/styles.scss)); no se oculta.
- **Click en el aviso del sistema, sin probar automáticamente.** Se verificó que el service worker muestra la notificación con `navigateLastFocusedOrOpen` y la URL correcta, pero no el click sobre la notificación del sistema operativo.
- **Roles personalizados, límites:**
  - Usuarios y Roles son solo del administrador (no se pueden asignar).
  - Log y Propuestas leen el listado de usuarios para mostrar los nombres.
  - Aceptar una propuesta y crear la película requieren dos permisos (`propuestas` y `peliculas`).
  - No se separa ver de gestionar dentro de una sección.
  - Un usuario tiene a lo sumo un rol personalizado.
- **Sin push con la app cerrada** (notificaciones, lista de espera): requeriría un backend propio. Los avisos llegan en vivo con la app abierta o instalada, y lo pendiente se ve al abrirla.
- **Lista de espera solo para usuarios con cuenta**, y los invitados de una función cancelada se reintegran a mano en boletería (no dejan contacto).
- **Rendimiento (Lighthouse móvil, entre 33 y 55).** Las causas principales:
  - La fuente variable *Material Symbols* (unos 3,9 MB) y la hoja de Google Fonts que bloquea el renderizado.
  - JavaScript inicial sin usar (unos 330 KB).
  - Un salto de diseño en la cartelera cuando llegan los datos.
  - Pósters más grandes que su tamaño en pantalla.
  - En el hosting, Netlify comprime los archivos. El servidor de la prueba no lo hacía.
- **Imágenes rotas en los datos.** Algunas películas tienen URLs de póster que ya no existen o que apuntan a una página y no a una imagen. Se ve el póster de reemplazo, pero la consola registra el error (Buenas prácticas: 96). Se corrige editando la película desde el panel.
- **Modo sin conexión parcial:**
  - Sin red se consulta lo que ya se vio en la última hora: cartelera, detalle, horarios y reseñas. Los pósters se guardan una vez vistos.
  - Elegir butacas, comprar, validar QR y el panel necesitan conexión. Sin red, el panel muestra un aviso y deshabilita guardar, editar, eliminar y los filtros.
  - **Panel sin red, sin corregir:**
    - Varias secciones muestran debajo del aviso su estado vacío ("0 títulos encontrados", "Crear la primera") o de error, en lugar de un estado propio de "sin conexión".
    - Si se llega a Funciones sin red desde otra sección, la lista guardada no aparece: la pantalla primero consulta `hora_servidor`, una RPC que no se guarda en caché, y muestra su error con Reintentar.
    - En `/sin-conexion` la barra de navegación muestra "Ingresar" aunque la sesión siga abierta, porque el perfil no pudo cargarse. Tocarlo lleva a la cartelera.
  - Abrir la app sin conexión no cierra la sesión: las rutas protegidas muestran "Sin conexión" y vuelven solas a la página pedida cuando se recupera la red.
  - Los horarios en caché pueden estar desactualizados, y la pantalla lo avisa.
- **Reloj del dispositivo.** La ventana del QR y la cancelación las controla la base con su propia hora. Algunos textos informativos del front usan la hora del dispositivo.
