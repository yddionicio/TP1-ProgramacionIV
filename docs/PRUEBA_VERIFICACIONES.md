# Verificaciones de la fase 7F

**Fecha:** 30/11/2026, de 14:19 a 14:45 (UTC). **Rama:** `fase-7f-verificaciones`.

**Entorno:** el build de producción, servido de forma estática y contra la base real. La verificación 6 se hizo en el sitio publicado, solo leyendo. No se simuló ninguna llamada a la base y no se tocó el esquema ni las funciones.

**Cuentas** (todas autorizadas, sin usuarios nuevos):

| Cuenta | Rol en la prueba |
|---|---|
| tomasd | Administrador |
| mariae | Cliente A |
| marial | Cliente B |
| lucass | Cliente C |

**Escenario:** una función de prueba F, del 29/12 a las 20:00, en "Sala 0 prueba" (3 butacas). Para programarla se activó la sala y después se volvió a desactivar desde el panel. Para probar el vencimiento, `espera_minutos` se bajó a 1 desde el panel y volvió a 15 al terminar.

## Resultados

### 1. "Se venció tu tiempo" en el checkout

**Primera pasada.** Entrada de marial: `1dcea531-be22-43b1-a8e9-34e8b2c54398`.
- La base vence la oferta y libera la butaca:
  - la entrada pasa a `vencida`;
  - el cupo pasa de 0 a 1;
  - el invitado ve la butaca libre;
  - marial recibe la notificación `lista_espera_vencida`.
- **Problema encontrado:** el checkout no mostraba nada al vencer. No había cuenta regresiva y el botón seguía habilitado, así que el aviso aparecía recién al intentar confirmar.

**Cambio:**
- El checkout muestra un aviso con la cuenta regresiva de la oferta: "Tenés tus butacas reservadas hasta las HH:mm: te quedan mm:ss".
- Al llegar a cero, el aviso cambia a "**Se venció tu tiempo.** Las butacas que te reservamos pasaron a la siguiente persona de la lista (o quedaron libres). Si confirmás, la base revisa si todavía están disponibles."
- No bloquea la compra, porque la butaca puede seguir libre (como en esta prueba). Si se la llevó otra persona, `confirmar_compra` lo rechaza con el mensaje de siempre.
- La lógica está en la función pura `estadoOferta`, con 3 pruebas unitarias nuevas.

**Segunda pasada, con una oferta real nueva.** Entrada de marial: `7d7d4533-0f61-49b3-abc2-09226c5c606d`. No se confirmó ninguna compra.

| Paso | Resultado |
|---|---|
| mariae compra la butaca libre (A3) y la función queda agotada | ✅ Compra `115e7e85-59e2-42df-af2b-347ab6cb8979` (E8CADA4F), cupo 0 |
| marial se anota | ✅ "Te anotamos en la lista de espera: posición 1." |
| mariae cancela E8CADA4F | ✅ Recibe $9.500 de crédito. La base le reserva la butaca a marial: `notificada`, vence a las 14:29:47 |
| marial abre el checkout (375 px) | ✅ "Tenés tus butacas reservadas hasta las 11:29: te quedan 00:52 para confirmar la compra." |
| Al vencer, sin confirmar | ✅ El aviso cambia a "Se venció tu tiempo…" y el botón sigue habilitado |
| Base, un minuto después | ✅ La entrada queda `vencida`, cupo 1, sin reservas `espera:<marial>` |
| Notificación de marial | ✅ `lista_espera_vencida` "Se venció tu tiempo", a las 14:30:00 |
| Mapa del invitado | ✅ A1 y A2 ocupadas, A3 libre |

### 2. "Salir de la lista" sin oferta (lucass)

| Paso | Resultado |
|---|---|
| lucass, en la posición 2 y sin oferta, toca "Salir de la lista" en Mis esperas | ✅ Ve "Saliste de la lista de espera." |
| Entrada `ef367e1b-6852-421f-a87a-e9bd1cd7ae80` | ✅ `cancelada`, `butacas_reservadas = 0` |
| Reservas | ✅ No hay reservas `espera:<lucass>` y el cupo sigue en 0 |

