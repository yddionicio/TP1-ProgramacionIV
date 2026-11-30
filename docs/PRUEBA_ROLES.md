# Prueba de punta a punta: roles personalizados

**Fecha:** 30/11/2026. **Rama:** `fase-7e-roles`.

**Entorno:** build de producción servido de forma estática, contra la base real. No se simuló ninguna llamada a la base.

**Cuentas:** el administrador (tomasd) y un cliente (lucass), que son cuentas autorizadas. No se creó ningún usuario.

**Antes de empezar:** `mis_permisos()` con el administrador devolvía los 10 permisos, del `reportes` al `usuarios`. Con lucass devolvía `[]`.

## Resultados

| Paso | Resultado |
|---|---|
| lucass sin rol | ✅ No ve el enlace "Panel". `/admin` lo lleva a la cartelera con el aviso "No tenés permisos para entrar al panel de administración." |
| Validación del formulario | ✅ Vacío: "Escribí el nombre del rol." y "Elegí al menos un permiso." |
| Crear "Solo reportes" (Reportes) | ✅ "Creamos el rol "Solo reportes"." La tarjeta muestra la descripción, "0 usuarios" y la etiqueta Reportes |
| Nombre repetido | ✅ "No se pudo guardar el rol: Ya existe un rol con ese nombre" (el modal queda abierto) |
| Asignar a lucass desde Usuarios | ✅ "Lucas Suarez ahora tiene el rol "Solo reportes". Le avisamos." La tabla muestra la etiqueta "Solo reportes" |
| Aviso en vivo a lucass | ✅ Llegó en unos 5,7 s: "Te asignaron un rol: Ahora tenés el rol "Solo reportes"…", con el ícono `admin_panel_settings`. El click lleva a `/admin` → `/admin/dashboard` |
| Menú del panel de lucass | ✅ Solo **Dashboard** y **Reportes** |
| Login de lucass ya con el rol | ✅ Va directo a `/admin/dashboard` |
| Reportes | ✅ Los mismos números que ve el administrador: "RECAUDACIÓN TOTAL $ 271.100 · ENTRADAS EMITIDAS 42 · ÓRDENES 40 · TICKET PROMEDIO $ 6.777,50" |
| Abrir otras secciones por URL | ✅ `/admin/peliculas`, `/admin/usuarios`, `/admin/roles` y `/admin/funciones` llevan a `/admin/dashboard` con el aviso "No tenés permiso para esa sección del panel.", sin errores |
| Ampliar el rol con Funciones (recargando la página de lucass) | ✅ El menú pasa a Dashboard, **Funciones** y Reportes. La lista de funciones muestra 25 filas con la columna "EN ESPERA". `/admin/peliculas` sigue redirigiendo |
| Rol "Moderación" (Propuestas y Log) en lugar del primero | ✅ `/admin` lleva a `/admin/propuestas`, y el menú muestra **Propuestas** y **Log de Actividad**. Propuestas muestra los autores ("Maria Elena", "Maria Lopez") y el log los nombres ("tomas diaco"). `/admin/funciones` lleva a Propuestas |
| Eliminar los roles | ✅ El diálogo de "Moderación" dice "1 usuario lo perderá…", y el de "Solo reportes", "Ningún usuario lo tiene asignado". En la base no quedan roles ni asignaciones |
| lucass después | ✅ `/admin` lo lleva a la cartelera con el aviso, sin el enlace "Panel". `mis_permisos()` devuelve `[]`. El rol sigue siendo `cliente`, con el mismo crédito ($0) y los mismos puntos (27.300) |

No se ejecutó ninguna acción de negocio con los roles: no se programaron ni cancelaron funciones y no se aceptaron propuestas.

En la consola, el único error fue el del administrador al probar el nombre repetido ("Error al guardar el rol"), que es lo esperado.

## Observación (no reproducida)

En la corrida completa, con "Moderación" asignado, una vez `/admin/reportes` quedó en `/admin/reportes` en lugar de redirigir.

Se intentó reproducir dos veces y no volvió a pasar:
- Con un rol solo de Log y sesión nueva, `/admin/reportes`, `/admin/dashboard` y `/admin/peliculas` redirigen a `/admin/log`.
- Con la misma secuencia de la prueba (lucass con un rol de Reportes y la sesión abierta, después cambiado a Propuestas + Log), `/admin/reportes` (dos veces), `/admin/dashboard` y `/admin/funciones` redirigen a `/admin/propuestas`.

En ningún caso hubo errores en la consola. Esto se suma a que la base solo le devuelve datos a quien tiene el permiso.

**Revisión del guard (después de la prueba).** `seccionGuard` no se evalúa antes de que estén los permisos:
- Hace `await permisos.esperar()`, que espera el perfil y vuelve a pedir `mis_permisos()` en cada navegación.
- Decide con el resultado de su propia llamada, no con un valor guardado, así que un cambio de rol o una recarga no lo hacen decidir con permisos viejos.

En la corrida que falló apareció el aviso "No tenés permiso para esa sección del panel." Ese aviso solo lo muestra el guard cuando deniega, y era una recarga completa, así que no venía de la página anterior: el guard **denegó** correctamente.

La explicación más probable es de la prueba, no del guard: el script lee la URL a los 4 segundos, y la navegación de la redirección (que vuelve a correr `panelGuard` y `seccionGuard`, con llamadas a la base una tras otra) todavía no había terminado.

No se cambió el código. Una mejora posible es reusar la carga de permisos en curso entre los dos guards de una misma navegación, para que la redirección sea más rápida.

## Datos que quedaron

- **Roles:** se crearon y se eliminaron todos desde el panel: "Solo reportes" y "Moderación", más los temporales de la reproducción ("Prueba log", "R1 reportes" y "R2 moderacion"). No queda ningún rol ni asignación.
- **lucass:** sin cambios (`cliente`, $0, 27.300 puntos).
- **Notificaciones `rol_asignado` de lucass:** quedaron 5. Dos son de la prueba principal (`a88ee9c4-c1f8-4f89-9f1a-12567569b433` y `16cc5786-0dce-4c36-b1b3-a6d946d8426d`) y tres de las reproducciones (`c827f7c7-d3c0-4114-a320-a7b9078eb52b`, `74a57530-6cce-4873-9ec2-ec7056fcbbc7` y `3ed8b7db-3078-4ef2-ad7e-be40bcae4d3c`).
- **Log de actividad:** registros `crear_rol`, `editar_rol`, `asignar_rol_personalizado` y los de eliminación.
