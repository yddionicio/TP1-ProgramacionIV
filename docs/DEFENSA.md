# Guía para la defensa oral de CineApp

Material de apoyo para defender el trabajo práctico de Programación IV (UTN). Sigue este orden: arquitectura, temas de la cursada, preguntas probables y números de las pruebas.

---

## 1. Arquitectura en 5 líneas

1. Es un front en **Angular 22** (componentes *standalone*, signals, sin zone.js), publicado como **PWA** en Netlify, que solo entrega archivos estáticos.
2. El navegador habla directo con **Supabase**: Auth (sesión), PostgREST (tablas y vistas), funciones PL/pgSQL (`rpc`), Realtime y Storage.
3. **No hay backend propio**: lo que haría un servidor lo hacen la base con **GRANT**, **RLS** y **funciones y triggers** que corren en una transacción.
4. El front valida para guiar al usuario, pero **la base decide** el precio, las butacas, la edad, los permisos y las cancelaciones. La clave que viaja al navegador es la pública.
5. Lo que tiene que estar "en vivo" (butacas ocupadas, notificaciones, lista de espera) llega por **Realtime**. El service worker guarda la app y los datos de lectura para usarla sin conexión.

---

## 2. Temas de la cursada: dónde están y qué decir

| Tema | Dónde (archivo:línea, verificado en la 7H) | Qué decir |
|---|---|---|
| Rutas y *lazy loading* | `app.routes.ts:10-45` (`loadChildren` para auth, movies, compra y admin; `loadComponent` para perfil, validar, `sin-conexion` y 404). Además, 13 `loadComponent` en `features/admin/admin.routes.ts`, 5 en `compra.routes.ts` y 2 en `auth.routes.ts` y en `movies.routes.ts` | "Cada área se carga recién cuando se navega a ella: el panel de administración no viaja en el bundle inicial." |
| Guards | `core/guards/auth.guard.ts:6` (`authGuard`, usado en `app.routes.ts:14`), `staff.guard.ts:8` (`staffGuard`, `app.routes.ts:33`), `solo-invitados.guard.ts:5` (`soloInvitadosGuard`, `auth.routes.ts:7` y `:12`), `permisos.guard.ts:10/29/42` (`panelGuard` en `app.routes.ts:28`, `seccionGuard` en `admin.routes.ts:8`, `primeraSeccionGuard`) y `sin-conexion.ts:9` | "Esperan a que cargue el perfil antes de decidir. Si no hay red, llevan a `/sin-conexion` sin cerrar la sesión. Igual, la seguridad real está en RLS." |
| Pipes propias | `core/pipes/precio-ars.pipe.ts:4` (`precioArs`, 15 archivos, por ejemplo `app.html:103`), `fecha-local.pipe.ts:4` (`fechaLocal`, hora de Buenos Aires, 11 archivos, por ejemplo `funciones.component.html:140`), `duracion.pipe.ts:4` (`movie-card.component.html:44`) y `fuerza-password.pipe.ts:4` (`register.component.html:127`) | "Son puras y tienen pruebas unitarias (`pipes.spec.ts`). `fechaLocal` evita que una fecha sola caiga en el día anterior por la diferencia horaria." |
| Directivas propias | `core/directives/solo-rol.directive.ts:5` (estructural, `*appSoloRol`, `app.html:189`), `img-fallback.directive.ts:4` (`img[appImgFallback]`, 5 archivos) y `alternar-password.directive.ts:4` (`button[appAlternarPassword]`, login y registro) | "`*appSoloRol` muestra u oculta según el rol y reacciona al signal del usuario. `appImgFallback` reemplaza los pósters rotos." |
| `@Input` / `@Output` | Con decoradores: `features/movies/components/movie-card/movie-card.component.ts:18` (`@Input({ required: true }) pelicula`), `:22` (`@Input() alertaActivada`) y `:24` (`@Output() avisarme`). Con signals: `core/componentes/dialogo-confirmacion/dialogo-confirmacion.component.ts:28-37` (`input.required`, `input` y `output`), `estado-sin-conexion.component.ts:18`, `mis-entradas.component.ts:42` y `review-list.component.ts:22`. En total, 17 archivos | "Las dos formas: los decoradores clásicos y las funciones `input()`/`output()` basadas en signals." |
| Validadores propios | `core/utils/validadores.ts:5` (`passwordPoliticaValidador`), `:27` (`fechaNacimientoValidador`) y `:46` (`contrasenasCoincidentesValidador`, cruzado), usados en `features/auth/register/register.component.ts:14-17`. `core/utils/propuestas.ts:31` (`largoRecortado`), usado en `mis-propuestas.component.ts:45-47` | "Los validadores son funciones puras: se prueban sin cargar el componente." |
| Servicios e inyección | `core/services/*.service.ts`: uno por dominio, con `inject()`. `estado-compra.service.ts` comparte la compra entre el mapa, el candy y el checkout | "Los componentes no hablan con Supabase directamente: lo hacen a través de los servicios." |
| Signals y zoneless | `signal`, `computed`, `input` y `output` en todos los componentes. Ejemplo: `checkout.component.ts` con `totales = computed(...)` sobre `core/utils/precios.ts` | "Sin zone.js, la vista se actualiza donde cambió un signal." |
| Realtime (3 canales) | `core/services/butacas.service.ts:81-91` (canal `entradas-<función>`: INSERT, DELETE y UPDATE de `entradas`), `notificaciones.service.ts:96-99` (canal `notificaciones-<usuario>`: INSERT de `notificaciones` filtrado por `usuario_id`) y `lista-espera.service.ts:51-52` (canal `lista-espera-<usuario>`: todos los eventos de `lista_espera` filtrados por `usuario_id`) | "El mapa se entera de cada venta o cancelación. La campana y Mis esperas reciben solo los cambios del usuario." |
| Auth | `core/services/auth.service.ts` | "Supabase Auth maneja la sesión. El perfil y el rol se leen de `usuarios`." |
| Storage | `core/services/admin.service.ts:289` (`storage.from('posters')`, subida) y `:297` (`getPublicUrl`), dentro de `guardarPelicula` (`:301`) | "Los pósters se suben desde el panel y se sirven por URL pública." |
| Service worker y sin conexión | `ngsw-config.json` (`app` con prefetch, `assets` lazy, `posters-supabase` performance 7 d, catálogo y horarios freshness 1 h), `app.config.ts:10` (`provideServiceWorker`), pantalla `features/sin-conexion/sin-conexion.component.ts` (ruta en `app.routes.ts:39-40`) y componente `core/componentes/estado-sin-conexion/` | "Se verificó en el sitio publicado: es instalable sin errores, carga la cartelera guardada sin red y muestra "Sin conexión" con Reintentar donde no hay datos. `ngsw.json` y `ngsw-worker.js` van con `no-cache`." |
| Pruebas unitarias | `core/pipes/pipes.spec.ts` y `core/utils/*.spec.ts` | "Son 128 pruebas de lógica pura en 15 archivos. Ninguna consulta la base." |
| Accesibilidad | `core/componentes/dialogo-confirmacion/`, las regiones `aria-live` y el `aria-label` de cada butaca | "Lighthouse da 100 en accesibilidad en las pantallas medidas, y axe-core 0 violaciones en las nuevas." |