### 3. Acciones con un rol personalizado

| Paso | Resultado |
|---|---|
| El administrador crea "Prueba acciones" (Funciones y Propuestas) | ✅ "Creamos el rol "Prueba acciones"." La tarjeta muestra Funciones y Propuestas |
| Lo asigna a lucass desde Usuarios | ✅ "Lucas Suarez ahora tiene el rol "Prueba acciones". Le avisamos." |
| Panel de lucass | ✅ `/admin` lleva a `/admin/funciones`. El menú muestra solo Funciones y Propuestas |
| lucass programa la película demo el 30/12 a las 20:00 | ✅ "1 función generada exitosamente". En la base: `3f5a58c2-8257-4d5c-b8a1-4b3f9a7b0bc5`, Sala 1 |
| La ve en la tabla | ✅ "Harry Potter (demo 2 min) · Sala 1 · 30/12/2026, 20:00 · $ 9.500 · 0 · 0" |
| La elimina desde el panel | ✅ El diálogo dice "…del 30/12/2026, 20:00. No tiene compras." y aparece "Función eliminada.". En la base no quedan funciones del 30/12 |
| marial crea una propuesta | ✅ "¡Gracias! Enviamos tu propuesta al cine." Id **`1fd84c02-785d-48f8-b12d-c7b1766d0e19`** ("Prueba 7F rechazo 14:34") |
| lucass la rechaza con motivo | ✅ "Rechazaste … Le avisamos al cliente." La base la deja `rechazada`, con el motivo "Ya está en la cartelera de enero (motivo de prueba 7F)." |
| Aviso a marial | ✅ `propuesta_rechazada` "Tu propuesta no fue aceptada", con el motivo y la url `/perfil?tab=propuestas` (id `d20e9ccf-5474-402c-9d96-839a1f98f536`). Aparece en la campana con el ícono de la lamparita |
| El administrador elimina el rol | ✅ "Eliminamos "Prueba acciones". 1 usuario perdió el acceso de ese rol." No quedan roles ni asignaciones |
| lucass después | ✅ Rol `cliente` y `mis_permisos() = []`. `/admin` lo lleva a la cartelera con el aviso "No tenés permisos para entrar al panel de administración." |

### 4. Pantallas de roles a 375 px

Se midió el ancho del documento y qué elementos quedan fuera de la pantalla.

| Pantalla | Resultado |
|---|---|
| `/admin/roles`, con un rol de nombre largo | ✅ 375 px. El nombre largo hace dos líneas y no pisa "0 usuarios" |
| Modal crear (vacío y con errores) y modal editar | ✅ 375 px. Los errores se ven y los textos de los permisos hacen salto de línea |
| Diálogo eliminar | ✅ 375 px |
| Campana | ✅ El panel va de 12 a 363 px y no se corta |
| **Usuarios** | ❌ → ✅ **La página medía 797 px**: se podía desplazar hacia los costados y el selector de rol quedaba fuera de la pantalla |

**Causa del problema en Usuarios:**
- Las etiquetas `.sr-only` del selector usan `position: absolute`.
- El contenedor de la tabla (`overflow-x: auto`) no estaba posicionado, así que no las contenía.
- Por eso quedaban a la altura de la columna 7 (x ≈ 797) y ensanchaban toda la página.

**Arreglo:** `position: relative` en `.tabla-contenedor`. Ahora la página mide 375 px y la tabla se desplaza dentro de su caja, como el resto de las tablas del panel. Con la tabla desplazada, el selector queda entre x = 102 y x = 192.

**Cómo se probó:** con la medición en el navegador antes y después del arreglo. No hay prueba unitaria, porque es CSS.

Además se midieron las 13 secciones del panel a 375 px: todas miden 375 px.

### 5. Hora de Buenos Aires en `reporte_peliculas_vistas`

Solo lectura. La definición de la vista no se puede leer por la API, así que se la recalculó desde las 57 compras con cuatro criterios y se comparó fila por fila (8 filas: película, semana y mes).

