# Guion de la demostración de CineApp (5 a 8 minutos)

Orden fijo, pensado para que cada paso pase dentro de la ventana horaria que exige la base:

- La compra y la validación del QR van **antes** de que empiece la función.
- La reseña va **después** del inicio, porque solo puede reseñar quien ya la vio.

> No se muestran cuentas ni contraseñas en pantalla. Iniciá las sesiones antes de compartir pantalla.

## Tiempos

| Recorrido | Pasos | Tiempo aproximado |
|---|---|---|
| **Principal** | 1, 2, 3, 4, 5, 6 y 8 | ~7 min 30 s |
| Opcionales, si sobra tiempo o lo pide el profesor | 7 (propuestas, ~45 s), 9 (lista de espera, ~1 min), 10 (roles personalizados, ~1 min) y el cierre (~30 s) | — |

El paso 1 se hace unos 15 minutos antes y no cuenta en el tiempo de la exposición (solo se muestra el resultado).

---

## Preparación (antes de compartir pantalla)

| Ventana | Sesión | Para qué |
|---|---|---|
| A (navegador principal) | Administrador | Programar la función, mostrar el log. |
| B (otro perfil o ventana privada) | Cliente adulto | Comprar, ver Mis entradas y Mis películas, reseñar, cancelar. |
| C (celular o tercera ventana) | Empleado | Validar el QR en `/empleado`. |
| D (otro navegador) | Sin sesión o cualquier cliente | Ver el mapa de butacas en vivo mientras B compra o cancela. |

Dejá listo de antemano:

- **Una compra de B para una función de otro día** (no la de la demo). Se usa en el paso 5 para cancelar: la cancelación solo se permite hasta 2 horas antes de la función.
- **Un cupón activo** (panel → Cupones) **o puntos suficientes** en el cliente B para una recompensa.
- En D, la pestaña del **mapa de butacas de la función del paso 5** abierta, para mostrar cómo se liberan las butacas.
- Que el cliente B **no tenga una propuesta pendiente** (paso 7): si la tiene, el formulario aparece deshabilitado.
- **Una función futura de la película demo para otro día** con una compra del cliente B (paso 8): la que se cancela en vivo.

---

## 1. Programar la función de la demo (15 minutos antes, ~1 min)

**Hora:** unos 15 minutos antes de la demo. La función tiene que empezar **entre 10 y 15 minutos después** de programarla.

**Qué hacer (A, administrador):**

1. Ir a Panel → Funciones → Programar.
2. Elegir la película demo de 2 minutos, una sala activa y una hora de inicio entre 10 y 15 minutos después.
3. Guardar y mostrar la función en el listado (filtros y paginación).

**Qué decir:**
- "Programo una función de la película demo, de 2 minutos, para que empiece en unos minutos. Así podemos ver el ciclo completo: compra, ingreso al cine y reseña."
- "La programación la hace una función de la base (`programar_funciones`) y un trigger impide usar salas desactivadas. El navegador no puede saltearlo."
- "A este panel solo entra el administrador: lo protege un guard en la ruta y, sobre todo, las políticas de la base."

**Temas de la cursada:** rutas con *lazy loading* (`/admin`), guards (`panelGuard` y `seccionGuard`), formularios, funciones de base vía `rpc`.

---

## 2. Comprar con el cliente (antes del inicio, ~2 min)

**Qué hacer (B, cliente; D, mapa en vivo):**

1. Cartelera → película demo → **Comprar entradas** → elegir la función recién programada.
2. **Mapa en vivo:** abrir el mismo mapa en D. Elegir butacas en B, comprarlas, y mostrar que en D pasan a ocupadas sin recargar.
3. Agregar un **combo** del candy (sirve para el paso 3).
4. En el checkout, aplicar el **cupón** o canjear **puntos**. Mostrar cómo bajan los descuentos y el total.
5. **Confirmar y pagar** (pago simulado). En la confirmación se ven el **QR**, el código manual y el detalle con el contenido del combo.
6. **Descargar el PDF** de la entrada.

**Qué decir:**
- "Elegir una butaca no la reserva: se bloquea recién al confirmar. Si otra persona la compra antes, el mapa me la quita y me avisa."
- "El total que ven es informativo. El que vale lo calcula la base en una sola transacción (`confirmar_compra`): revalida las butacas, aplica el recargo VIP, el cupón, los puntos y el crédito, y controla la edad."
- "El mapa se actualiza con Supabase Realtime: cada venta dispara una nueva consulta de butacas ocupadas."
- "Los combos no incluyen entrada: son productos del candy a precio fijo."

**Temas de la cursada:** Realtime, signals y `computed` para los totales, servicios compartidos (estado de la compra entre pantallas), pipes propios (`precioArs`, `fechaLocal`), Auth.

---

## 3. Validar el QR con el empleado (antes del inicio, ~1 min)

**Qué hacer (C, empleado en `/empleado`):**