---

## 3. Preguntas probables

**1. ¿Cómo reemplazan el backend si la cátedra lo prohíbe?**
Con la base. Los **GRANT** dicen qué puede tocar cada rol de Postgres (`anon`, `authenticated`). Las políticas **RLS** dicen qué filas, por ejemplo cada cliente sus compras y solo el administrador el catálogo (`es_admin()`). Las **funciones PL/pgSQL y triggers** hacen las operaciones sensibles en una transacción: `confirmar_compra`, `cancelar_compra`, `cancelar_funcion`, `validar_qr` y la lista de espera.

**2. Si el front tiene la clave de Supabase, ¿no puede cualquiera hacer cualquier cosa?**
No. Es la clave **pública** (*publishable*), hecha para el navegador. Sola no da permisos: los da RLS según el usuario de la sesión. La `service_role` nunca está en el front, y lo revisé en el código y en el sitio publicado.

**3. ¿Cómo evitan vender dos veces la misma butaca?**
Con un **candado por función**: un bloqueo transaccional en la base (`pg_advisory_xact_lock` sobre el id de la función) que usan `confirmar_compra`, `cancelar_funcion` y `procesar_lista_espera`. Así, dos compras o una cancelación sobre la misma función nunca se pisan: si dos personas confirman a la vez, la segunda espera y ve la butaca vendida. Antes de llamar a la RPC, el checkout también revalida, para dar un mensaje claro y volver al mapa.