| Criterio (compras confirmadas) | Filas distintas de la vista |
|---|---|
| Fecha de la **compra**, hora de Buenos Aires | 7 |
| Fecha de la compra, UTC | 7 |
| Fecha de la **función**, hora de Buenos Aires | **0** |
| Fecha de la función, UTC | 2 |

**Conclusiones:**
- La vista cuenta las entradas por la **fecha de la función** (cuándo se ve la película), no por la fecha de compra.
- Las semanas empiezan el lunes y el mes es YYYY-MM-01.
- Usa la **hora de Buenos Aires**.

**El caso que lo distingue** es la compra `552b25a5…`, de 1 entrada:
- La función es el 2026-11-30 a las 00:15 UTC, que en Buenos Aires es el domingo 29/11 a las 21:15.
- La vista la cuenta en la semana del **2026-11-23**: la película demo suma 5.
- Con UTC iría a la semana del 2026-11-30: la película demo sumaría 4 en la semana del 23/11 y 1 en la del 30/11.
- No hay desfase.

**Compras de hoy en hora argentina** (30/11, lunes):
- Hay 3 confirmadas: a las 06:20, 06:43 y 11:21, con 1, 1 y 2 entradas, todas de la película demo.
- No aparecen en la semana del 30/11 de la vista porque sus funciones son del 21/12 y del 29/12. Aparecen en la semana del 2026-12-21 (2) y en la del 2026-12-28 (2), que coinciden.
- `reporte_facturacion_diaria` del 2026-11-30 dice 3 compras, $28.500 y 4 entradas, y coincide.

**Para la defensa:** el dashboard muestra "Película más vista del mes" según las funciones del mes, no según las ventas del mes.

### 6. Insignia "Powered by Netlify" a 375 px (sitio publicado)

**Qué es:**
- Netlify la inyecta en el plan gratuito con el script `/.netlify/scripts/hud`.
- Es un `iframe#nl-badge-frame` fijo abajo a la derecha, de 197 × 64 px, con `z-index: 2147483645` y estilo inline `bottom: 0`.
- No está en el repositorio.

**Antes:** la insignia ocupaba x 181–362 e y 751–799. El menú inferior va de y 740 a 812, así que la insignia **tapaba "Próximamente" y "Perfil"/"Ingresar"**.

**Arreglo mínimo:** en [src/styles.scss](../src/styles.scss), solo por debajo de 768 px (donde existe el menú inferior), `#nl-badge-frame { bottom: calc(84px + env(safe-area-inset-bottom, 0px)) !important; }`. La insignia sube por encima del menú y no se oculta.

**Comprobado:**
- **En el sitio publicado, inyectando ese CSS con el navegador:** el menú queda libre (capturas `v6-insignia-antes` y `v6-insignia-despues`).
- **En el build local, con un iframe que copia el estilo inline real de Netlify:** a 375 px queda en y 664–728, sin pisar el menú (740–812). A 1280 px queda donde la pone Netlify.

**Sin probar:** el sitio publicado con este cambio, porque no se hizo push.

### 7. Aviso del sistema con el service worker

lucass estaba en Chrome visible (fuera de la pantalla), con el permiso de notificaciones dado por el navegador y el service worker controlando la página.

| Qué | Resultado |
|---|---|
| Disparador real | La asignación del rol "Prueba acciones" (verificación 3). Notificación `10c614ff-e21c-411e-a113-ece0320fcdc9` (`rol_asignado`, url `/admin`) |
| `registration.getNotifications()` | ✅ A los 3,5 s había una notificación del sistema: título "Te asignaron un rol", texto "Ahora tenés el rol "Prueba acciones": ya podés acceder…", `tag` igual al id de la notificación y `data.onActionClick.default = { operation: 'navigateLastFocusedOrOpen', url: '/admin' }` |
| Aviso dentro de la app | No apareció, como corresponde: con permiso, el aviso va solo al sistema |