1. Modo **Ingreso:** escanear el QR (o tipear el código manual). Resultado: **"Entrada válida"**, con película, sala y butacas.
2. Escanear el mismo QR otra vez. Resultado: **"Entrada ya usada"**.
3. Pasar a modo **Candy:** escanear el mismo QR. Resultado: **"Entrega autorizada"**, con el combo y su contenido (por ejemplo "Combo Pareja ×1 · 2× Gaseosa chica + 1× Pochoclo grande").

**Qué decir:**
- "El QR se puede validar desde 2 horas antes del inicio hasta el fin de la función. Fuera de esa ventana la base responde 'fuera de horario'."
- "El mismo QR sirve una vez para entrar y una vez para retirar el candy. El control de uso único está en la base (`validar_qr`), no en el celular del empleado."
- "La pantalla anuncia el resultado a los lectores de pantalla y deja el foco en 'Escanear siguiente'."

**Temas de la cursada:** guards por rol (`staffGuard`), directiva estructural `*appSoloRol` (el menú muestra "Validar entradas" solo al personal), accesibilidad (`aria-live`).

---

## 4. Mis películas y la reseña (2 minutos después del inicio, ~1 min)

**Hora:** cuando ya pasaron 2 minutos desde el inicio de la función.

**Qué hacer (B, cliente):**

1. Perfil → **Mis películas**: aparece la película demo como vista.
2. Ir al detalle de la película → **Dejá tu opinión** → estrellas y comentario → **Publicar**.
3. Mostrar la reseña en la lista y el promedio actualizado.

**Qué decir:**
- "Solo puede reseñar quien tiene una compra confirmada de una función que ya empezó. Lo valida la política de la tabla `resenas`: si alguien lo intenta antes, la base lo rechaza y el front muestra un mensaje claro."
- "Las reseñas se leen desde una vista pública que muestra solo el nombre y la inicial del autor."

**Temas de la cursada:** formularios reactivos con validadores (puntuación de 1 a 5 y máximo de 300 caracteres), RLS, vistas.

---

## 5. Cancelación con crédito (con otra compra, ~1 min)

Usá la **compra preparada para una función de otro día**. La de la demo ya empezó y no se puede cancelar.

**Qué hacer:**

1. En D, dejar a la vista el **mapa de butacas** de esa otra función, con las butacas de la compra en ocupadas.
2. En B: Perfil → **Mis entradas** → esa compra → **Cancelar** → confirmar en el diálogo.
3. Mostrar el **crédito** acreditado en el perfil.
4. Volver a D: las butacas se **liberan en vivo**, sin recargar.

**Qué decir:**
- "Se puede cancelar hasta 2 horas antes. No se devuelve dinero: el total vuelve como crédito en la cuenta, que se usa en la próxima compra."
- "La cancelación es otra función de la base (`cancelar_compra`). Al terminar, el mapa de todos se entera por Realtime."
- "Para confirmar no uso `confirm()` del navegador: es un diálogo propio, accesible, que atrapa el foco."

**Temas de la cursada:** Realtime, servicios, componentes reutilizables (diálogo de confirmación), signals.

---

## 6. El log del panel (~30 s)

**Qué hacer (A, administrador):** Panel → **Log**. Filtrar por entidad o acción y mostrar en orden la programación de la función, la compra, la validación y la cancelación.

**Qué decir:**
- "Todo lo que hicimos quedó registrado: quién, qué y cuándo. Los filtros salen de los valores reales del log."
- "No hay un servidor propio: Netlify solo entrega archivos estáticos. Toda la lógica que no puede quedar en el navegador vive en la base, con permisos, políticas por fila y funciones."

**Temas de la cursada:** arquitectura sin backend propio (GRANT + RLS + funciones), paginación y filtros.

---

## 7. Propuesta de película y notificación en vivo (opcional, ~45 s)

**Qué hacer:**

1. B (cliente): Perfil → **Mis propuestas** → completar título, descripción y motivo → **Enviar propuesta**. El formulario queda deshabilitado: solo se permite una pendiente.
2. A (administrador): Panel → **Propuestas** → **Aceptar**. Se abre Crear película con el nombre y la sinopsis cargados. Cerrar sin guardar (o guardar, si se quiere mostrar el vínculo).
3. Volver a B, sin recargar: la **campana** muestra 1 sin leer. Abrirla y tocar el aviso, que lleva a Mis propuestas con la propuesta "Aceptada".

**Qué decir:**
- "Los clientes proponen películas y el cine decide. La regla de una sola propuesta pendiente la impone la base con un índice único."
- "El aviso lo crea la base al resolver la propuesta y llega en vivo por Realtime a la campana. Si el usuario lo permite, también como notificación del navegador mediante el service worker."
- "No hay push con la app cerrada: eso necesitaría un servidor que firme y envíe el push, y la cátedra no permite backend propio."

**Temas de la cursada:** formularios reactivos con validadores propios, Realtime, PWA (service worker), rutas con *state* de navegación, RLS.

---