**4. ¿Elegir una butaca la reserva?**
No. Se bloquea **al confirmar**: así no quedan butacas trabadas por carritos abandonados. El mapa muestra en vivo las que se venden y quita de la selección la que otro compró. La excepción es la lista de espera: ahí la base sí reserva las butacas liberadas, unos minutos, para la primera persona.

**5. ¿Cómo funciona Realtime en el mapa?**
Hay un canal sobre la tabla `entradas` (INSERT, UPDATE y DELETE). Cada evento dispara, con un *debounce* de 300 ms, una nueva llamada a `butacas_ocupadas`, que no expone datos de otras compras. De respaldo, refresca cada 30 s y al volver a la pestaña. Si el canal se cae, muestra "Reconectando".

**6. ¿Por qué un invitado puede comprar, pero solo películas sin restricción de edad?**
Para no obligar a registrarse en una compra simple. La edad se controla con la fecha de nacimiento del perfil, así que para +13 y +18 hace falta sesión, y la base lo valida igual en `confirmar_compra`.

**7. ¿Cómo ve un invitado su compra si no tiene cuenta?**
Con `obtener_comprobante_invitado`, que solo responde si la compra no tiene usuario. El invitado no puede leer la tabla `compras`.

**8. ¿Cómo funciona la cancelación del cliente?**
Hasta 2 horas antes, con `cancelar_compra`: el total vuelve como **crédito** (no dinero), se revierten los puntos ganados y la compra queda `cancelada` con `cancelada_por = 'cliente'`. Las butacas se liberan en el mapa de todos por Realtime.

**9. ¿Y si el cine cancela una función completa?**
`cancelar_funcion` corre en **una sola transacción**, con el mismo candado que la compra:
- cancela todas las compras con `cancelada_por = 'cine'`;
- devuelve `total + credito_usado`;
- revierte los puntos acumulados y devuelve los canjeados;
- acredita a cada cuenta y la notifica;
- libera las butacas.

O pasa todo, o no cambia nada. Lo probé con datos reales: los créditos y los puntos dieron exactos.

**10. ¿Por qué no crearon un estado nuevo para las cancelaciones del cine?**
Porque las listas, los reportes y el validador del QR ya entienden `'cancelada'`. Con `cancelada_por` se distingue quién canceló sin tocar todo lo demás.

**11. ¿Qué pasa con los invitados de una función cancelada?**
No tienen cuenta donde acreditar ni dejaron un contacto. La RPC devuelve sus compras con el código y el total, y el panel arma la tabla para **reintegrar en boletería**. El invitado que abre su comprobante ve el aviso y el código, sin QR.

**12. ¿Por qué las notificaciones son dentro de la app y no push?**
Un push con la app cerrada necesita un servidor que firme y envíe el mensaje (claves VAPID y, por ejemplo, una Edge Function), y eso sería un backend propio, que no se permite. Entonces la base crea la fila en `notificaciones` y la app la recibe en vivo por Realtime. Si el usuario lo permite, también llega un aviso del navegador con `showNotification` del service worker. Lo pendiente se ve al abrir la app.

**13. ¿Por qué `showNotification` y no `new Notification()`?**
Porque `new Notification()` falla en Chrome para Android. Además, el permiso se pide solo con un botón, nunca al cargar la página.

**14. ¿Cómo funciona la lista de espera?**
Solo con cuenta y solo si la función está agotada (`cupo_funciones` da 0). Cada persona pide de 1 a 6 butacas. Cuando se libera una butaca, la base la **reserva** para la primera persona de la lista (lo que sobra pasa a la siguiente) por `espera_minutos` minutos y le avisa. Para los demás la butaca se ve ocupada, y para el dueño, preseleccionada en el mapa. Si no compra, vence y pasa a la siguiente.