**Sin probar:**
- **El click sobre la notificación del sistema.** No se puede tocar una notificación de Windows desde el protocolo de depuración. Lo que se vio es que la notificación lleva la URL correcta y la operación que el service worker de Angular usa al tocarla.
- **El botón "Activar avisos del navegador".** No apareció porque el permiso ya estaba dado.

## Datos creados en la prueba

| Dato | Id | Estado final |
|---|---|---|
| Función F (Sala 0 prueba, 29/12 20:00) | `65b5b619-ae4c-4b08-951f-1684b796a6c1` | Queda. La sala está desactivada y la función no está cancelada |
| Compra de mariae en F, A1 y A2 (12FD2B67, $19.000) | `df11b729-f772-4127-a470-251215efbbd8` | **Sigue confirmada.** Cancelarla le daría crédito a mariae; se deja registrada |
| Compra de mariae en F, A3 (0ACFE4D1) | `27169fdf-23a4-410c-a997-2f0e88a5dc6d` | Cancelada por la cliente (+$9.500 de crédito) |
| Compra de mariae en F, A3 (E8CADA4F) | `115e7e85-59e2-42df-af2b-347ab6cb8979` | Cancelada por la cliente (+$9.500 de crédito) |
| Lista de espera de marial en F | `1dcea531-be22-43b1-a8e9-34e8b2c54398`, `7d7d4533-0f61-49b3-abc2-09226c5c606d` | `vencida` |
| Lista de espera de lucass en F | `ef367e1b-6852-421f-a87a-e9bd1cd7ae80` | `cancelada` |
| Función de lucass (Sala 1, 30/12 20:00) | `3f5a58c2-8257-4d5c-b8a1-4b3f9a7b0bc5` | **Eliminada** desde el panel |
| Rol "Prueba acciones" | — | **Eliminado** desde el panel |
| Rol "Temporal 375 con nombre bastante largo" (verificación 4) | — | **Eliminado** desde el panel |
| Propuesta de marial | `1fd84c02-785d-48f8-b12d-c7b1766d0e19` | `rechazada` |
| Notificaciones | marial: 2 avisos de oferta, 2 de vencimiento y `d20e9ccf-5474-402c-9d96-839a1f98f536` (propuesta rechazada). lucass: `10c614ff-e21c-411e-a113-ece0320fcdc9` (rol asignado) | Quedan en sus campanas |
| `espera_minutos` | — | 15 → 1 → 15 (dos veces), desde el panel |
| Sala 0 prueba | — | Activada para programar F y desactivada enseguida |

**Saldos:**

| Cuenta | Crédito antes → después | Puntos antes → después |
|---|---|---|
| mariae | $88.700 → $107.700 (+$19.000 por las dos cancelaciones) | 177.700 → 196.700 |
| marial | $12.700 → sin cambios | 9.600 → sin cambios |
| lucass (`cliente`) | $0 → sin cambios | 27.300 → sin cambios |

**Limpieza por SQL, si se quiere dejar todo como antes:** borrar la función F y su compra confirmada, las tres entradas de lista de espera y la propuesta `1fd84c02…`, y restar $19.000 de crédito y los puntos a mariae. No se hizo, porque la consigna es no tocar la base.

## Capturas

Están fuera del repositorio, en la carpeta de trabajo de la prueba. Los emails están desenfocados.

| Verificación | Capturas |
|---|---|
| 1 | `v1c-checkout-cuenta-regresiva-375`, `v1c-checkout-vencido-375` |
| 2 | `v2-lucass-salio-375` |
| 3 | `v3-lucass-funcion-programada`, `v3-lucass-rechazo`, `v3-marial-campana` |
| 4 | `v4-lista-roles-375`, `v4-modal-crear-375`, `v4-modal-errores-375`, `v4-modal-editar-375`, `v4-eliminar-375`, `v4-campana-375`, `v4-usuarios-375` (antes), `v4-usuarios-selector-arreglado-375` |
| 6 | `v6-insignia-antes-375`, `v6-insignia-despues-375` |
| 7 | `v7-lucass-tras-aviso` |