## 8. El cine cancela una función completa (~1 min)

Usá una función **futura de la película demo** (programada de antemano para otro día) con al menos una compra del cliente B. No uses la función del paso 1.

**Qué hacer:**

1. A (administrador): Panel → **Funciones** → en esa función, **Cancelar función**. Mostrar el resumen (compras, crédito a acreditar y reintegro de invitados), escribir el motivo, marcar "Entiendo que es irreversible" y confirmar.
2. Mostrar el resultado: compras canceladas, crédito acreditado, usuarios notificados y la tabla de invitados a reintegrar en boletería. En la lista, la función queda con la insignia "Cancelada" y sin acciones.
3. B (cliente), sin recargar: la **campana** muestra el aviso "función cancelada". Tocarlo → Mis entradas: la compra aparece "Cancelada por el cine", con el motivo y el crédito. **Reubicarme** lleva a las otras funciones de la película con el aviso del crédito disponible.

**Qué decir:**
- "La cancelación es atómica: una sola función de la base cancela todas las compras, acredita el crédito y crea los avisos. Si algo falla, no cambia nada."
- "No inventamos un estado nuevo: es la misma 'cancelada' de siempre, con `cancelada_por = 'cine'`. Así las listas, los reportes y el validador del QR siguen funcionando sin cambios."
- "Los invitados no tienen cuenta ni contacto: el panel lista sus compras para reintegrarlas en boletería, y su comprobante muestra el código para presentar."

**Temas de la cursada:** funciones PL/pgSQL y transacciones, RLS, Realtime (aviso en vivo), rutas con parámetros (`?reubicar=1`).

---

## 9. Lista de espera (opcional, ~1 min)

Necesita una función agotada: una sala chica de prueba con 3 butacas y una función de la demo con las 3 vendidas, más `espera_minutos` bajo (Panel → Cupones y Config → Minutos de espera).

**Qué hacer:**

1. B (cliente): en la selección de funciones, la función dice **Agotada** → **Anotarme en la lista de espera** → 1 butaca. Aparece "Estás en la lista: posición 1".
2. A (cliente con la compra): Mis entradas → cancelar una compra.
3. B, sin recargar: la campana y **Mis esperas** muestran "¡Te toca comprar!" con la cuenta regresiva. **Comprar ahora** abre el mapa con la butaca preseleccionada y el aviso "Tenés 1 butaca reservada hasta HH:mm". Comprar → "Comprada".

**Qué decir:**
- "Cuando se libera una butaca, la base la reserva para la primera persona de la lista por unos minutos: para los demás se ve ocupada. Si no compra, una tarea de la base la pasa a la siguiente."
- "El aviso llega en vivo por Realtime, dentro de la app y del navegador; sin push con la app cerrada, porque no tenemos backend propio."

**Temas de la cursada:** Realtime, funciones y tareas de la base, RLS, signals con temporizador (cuenta regresiva).

---

## 10. Roles personalizados (opcional, ~1 min)

**Qué hacer:**

1. A (administrador): Panel → **Roles** → **Nuevo rol** "Solo reportes" con el permiso Reportes. Después, Panel → **Usuarios y Roles** → en un cliente, "Rol personalizado" → "Solo reportes".
2. Ese cliente (otra ventana, con la sesión abierta): le llega el aviso en la campana. Al tocarlo entra al panel y ve **solo Dashboard y Reportes**. Si escribe `/admin/peliculas` en la barra, vuelve a su primera sección con el aviso "No tenés permiso para esa sección".
3. A: elimina el rol. El diálogo dice cuántos usuarios lo pierden, y el cliente ya no ve el panel.

**Qué decir:**
- "El rol principal no cambia: un rol personalizado es un conjunto de permisos por sección que se asigna aparte. El administrador siempre puede todo."
- "La asignación está en una tabla aparte, que solo el administrador escribe por RPC: nadie puede darse permisos editando su perfil. Y aunque alguien se saltee el front, RLS no le deja leer lo que no le corresponde."

**Temas de la cursada:** guards con datos de la ruta, formularios reactivos (casillas), RLS, Realtime (aviso).

---

## Cierre (opcional, ~30 s, si sobra tiempo)

- **PWA:** mostrar el botón "Instalar App" y, con la red cortada (herramientas del navegador → *Offline*), la cartelera y los horarios guardados, con el aviso "pueden estar desactualizados" y la compra deshabilitada.
- **Storage:** los pósters se suben desde el panel al bucket `posters`.

## Si algo falla

- **El QR da "fuera de horario":** revisá que la función empiece dentro de las próximas 2 horas y que no haya terminado.
- **La reseña se rechaza:** todavía no empezó la función. Esperá al horario de inicio.
- **La cancelación se rechaza:** la función de esa compra empieza en menos de 2 horas. Usá una de otro día.
- **Sin conexión durante la demo:** se puede mostrar el modo sin conexión de la PWA (cartelera, horarios y reseñas guardados) mientras vuelve la red.