**15. ¿Quién vence las ofertas si nadie tiene la app abierta?**
Una **tarea de la base** que corre cada minuto. Además, `mis_listas_espera` y el mapa (`procesar_lista_espera`) las procesan al abrirse, como respaldo. El front solo muestra la cuenta regresiva.

**16. ¿Por qué reservar las butacas y no solo avisar?**
Porque si solo avisamos, otra persona puede comprarlas mientras el avisado llega a la app. La reserva le garantiza esos minutos.

**17. ¿Qué pasa con la lista si el cine cancela la función?**
Se cierra, y cada persona recibe un aviso (`lista_espera_cerrada`). Si alguien había comprado con su oferta, su entrada en la lista queda `comprada` como historial, y la cancelación se ve en la compra.

**18. ¿Cómo validan el QR?**
Con `validar_qr`. Vale desde 2 horas antes del inicio hasta el fin de la función, una vez para el ingreso y otra para el candy. El empleado usa la cámara o el código manual, y la pantalla anuncia el resultado a los lectores de pantalla.

**19. ¿Cómo cuidan los permisos en el front?**
Con guards, la directiva `*appSoloRol` y el menú. Pero eso es comodidad: si alguien se saltea el front, RLS y las funciones lo frenan.

**20. ¿Qué pasa sin conexión?**
- Se ven la cartelera, el detalle, los horarios y las reseñas guardados en la última hora, con un aviso de que pueden estar desactualizados.
- Comprar, validar y el panel quedan deshabilitados con una explicación.
- Abrir la app sin red no cierra la sesión.

**21. ¿Por qué Angular zoneless y signals?**
Porque la vista se actualiza solo donde cambió un signal, sin que zone.js intercepte todo. Los `computed` (por ejemplo, los totales del checkout) se recalculan solos y el código queda explícito.

**22. ¿Cómo manejan las horas?**
La base guarda en UTC y la app muestra y agrupa en `America/Argentina/Buenos_Aires`. Encontramos y corregimos un error real: una función de las 21:15 aparecía en el día siguiente.

**23. ¿Qué probaron y cómo?**
- 93 pruebas unitarias de lógica pura.
- Pruebas manuales de punta a punta con el build de producción y la base real, con varias cuentas a la vez: compra simultánea, cancelaciones, lista de espera, sin conexión y validación.
- Lighthouse y axe-core.
- El detalle está en `docs/PRUEBA_CANCELACION.md` y `docs/PRUEBA_LISTA_ESPERA.md`.

**24. ¿Qué limitaciones tiene?**
- El pago es simulado.
- No hay push con la app cerrada.
- Los roles personalizados no separan ver de gestionar dentro de una sección, y Usuarios y Roles son solo del administrador.
- El rendimiento móvil es bajo (entre 33 y 55 en Lighthouse) por la fuente de íconos y el JavaScript inicial.
- Los invitados de una función cancelada se reintegran a mano.
- Algunas pantallas del panel sin red muestran estados vacíos en lugar de "sin conexión".

**25. ¿Qué mejorarías con más tiempo?**
- Cargar solo los íconos usados (o SVG) para mejorar el rendimiento.
- Permisos más finos (solo ver o también gestionar) dentro de cada sección.
- Pedir un contacto opcional al invitado para avisarle.
- Pruebas automáticas de integración contra una base de prueba.
- Si se permitiera un backend mínimo, push real.

---

### Preguntas sobre los roles personalizados

**26. ¿Cómo funcionan los roles personalizados?**
Los tres roles principales no cambian. Un rol personalizado es un conjunto de permisos por sección del panel (reportes, películas, salas, funciones, candy, cupones, recompensas, log y propuestas) que el administrador crea y asigna a un usuario. `mis_permisos()` devuelve los permisos de quien tiene sesión, y el front arma el menú y los guards con eso.

