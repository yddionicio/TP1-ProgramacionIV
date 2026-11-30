# Mapa para la defensa oral

Todas las rutas son relativas a `src/app/`. Las líneas son las de `main` al cierre de la fase 7J. URL base: `https://cineapp-yd.netlify.app`.

**Cuentas para la demo:**
- tomasd: administrador.
- marial, mariae y lucass: clientes.
- Un empleado, para el validador.

---

## Parte A: los 4 puntos del recuperatorio

### A1. Propuestas de películas

**Qué hace.** El cliente propone una película (título, descripción y motivo). El administrador la acepta, y entonces se abre el alta de la película precargada, o la rechaza con un motivo. El cliente recibe el aviso en vivo.

**Flujo para el usuario.**
1. Cliente: Perfil → Mis propuestas (`/perfil?tab=propuestas`). Completa el formulario y toca Enviar. Ve la propuesta "Pendiente".
2. Administrador: Panel → Propuestas (`/admin/propuestas`). Toca **Aceptar** o **Rechazar** (con motivo).
3. Si la acepta, entra en `/admin/peliculas` con el formulario precargado. Al guardar la película, queda vinculada a la propuesta.
4. Cliente: la campana muestra "Propuesta aceptada" o "Propuesta rechazada" en unos 2 s. En Mis propuestas aparece el estado y "Ver la película".

**Componentes y servicios.**

| Pieza | Archivo y línea |
|---|---|
| Formulario del cliente (reactivo) | `features/auth/profile/mis-propuestas/mis-propuestas.component.ts:45-47` (validadores), `:85` `enviar()` |
| Lista del administrador | `features/admin/propuestas/propuestas-admin.component.ts:81` `aceptar()`, `:108` `confirmarRechazo()` |
| Película precargada | `features/admin/peliculas/peliculas.component.ts:103` (lee `history.state.propuesta`) |
| Servicio | `core/services/propuestas.service.ts`: `:37` `enviar`, `:47` `listarTodas`, `:56` `resolver`, `:65` `vincularPelicula` |
| Lógica pura | `core/utils/propuestas.ts:31` `largoRecortado`, `:55` `mensajeErrorPropuesta`, `:63` `ordenarPropuestas` |

**Base.**
- Tabla `propuestas_peliculas`, con un índice único que impide 2 propuestas pendientes iguales.
- RPC `resolver_propuesta` y `vincular_propuesta_pelicula`.

**Notificaciones.** `propuesta_aceptada` y `propuesta_rechazada`. Los íconos están en `core/utils/notificaciones.ts:57`.

**Pruebas.**
- `core/utils/propuestas.spec.ts`.
- Prueba real: README, "Propuestas y notificaciones".

**Decisión de diseño.** Resolver es una RPC y no un UPDATE: así la base valida el rol, guarda quién y cuándo y crea la notificación en la misma transacción. El cliente solo puede insertar y leer las suyas, por RLS.