**27. ¿Por qué la asignación está en una tabla aparte y no en `usuarios.rol`?**
Para evitar la escalada de privilegios. Si el permiso estuviera en una columna que el usuario puede actualizar, alguien podría dárselo a sí mismo. `usuario_rol_personalizado` no admite escritura directa: solo la escribe el administrador con `asignar_rol_personalizado`.

**28. ¿Alcanza con esconder el menú?**
No. Esconder el menú y proteger las rutas es la parte de comodidad. Las políticas RLS nuevas dan acceso solo a las tablas de la sección permitida, y las funciones (programar, cancelar o resolver propuestas) aceptan el permiso de su sección. Esas políticas son adicionales: no reemplazan las del administrador. Si alguien consulta otra cosa, la base responde 42501 y el panel muestra "tu usuario no tiene permiso".

**29. ¿Por qué no separaron "ver" de "gestionar"?**
Por simplicidad: un permiso por sección se entiende y se asigna fácil. Es una mejora posible si hiciera falta.

### Preguntas sobre las verificaciones finales

**30. ¿Qué pasa si se vence la oferta mientras el usuario está en el checkout?**
El checkout muestra la cuenta regresiva de la oferta. Al llegar a cero, cambia a "Se venció tu tiempo". No bloquea el botón, porque la butaca puede seguir libre. Si otra persona se la llevó, `confirmar_compra` lo rechaza con el candado por función y se muestra el mismo aviso. La base vence la oferta con su tarea de cada minuto, aunque el usuario cierre la app.

**31. ¿Los reportes respetan la hora argentina?**
Sí, y se verificó con datos reales. Se recalculó `reporte_peliculas_vistas` desde las compras: coincide fila por fila contando por **fecha de la función** en hora de Buenos Aires, y no coincide con UTC. El caso que lo distingue es una función del domingo a las 21:15, que en UTC ya es lunes; la vista la cuenta en la semana del domingo. Ojo: "más vista" es por la fecha en que se ve la película, no por la fecha de compra.

**32. ¿Cómo sabemos que el aviso del sistema abre la página correcta?**
Con permiso y la app abierta, el service worker muestra la notificación con `data.onActionClick = { operation: "navigateLastFocusedOrOpen", url }`. Es lo que el service worker de Angular usa al tocarla: enfoca la pestaña o abre una nueva en esa URL. Se vio la notificación real con `/admin`. El click sobre la notificación de Windows no se puede automatizar, así que no está probado.

**33. ¿Qué pasa si el formulario deja vacío un dato que la base exige?**
La base lo rechaza con 23502 (not-null), y ese error ya no se muestra crudo: el panel dice "falta completar un dato obligatorio (columna)". Pero la idea es que no llegue a la base. La auditoría de los ABM encontró dos casos y los dos se arreglaron en el front, con pruebas unitarias. El producto exige categoría: no existe la opción "Sin categoría" y, si no hay categorías, el formulario lleva a crear una. La película manda siempre `dias_preventa` (7 si no tiene preventa), y la preventa se define por el precio.

**34. ¿Cómo se reubica al cliente cuando se cancela una función y por qué así?**
La base (`cancelar_funcion`) cancela todas las compras y acredita en la cuenta lo pagado más el crédito usado. Después manda un aviso que trae `compra_id`. Tocar el aviso abre `/compra/reubicar/:compraId`, que lista las **otras** funciones futuras y no canceladas de la misma película con **butacas libres >= las de la compra cancelada** (`cupo_funciones`), de la más cercana a la cancelada a la más lejana. Al elegir una, se va al mapa con el cartel "Reubicación: usá tu crédito" y el checkout activa el crédito solo: si la compra nueva cuesta más, la diferencia se paga normal. Si no hay funciones, dice "No hay otras funciones: tu crédito queda en tu cuenta". **Por qué así:** el dinero ya está seguro en la base antes de que el cliente haga nada, y la reubicación es una compra normal que pasa por `confirmar_compra`, con su candado por función y sus validaciones. Por eso no hizo falta tocar la base. Además, el cliente elige butacas y horario, en vez de que el sistema lo mueva a ciegas. Los invitados no tienen cuenta donde acreditar, así que su reintegro es manual en boletería. En la prueba real apareció un error: el saldo en pantalla quedaba viejo. Por eso la oferta y el checkout vuelven a leer el perfil.

**35. ¿Cómo muestran que una función se está llenando y qué pasa si se agota?**
Con 1 a 5 butacas libres (`cupo_funciones`), la selección y el mapa dicen "¡Quedan N butacas!". Con 0, aparece "AGOTADA" y el botón "Anotarme en la lista de espera" (el mapa muestra "Función agotada" con el mismo enlace). Para la demo se pone `espera_minutos` en 1 desde Panel → Cupones y Config: la oferta llega en vivo y la base la vence sola en unos 60 s. Receta en `docs/DEMO_LISTA_ESPERA.md`.

**36. ¿Tienen push real?**
No con la app cerrada. Las notificaciones llegan por Supabase Realtime a la campana y, con permiso, como aviso del sistema que muestra el service worker (`showNotification`). Si la app está cerrada, quedan guardadas y se ven al abrirla. El push real necesita claves VAPID, `SwPush`, una tabla de suscripciones y una Edge Function que envíe el push. Detalle y mapa de archivos en `docs/MAPA_DEFENSA.md`.

---

## 4. Números reales de las pruebas

| Qué | Resultado |
|---|---|
| Pruebas unitarias | **128 en 15 archivos**, todas pasan (`npm test -- --watch=false`) |
| Auditoría de ABM (prueba real) | 9 ABM probados desde el panel con datos mínimos (alta, edición y baja). Dos desajustes con la base, corregidos en el front: `categoria_id` del producto y `dias_preventa` de la película (los dos, 23502). Todos los datos de prueba se borraron desde el panel |
| Verificaciones 7F (prueba real) | 7 verificaciones. Dos arreglos de front: el aviso de vencimiento en el checkout y la tabla de Usuarios, que ensanchaba la página a 797 px en el celular. Un arreglo de CSS: la insignia de Netlify tapaba el menú inferior. La vista de películas vistas usa la hora de Buenos Aires (0 diferencias recalculándola). Aviso del sistema en 3,5 s con la URL correcta |
| Roles personalizados (prueba real) | 2 roles creados, ampliados, reasignados y eliminados desde el panel. Aviso en vivo, menú y redirecciones correctas, y los mismos números de Reportes que el administrador. El cliente quedó como estaba |
| Cancelación de una función (prueba real) | 10 verificaciones, todas OK. 3 compras (con cuenta, con crédito usado y de invitado), $60.200 devueltos ($50.700 a cuentas y $9.500 de reintegro) y avisos en vivo en unos 2,3 s |
| Reubicación (prueba real) | 4 cancelaciones de funciones de prueba con compras de 2 cuentas. Oferta ordenada por cercanía y filtrada por cupo (una sala de 3 butacas entra con 2 y luego con 1). Reubicación con crédito total (5.400, paga /usr/bin/bash) y con diferencia (9.000 de crédito, paga .400). Saldo exacto en la base |
| Demo de la lista de espera (7J, prueba real) | `espera_minutos` = 1 desde el panel: avisos de 3 y 1 libres, agotada con "Anotarme", oferta en vivo en 0,2 s con 60 s de ventana y vencimiento real a los 66 s. La configuración volvió a 15 |
| Lista de espera (prueba real) | Sala de 3 butacas: Agotada, 2 personas en la lista, oferta en vivo en unos 2,5 s, compra con la oferta, vencimiento a 1 minuto, rechazo que pasa a la siguiente persona y cierre al cancelar la función. Todo OK |
| Regresión de `confirmar_compra` | Compra de invitado, de cliente con candy y cancelación: OK |
| Lighthouse móvil | Accesibilidad 100, buenas prácticas 96 a 100 y SEO 100 en la cartelera y el login. Rendimiento entre 33 y 55 |
| Accesibilidad de las pantallas nuevas | axe-core: 0 violaciones en 5 estados. Lighthouse: 100 en accesibilidad y 100 en buenas prácticas en 4 rutas |
| Sitio publicado | Enlaces directos, 404 propia, service worker, manifest, íconos, instalación sin errores y solo la clave pública en el código |