**Si preguntan por el push real.** Ver la sección [Push real](#push-real-qué-contestar). Es la misma respuesta para los 4 puntos.

### A2. Roles configurables

**Qué hace.** El administrador crea roles con permisos por sección del panel y los asigna a un usuario. El menú, las rutas y la base respetan esos permisos.

**Flujo.**
1. Administrador: Panel → Roles (`/admin/roles`). Crea "Solo reportes" con el permiso Reportes y guarda.
2. Panel → Usuarios (`/admin/usuarios`). Le asigna ese rol a un cliente.
3. El cliente recibe "Te asignaron un rol" en vivo. En el menú aparece "Panel", y solo ve Dashboard y Reportes.
4. Si abre `/admin/funciones` por URL, `seccionGuard` lo redirige a su primera sección. Si consulta la base directo, RLS responde 42501.

**Componentes y servicios.**

| Pieza | Archivo y línea |
|---|---|
| ABM de roles (reactivo) | `features/admin/roles/roles-admin.component.ts:88` `guardar()`, `:108` `confirmarEliminar()` |
| Asignar a un usuario | `features/admin/usuarios/usuarios-admin.component.ts:90` `asignarRolPersonalizado()` |
| Servicio de roles | `core/services/roles.service.ts`: `:21` `listar`, `:35` `guardar`, `:47` `eliminar`, `:61` `asignar` |
| Permisos de la sesión | `core/services/permisos.service.ts:49` (RPC `mis_permisos`) |
| Guards | `core/guards/permisos.guard.ts:10` `panelGuard`, `:29` `seccionGuard`, `:42` `primeraSeccionGuard`. Se usan en `app.routes.ts:28` y en `features/admin/admin.routes.ts:8` y `:18` |
| Menú | `app.html:181` (`permisos.tienePanel()`) |
| Lógica pura | `core/utils/permisos.ts:38` `permisoDeSeccion`, `:46` `seccionesPermitidas`, `:51` `primeraSeccion`, `:63` `validarRol` |

**Base.**
- Tablas `roles_personalizados`, `roles_permisos` y `usuario_rol_personalizado`.
- RPC `guardar_rol_personalizado`, `eliminar_rol_personalizado`, `asignar_rol_personalizado` y `mis_permisos`.
- Políticas RLS adicionales por sección.

**Notificaciones.** `rol_asignado`.

**Pruebas.**
- `core/utils/permisos.spec.ts`.
- Prueba real: `docs/PRUEBA_ROLES.md`.

**Decisión de diseño.** La asignación está en una tabla aparte que solo escribe una RPC del administrador. Si el permiso estuviera en una columna de `usuarios`, el propio usuario podría escalar privilegios. Esconder el menú es comodidad: la seguridad real está en RLS.

### A3. Lista de espera

**Qué hace.** Si una función se agota, el cliente se anota indicando cuántas butacas quiere. Cuando se liberan, la base se las **reserva** a la primera persona de la lista durante `espera_minutos` (15 por defecto, configurable) y le avisa. Si no compra a tiempo, la oferta vence y pasa a la siguiente persona.

**Flujo.**
1. Selección de funciones (`/compra/<película>/funciones`). Con 5 o menos libres, la tarjeta dice "¡Quedan N butacas!". Agotada, dice "AGOTADA" y ofrece "Anotarme en la lista de espera" (y al invitado, "Iniciá sesión para anotarte").
2. En el mapa (`/compra/<función>/butacas`) aparece el mismo aviso. Si está agotada: "Función agotada. Anotarme en la lista de espera".
3. Alguien cancela su compra. La persona en espera recibe "¡Se liberó lugar!" en vivo. En Mis esperas (`/perfil?tab=esperas`) ve "¡TE TOCA COMPRAR!" con cuenta regresiva, "Comprar ahora" y "Rechazar".
4. "Comprar ahora" abre el mapa con las butacas reservadas ya seleccionadas. Si deja pasar el tiempo, la entrada queda "VENCIDA" y recibe "Se venció tu tiempo".

**Componentes y servicios.**

| Pieza | Archivo y línea |
|---|---|
| Aviso de pocas butacas y agotada en la selección | `features/compra/seleccion-funcion/seleccion-funcion.component.html:89-91` y `:121`, y `.ts:64` `pocasButacas()` |
| Aviso en el mapa | `features/compra/mapa-butacas/mapa-butacas.component.html:56` y `:64`, y `.ts:382-389` |
| Mis esperas | `features/auth/profile/mis-esperas/mis-esperas.component.ts:78` `salir(e, rechazar)` |
| Oferta en el mapa y en el checkout | `features/compra/mapa-butacas/mapa-butacas.component.ts` (`cargarOferta`) y `features/compra/checkout/checkout.component.html` (`banner-oferta-checkout`) |
| Configuración | `features/admin/cupones/cupones-admin.component.ts:100` (`/admin/cupones`, "Minutos de espera") |
| Servicio | `core/services/lista-espera.service.ts`: `:15` `cupo`, `:22` `unirse`, `:30` `salir`, `:36` `misListas` y `:51` (canal en vivo) |
| Lógica pura | `core/utils/lista-espera.ts:24` `validarCantidadEspera`, `:83` `estadoOferta` y `:93` `avisoPocasButacas` |

**Base.**
- Tablas `lista_espera` y `configuracion` (`espera_minutos`).
- RPC `cupo_funciones`, `unirse_lista_espera`, `salir_lista_espera`, `mis_listas_espera` y `procesar_lista_espera`.
- Una tarea de cada minuto que vence las ofertas.

**Notificaciones.** `lista_espera_disponible`, `lista_espera_vencida` y `lista_espera_cerrada`.

**Pruebas.**
- `core/utils/lista-espera.spec.ts`.
- Pruebas reales: `docs/PRUEBA_LISTA_ESPERA.md` y `docs/DEMO_LISTA_ESPERA.md`.

**Decisión de diseño.** La reserva y el vencimiento viven en la base, con su tarea de cada minuto, y no en el navegador. Así funciona aunque el cliente cierre la app, y nadie puede saltearse la fila.

### A4. Cancelación de una función con reubicación

**Qué hace.** El cine cancela una función con un motivo. La base cancela todas las compras, acredita en cada cuenta lo pagado más el crédito usado, avisa a los clientes y lista los invitados para el reintegro en boletería. El cliente se reubica desde el aviso.

**Flujo.**
1. Administrador: Panel → Funciones (`/admin/funciones`), botón de cancelar. El modal muestra cuántas compras, el crédito y el reintegro. Escribe el motivo, marca "Entiendo que es irreversible" y confirma.
2. Cliente: le llega "Cancelamos tu función" a la campana. Al tocarlo se abre **`/compra/reubicar/<compra>`**, con las otras funciones de la película que tienen lugar para su cantidad de butacas, de la más cercana a la más lejana.
3. Elige una y va al mapa, con el cartel "Reubicación: usá tu crédito". En el checkout, el crédito ya está activado y la diferencia se paga normal. Si no hay funciones: "No hay otras funciones: tu crédito queda en tu cuenta".
4. El invitado ve "Función cancelada por el cine" en su comprobante, con el código para el reintegro.

**Componentes y servicios.**

| Pieza | Archivo y línea |
|---|---|
| Cancelar desde el panel | `features/admin/funciones/funciones.component.ts:112` `pedirCancelacion()`, `:137` `confirmarCancelacionFuncion()` |
| RPC | `core/services/admin.service.ts:966` `cancelarFuncion()` |
| Destino del aviso | `core/utils/notificaciones.ts:60` `destinoNotificacion()`. Se usa en `core/componentes/campana-notificaciones/campana-notificaciones.component.ts:77` y en `core/services/notificaciones.service.ts:171` |
| Oferta | `features/compra/reubicacion/reubicacion.component.ts:60` (`refrescarPerfil`) y `:91` `elegir()`. La ruta está en `features/compra/compra.routes.ts:23` (`authGuard`) |
| Filtro y orden | `core/utils/reubicacion.ts:18` `funcionesParaReubicar()` |
| Cartel en el mapa y crédito en el checkout | `features/compra/mapa-butacas/mapa-butacas.component.html:44` y `features/compra/checkout/checkout.component.ts:102` y `:208-210` |
| Botón Reubicarme | `features/auth/profile/mis-entradas/mis-entradas.component.html:138` |
| Lógica pura de la cancelación | `core/utils/cancelacion.ts` (`validarMotivoCancelacion`, `creditoDeCancelacion`, `filasReintegro`) |

**Base.**
- `funciones.cancelada` y `motivo_cancelacion`.
- `compras.estado`, `cancelada_por` y `credito_usado`.
- `usuarios.credito_cuenta`.
- RPC `cancelar_funcion` (atómica) y `confirmar_compra`, que es la de la compra nueva.

**Notificaciones.** `funcion_cancelada`, con `datos.compra_id`.

**Pruebas.**
- `core/utils/cancelacion.spec.ts`, `reubicacion.spec.ts` y `notificaciones.spec.ts`.
- Pruebas reales: `docs/PRUEBA_CANCELACION.md` y `docs/PRUEBA_REUBICACION.md`.

**Decisión de diseño.** El dinero queda a salvo en la base antes de que el cliente haga nada. La reubicación es una compra normal: pasa por las mismas validaciones y el mismo candado, y no hubo que tocar la base. El cliente elige butacas y horario. El invitado no tiene cuenta, así que su reintegro es manual.

### Push real: qué contestar

**No hay Web Push con la app cerrada.** No hay claves VAPID, ni suscripción `SwPush`, ni un servidor que envíe el push. Hoy funciona así:
1. **Supabase Realtime.** La app escucha los INSERT en `notificaciones` filtrados por el usuario (`core/services/notificaciones.service.ts:96-99`) y la campana se actualiza en unos 2 s.
2. **Aviso del sistema operativo.** Si el usuario dio permiso, ese aviso en vivo se muestra con `registration.showNotification()` del service worker (`notificaciones.service.ts:172`), y al tocarlo abre la URL correcta.
3. **Con la app cerrada,** el aviso queda guardado en la tabla y se ve al volver a abrirla. **Nada se pierde.**

**Para tener push real** haría falta: generar claves VAPID, suscribirse con `SwPush.requestSubscription`, guardar la suscripción en una tabla y que una Edge Function o un trigger envíe el push al crearse la notificación. Es la próxima mejora: el front ya tiene el service worker y el permiso.

---

## Parte B: temas de la cursada

### Pipes propios

Los 4 son standalone y puros. Están en `core/pipes/`.

| Pipe | Archivo y línea | Dónde se usa (plantilla:línea) | Qué resuelve | Ejemplo |
|---|---|---|---|---|
| `precioArs` | `core/pipes/precio-ars.pipe.ts:4` (`transform` en `:8`) | `app.html:111` y `:246`, `features/compra/checkout/checkout.component.html:33`, `:343` y `:381`, `features/compra/mapa-butacas/mapa-butacas.component.html:175` y `:466`, `features/compra/seleccion-funcion/seleccion-funcion.component.html:99` y `:105`, `features/compra/confirmacion/confirmacion.component.html:134`, `features/compra/reubicacion/reubicacion.component.html:23`, `features/auth/profile/mis-entradas/mis-entradas.component.html:103` y `:136`, `features/auth/profile/profile.component.html:78`, `features/movies/components/movie-card/movie-card.component.html:68`, `features/movies/movie-detail/movie-detail.component.html:95`, `features/admin/dashboard/dashboard.component.html:47`, `features/admin/reportes/reportes-admin.component.html:43`, `features/admin/funciones/funciones.component.html:143`, `features/admin/candy/candy-admin.component.html:116` y `features/admin/usuarios/usuarios-admin.component.html:172` | Pesos argentinos uniformes, con decimales solo si los hay | `9500` → `$ 9.500`; `12700.5` → `$ 12.700,50`; `null` → `''` |
| `fechaLocal` | `core/pipes/fecha-local.pipe.ts:4` (`transform` en `:8`) | `features/compra/seleccion-funcion/seleccion-funcion.component.html:87` (`'hora'`), `features/compra/confirmacion/confirmacion.component.html:66`, `features/compra/reubicacion/reubicacion.component.html:37`, `features/auth/profile/mis-entradas/mis-entradas.component.html:65` (`'corta'`) y `:75`, `features/auth/profile/mis-esperas/mis-esperas.component.html:27`, `features/auth/profile/mis-peliculas/mis-peliculas.component.html:34` (`'larga'`), `features/auth/profile/profile.component.html:458`, `features/admin/funciones/funciones.component.html:140`, `features/admin/log/log-admin.component.html:118`, `features/admin/propuestas/propuestas-admin.component.html:50` y `features/empleado/empleado.component.html:197` y `:253` | Siempre en hora de Buenos Aires, sin importar la zona del navegador. Una fecha sola (`YYYY-MM-DD`) no se corre al día anterior | `'2027-01-12T23:00:00Z' \| fechaLocal` → `12/01/2027, 20:00`; con `'hora'` → `20:00`; `'1995-06-15' \| fechaLocal:'larga'` → `jueves, 15 de junio de 1995` |
| `duracion` | `core/pipes/duracion.pipe.ts:4` (`transform` en `:8`) | `features/movies/components/movie-card/movie-card.component.html:44`, `features/movies/home/home.component.html:33` y `features/movies/movie-detail/movie-detail.component.html:58` | Minutos legibles | `148` → `2 h 28 min`; `120` → `2 h`; `45` → `45 min`; `0` → `''` |
| `fuerzaPassword` | `core/pipes/fuerza-password.pipe.ts:4` (`transform` en `:17`) | `features/auth/register/register.component.html:127` (`@let fuerza = … \| fuerzaPassword`) | Medidor de fuerza de la contraseña en el registro | `'abc'` → `0`; `'abcdefgh'` → `1`; `'Abcdefg1'` → `3`; `'Abcdefg1.x'` → `4` |

### Validadores propios

| Validador | Archivo y línea | Dónde se usa | Qué resuelve | Ejemplo |
|---|---|---|---|---|
| `passwordPoliticaValidador` (de control) | `core/utils/validadores.ts:5` | `features/auth/register/register.component.ts:83` | Al menos 8 caracteres, con una mayúscula y un número | `'abc'` → `{minlength}`; `'abcdefgh'` → `{passwordDebil: true}`; `'Tomas123.'` → `null` |
| `fechaNacimientoValidador` (de grupo) | `core/utils/validadores.ts:27` | `features/auth/register/register.component.ts:93` | Fecha real (`DD/MM/AAAA`), no futura y con año ≥ 1900 | `'31/02/2000'` → `{fechaInvalida}`; `'01/01/2999'` → `{fechaFutura}`; `'15/06/1995'` → `null` |
| `contrasenasCoincidentesValidador` (de grupo, cruzado) | `core/utils/validadores.ts:46` | `features/auth/register/register.component.ts:93` | Que coincidan la contraseña y su confirmación | `'A1bcdefg'` / `'A1bcdefh'` → `{noCoinciden: true}` |
| `largoRecortado(min, max)` (fábrica de validadores) | `core/utils/propuestas.ts:31` | `features/auth/profile/mis-propuestas/mis-propuestas.component.ts:45-47` | Largo sin contar los espacios de los extremos | `largoRecortado(3,100)`: `'     '` → `{requerido}`; `' ab '` → `{muyCorto}`; `'Dune'` → `null` |

Las pruebas están en `core/utils/validadores.spec.ts` y `propuestas.spec.ts`.

### Directivas propias

| Directiva | Archivo y línea | Dónde se usa | Qué resuelve | Ejemplo |
|---|---|---|---|---|
| `*appSoloRol` (estructural) | `core/directives/solo-rol.directive.ts:5` (`@Input` en `:16`) | `app.html:189` (`*appSoloRol="['empleado', 'administrador']"`) | Muestra u oculta un bloque según el rol. Reacciona al cambio de sesión con un `effect` | Cliente: el `<li>` no se crea. Empleado: se crea |
| `[appImgFallback]` (de atributo) | `core/directives/img-fallback.directive.ts:4` (`@Input` en `:8`, `@HostListener('error')` en `:14`) | `features/movies/components/movie-card/movie-card.component.html:8`, `features/movies/home/home.component.html:9`, `features/movies/movie-detail/movie-detail.component.html:21`, `features/compra/seleccion-funcion/seleccion-funcion.component.html:29` y `features/auth/profile/mis-peliculas/mis-peliculas.component.html:29` | Póster roto o vacío | `src` 404 → se reemplaza por un SVG con el título de la película. Solo una vez, para no entrar en un bucle |
| `[appAlternarPassword]` (de atributo) | `core/directives/alternar-password.directive.ts:4` (`@Input` en `:9`, `@HostListener('click')` en `:13`) | `features/auth/login/login.component.html:52` y `features/auth/register/register.component.html:116` y `:171` | Mostrar u ocultar la contraseña | Click → `type="text"`; otro click → `type="password"` |

### Guards

Todos son funcionales (`CanActivateFn`).

| Guard | Archivo y línea | Dónde se usa | Qué hace |
|---|---|---|---|
| `authGuard` | `core/guards/auth.guard.ts:6` | `app.routes.ts:14` (`/perfil`) y `features/compra/compra.routes.ts:24` (`/compra/reubicar/:id`) | Sin sesión → `/auth/login?returnUrl=…`. Sin conexión → `/sin-conexion` |
| `soloInvitadosGuard` | `core/guards/solo-invitados.guard.ts:5` | `features/auth/auth.routes.ts:7` y `:12` | Con sesión, no deja volver al login ni al registro |
| `staffGuard` | `core/guards/staff.guard.ts:8` | `app.routes.ts:33` (`/empleado`) | Solo empleados y administradores |
| `panelGuard` | `core/guards/permisos.guard.ts:10` | `app.routes.ts:28` (`/admin`) | Administrador o usuario con algún permiso de rol |
| `seccionGuard` | `core/guards/permisos.guard.ts:29` | `features/admin/admin.routes.ts:8` (cada sección) | Verifica el permiso de esa sección |
| `primeraSeccionGuard` | `core/guards/permisos.guard.ts:42` | `features/admin/admin.routes.ts:18` | `/admin` vacío → la primera sección permitida |

### @Input / @Output (padre → hijo)

| Hijo (entradas y salidas) | Archivo y línea | Padre (plantilla:línea) |
|---|---|---|
| `MovieCardComponent`: `@Input pelicula`, `puntuacion`, `horarios`, `esModoProximamente` y `alertaActivada`; `@Output avisarme` | `features/movies/components/movie-card/movie-card.component.ts:18-24` | `features/movies/home/home.component.html:142-148` (`(avisarme)="manejarAvisarme($event)"`) |
| `MovieSearchComponent`: `@Input listaGeneros`; `@Output filtrar` | `features/movies/components/movie-search/movie-search.component.ts:18-19` | `features/movies/home/home.component.html:122-125` |
| `ReviewFormComponent`: `@Input enviando` y `estaAutenticado`; `@Output enviar` | `features/movies/components/review-form/review-form.component.ts:14-16` | `features/movies/movie-detail/movie-detail.component.html:160` y `features/auth/profile/mis-peliculas/mis-peliculas.component.html:83` |
| `ReviewList`: `input()` `resenas`, `estado` y `desactualizadas`; `output()` `reintentar` | `features/movies/components/review-list/review-list.component.ts:18-22` | `features/movies/movie-detail/movie-detail.component.html:177` |
| `DialogoConfirmacionComponent`: `input()` `titulo`, `procesando`, etc.; `output()` `confirmar` y `cancelar` | `core/componentes/dialogo-confirmacion/dialogo-confirmacion.component.ts:28-37` | `features/admin/funciones/funciones.component.html:622`, `features/auth/profile/mis-entradas/mis-entradas.component.html:170`, `features/admin/salas/salas.component.html:213` y 8 más |
| `MisEntradasComponent`: `input.required` `compras` y `ahoraServidor`; `output()` `recargar` | `features/auth/profile/mis-entradas/mis-entradas.component.ts:36-42` | `features/auth/profile/profile.component.html:130` |
| `FuncionCanceladaComponent`: `input()` `peliculaId`, `pelicula` y `motivo` | `core/componentes/funcion-cancelada/funcion-cancelada.component.ts:16-18` | `features/compra/mapa-butacas/mapa-butacas.component.html:91` y `features/compra/checkout/checkout.component.html:8` |
| `AuthShellComponent`: `@Input titulo`, `subtitulo` y `porcentajeDescuento` | `features/auth/auth-shell/auth-shell.component.ts:12-14` | `features/auth/login/login.component.html:1` y `features/auth/register/register.component.html:1` |

**Qué decir:** hay de las dos formas. Los decoradores son lo clásico. Las signal inputs (`input()`/`output()`) se eligieron en los componentes nuevos porque, en modo zoneless, un `computed` sobre un `@Input` común no se recalcula (ver el comentario en `review-list.component.ts:17`).

### Lazy loading

`app.routes.ts:10-45`: cada sección se carga con `loadChildren` o `loadComponent`. Por ejemplo:
- `/auth` en `:10`.
- `/compra` en `:24`.
- `/admin` en `:29`.
- `/empleado` en `:34`.

Dentro de `features/compra/compra.routes.ts`, cada pantalla (funciones, butacas, checkout, reubicar, confirmación) es su propio `loadComponent`. El build genera un chunk por pantalla, y el panel no se descarga si no sos staff.

### Servicios

Hay 22 servicios en `core/services/`, todos `providedIn: 'root'`, con `inject()`. Los más relevantes:
- `supabase.service.ts`: el cliente único.
- `auth.service.ts`: sesión y perfil con signals, `refrescarPerfil` en `:356`.
- `compra.service.ts`
- `butacas.service.ts`
- `lista-espera.service.ts`
- `notificaciones.service.ts`
- `admin.service.ts`
- `estado-compra.service.ts`: estado del carrito con signals y `sessionStorage`.
- `pwa.service.ts`: `SwUpdate` y la conexión.

### Realtime (3 canales)

| Canal | Archivo y línea | Para qué |
|---|---|---|
| `entradas` (INSERT, DELETE, UPDATE) | `core/services/butacas.service.ts:81-91` | El mapa marca en vivo las butacas que compra otra persona |
| `notificaciones` (INSERT del usuario) | `core/services/notificaciones.service.ts:96-99` | La campana y el aviso del sistema |
| `lista_espera` (`*` del usuario) | `core/services/lista-espera.service.ts:51-52` | La oferta y el vencimiento en Mis esperas |

### Service worker (PWA)

- `app.config.ts:10-12`: `provideServiceWorker('ngsw-worker.js', { registrationStrategy: 'registerWhenStable:30000' })`.
- `ngsw-config.json`: caché de la app y de los datos de la cartelera.
- `core/services/pwa.service.ts:26-29`: aviso de versión nueva con `SwUpdate.versionUpdates`.
- `notificaciones.service.ts:172`: `showNotification`.
- La ruta `/sin-conexion` está en `app.routes.ts:39`.
- Prueba: en la 7H, instalable, sin errores y offline con la cartelera ([docs/CIERRE_7H.md](CIERRE_7H.md)).

### Storage

`core/services/admin.service.ts:288` sube el póster al bucket `posters` y `:297` usa `getPublicUrl`. Se llama desde el alta y la edición de películas (`/admin/peliculas`).

### Formularios reactivos

Usan `FormBuilder` y `ReactiveFormsModule`:
- `features/auth/register/register.component.ts:80-93`: validadores propios de control y de grupo, en 2 pasos.
- `features/auth/login/login.component.ts:27-28`.
- `features/auth/profile/profile.component.ts:151-155`.
- `features/auth/profile/mis-propuestas/mis-propuestas.component.ts:45-47`: `largoRecortado`.
- `features/movies/components/review-form/review-form.component.ts:19-20`.
- `features/movies/components/movie-search/movie-search.component.ts`.
- `features/admin/roles/roles-admin.component.ts`.

Los ABM más simples del panel usan formularios de plantilla (`ngModel`).

---

## Qué contestar en 20 segundos

- **Propuestas:** "El cliente propone desde su perfil. El administrador acepta o rechaza con una RPC que valida el rol y crea la notificación en la misma transacción. Al aceptar se abre el alta precargada y la película queda vinculada. El cliente lo ve en vivo."
- **Roles configurables:** "Un rol es un conjunto de permisos por sección. Los asigna solo el administrador, en una tabla aparte, para que nadie se los dé a sí mismo. El menú y los guards usan `mis_permisos`, pero la seguridad real es RLS: si consultás otra cosa, la base responde 42501."
- **Lista de espera:** "Agotada, te anotás con la cantidad que querés. Al liberarse butacas, la base se las reserva a la primera persona por `espera_minutos` y le avisa en vivo. Si no compra, una tarea de cada minuto la vence y pasa a la siguiente. Todo en la base, así que funciona con la app cerrada."
- **Cancelación y reubicación:** "El cine cancela con un motivo. Una RPC atómica cancela las compras, acredita lo pagado y avisa. El aviso abre la oferta con las otras funciones con lugar, de la más cercana a la más lejana. La compra nueva es una compra normal con el crédito activado, y la diferencia se paga."
- **Push real:** "Hoy es Realtime más `showNotification` del service worker con la app abierta. Con la app cerrada, el aviso queda guardado. El push real necesita VAPID, una suscripción y una Edge Function: es la próxima mejora."
- **Pipes:** "Cuatro pipes puros: `precioArs`, `fechaLocal` (siempre en hora argentina), `duracion` y `fuerzaPassword`. Uno sirve para dar formato, y el otro para que una fecha no se corra un día."
- **Validadores:** "Política de contraseña, fecha de nacimiento real y no futura, contraseñas coincidentes (de grupo) y `largoRecortado`, que no deja pasar espacios en blanco. Son funciones puras con pruebas."
- **Directivas:** "`*appSoloRol` es estructural y reacciona al cambio de sesión. `appImgFallback` reemplaza pósters rotos. `appAlternarPassword` muestra u oculta la contraseña."
- **Guards:** "Seis guards funcionales: sesión, solo invitados, staff, panel, sección y primera sección. Comodidad en el front; la seguridad, en RLS."
- **@Input/@Output:** "La tarjeta de película recibe la película y emite `avisarme` al home. Los componentes nuevos usan `input()` y `output()` porque en zoneless se llevan bien con `computed`."
- **Lazy loading:** "Cada sección y cada pantalla de compra es un chunk aparte. El panel no se descarga para un cliente."
- **Realtime:** "Tres canales: butacas en el mapa, notificaciones y lista de espera."
- **Service worker:** "La app es instalable, funciona offline con la cartelera guardada, avisa cuando hay una versión nueva y muestra los avisos del sistema."
- **Storage:** "Los pósters se suben al bucket `posters` y se guarda la URL pública."
- **Formularios reactivos:** "Registro, login, perfil, reseñas, propuestas, búsqueda y roles, con validadores propios de control y de grupo."
