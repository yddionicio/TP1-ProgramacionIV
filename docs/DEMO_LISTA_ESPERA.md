# Demo de la lista de espera (receta y prueba real)

**Fecha de la prueba:** 30/11/2026. **Rama:** `fase-7j-defensa`. Se usó la base real con el build de producción, sin simular nada.

## Qué se ve en cada pantalla

| Situación | Selección de funciones (`/compra/<película>/funciones`) | Mapa (`/compra/<función>/butacas`) | Ficha (`/peliculas/<id>`) |
|---|---|---|---|
| 6 o más libres | Horario, precio y "Elegir butacas" | Mapa normal | No muestra el cupo por función: lleva a la selección con "Comprar entradas" |
| 1 a 5 libres | Tarjeta con **"¡Quedan N butacas!"** o "¡Queda 1 butaca!" | Cartel **"¡Quedan N butacas!"** | Igual |
| 0 libres | **"AGOTADA"** y **"Anotarme en la lista de espera"**. El invitado ve "Iniciá sesión para anotarte" | Cartel **"Función agotada. Anotarme en la lista de espera"**, que lleva a la selección | Igual |
| Ya anotado | "Estás en la lista: posición N" y "Salir de la lista" | — | — |
| Le toca comprar | "¡Te toca comprar!" | "Tenés 1 butaca reservada hasta las HH:MM (te quedan mm:ss)", con la butaca ya elegida | — |

**Código:**
- Selección: `features/compra/seleccion-funcion/seleccion-funcion.component.html:89-91` (aviso de pocas butacas y agotada) y `:121` (botón para anotarse); `.ts:64` (`pocasButacas`).
- Mapa: `features/compra/mapa-butacas/mapa-butacas.component.html:56` y `:64`, y `.ts:382-389`.
- Regla: `core/utils/lista-espera.ts:93` `avisoPocasButacas` (umbral 5), con pruebas en `lista-espera.spec.ts`.

## Receta para la demo (unos 5 minutos)

**Cuentas:**
- tomasd: administrador.
- marial (A) y mariae (B): compran.
- lucass (C): espera.

Usá 3 navegadores o perfiles distintos.

1. **Configurar 1 minuto.** tomasd entra en Panel → Cupones y Config (`/admin/cupones`) → "Minutos de espera (`espera_minutos`)", escribe **1** y toca **Actualizar minutos**. Debe aparecer el toast "Minutos de espera actualizados: 1."
2. **Sala chica.** Programá desde Panel → Funciones → "Programar tanda" una función de la película demo en **Sala 0 prueba**, que tiene 3 butacas. Si la sala está desactivada, activala en Panel → Salas.
3. **3 libres.** C abre la selección de esa fecha y ve **"¡Quedan 3 butacas!"**.
4. **1 libre.** A compra 2 butacas. C recarga y ve **"¡Queda 1 butaca!"** en la tarjeta y en el mapa.
5. **Agotada.** B compra la última. C ve **"AGOTADA"** y **"Anotarme en la lista de espera"**. En el mapa: "Función agotada".
6. **Anotarse.** C toca "Anotarme", elige 1 butaca y confirma. Debe ver "Te anotamos en la lista de espera: posición 1" y la tarjeta cambia a "Estás en la lista: posición 1".
7. **Se libera lugar.** B cancela su compra en Perfil → Mis entradas → Cancelar (la función tiene que faltar más de 2 horas). Al instante, C recibe en la campana **"¡Se liberó lugar!"** y en Mis esperas ve **"¡TE TOCA COMPRAR!"** con la cuenta regresiva desde 00:59.
8. **Elegí el final:**
   - **Comprar.** C toca "Comprar ahora": el mapa trae la butaca reservada y C compra normal.
   - **Dejar vencer.** C espera: a los 60 a 70 s, Mis esperas pasa a **"VENCIDA"**, llega "Se venció tu tiempo" y la función vuelve a mostrar "¡Queda 1 butaca!".
9. **Volver a 15.** tomasd escribe **15** y toca Actualizar minutos. Recargá y comprobá que dice 15.

## Prueba real de la fase 7J

| Paso | Resultado |
|---|---|
| Configuración a 1 desde el panel | ✅ Antes decía 15. Apareció el toast "Minutos de espera actualizados: 1." y la base mostraba `espera_minutos = 1` |
| Función de prueba | ✅ `d51b69ba-b07c-42ec-a248-96ae119476f9`, de la demo, el 02/02/2027 a las 20:00, en **Sala 0 prueba**. `cupo_funciones` = 3 |
| 3 libres | ✅ Selección: "20:00 hs · ¡Quedan 3 butacas! · Sala 0 prueba · $ 9.500 · Elegir Butacas" |
| A compra 2 | ✅ Compra `89c012d8-cb2a-4add-ace5-34c2427fdab0`. Cupo 1. Selección y mapa: "¡Queda 1 butaca!" |
| B compra 1 | ✅ Compra `b3e61dc4-b67d-4a51-b51c-62bec5e40c3f`. Cupo 0. Selección: "AGOTADA … Anotarme en la lista de espera". Mapa: "Función agotada. Anotarme en la lista de espera" |
| C se anota | ✅ Entrada de la lista `b8ac869c-043a-42db-b440-04dc3f5a9531`, con el mensaje "posición 1" |
| B cancela su compra | ✅ `b3e61dc4…` cancelada por el cliente, con $9.500 de crédito para B. La oferta llegó a C **en vivo en 0,2 s**: `notificada`, 1 butaca reservada y **60 s** de ventana (17:45:59 → 17:46:59 UTC). Mis esperas: "¡TE TOCA COMPRAR! … Te quedan 00:52 · Comprar ahora · Rechazar" |
| Vencimiento real | ✅ A los **66 s**, la base la pasó a `vencida` y el cupo volvió a 1. Mis esperas: "VENCIDA". Llegó la notificación "Se venció tu tiempo" (`40ddda04-6f0a-4b4e-9e80-e99afa7ff1f6`). La del ofrecimiento (`67c1250d-3366-4576-876c-293495c357a2`) dice "por **1 minuto**": el plural ya está corregido en la base. La selección volvió a "¡Queda 1 butaca!" |
| Configuración a 15 | ✅ Toast "Minutos de espera actualizados: 15.". Al recargar, el panel muestra 15 y la base `espera_minutos = 15` |
| Consola | ✅ Sin errores en las 4 sesiones |

### Un error del script durante la prueba (registrado)

En la primera corrida, el script tocó "Cancelar" en la tarjeta equivocada de Mis entradas de mariae: tomó el botón de la lista completa. Canceló **`8e89cf0e-ce8e-4809-b6f4-5cdc1a037549`**, una compra de prueba de mariae en la función `42bb20ed…` (22/12) de la fase 7B, y le acreditó $9.500. Esa corrida no cambió `espera_minutos`, que ya estaba en 1, y el resto de los datos no se tocó. Se corrigió el selector, se volvió a poner 1 minuto y se repitió desde la cancelación.

## Datos de prueba que quedaron (para la limpieza)

**No se borró nada.**

- **Función:** `d51b69ba-b07c-42ec-a248-96ae119476f9`, en Sala 0 prueba (activa), 02/02/2027 a las 20:00.
- **Compras:**
  - `89c012d8-cb2a-4add-ace5-34c2427fdab0` (marial, 2 butacas, confirmada).
  - `b3e61dc4-b67d-4a51-b51c-62bec5e40c3f` (mariae, cancelada por el cliente).
  - `8e89cf0e-ce8e-4809-b6f4-5cdc1a037549`: la cancelada por error, ver arriba.
- **Lista de espera:** `b8ac869c-043a-42db-b440-04dc3f5a9531` (lucass, vencida).
- **Notificaciones de lucass:** `67c1250d-3366-4576-876c-293495c357a2` (`lista_espera_disponible`) y `40ddda04-6f0a-4b4e-9e80-e99afa7ff1f6` (`lista_espera_vencida`).
- **Crédito:** mariae suma $9.500 por `b3e61dc4…` y $9.500 por `8e89cf0e…`.
- **Configuración:** `espera_minutos` volvió a **15**.

## Sin probar

- **"Comprar ahora" con la oferta de 1 minuto en esta corrida.** Se dejó vencer a propósito. La compra con la oferta está probada en `docs/PRUEBA_LISTA_ESPERA.md`.
- **El aviso con 4 o 5 libres en una sala real.** Lo cubren las pruebas unitarias (umbral 5).
- **La ficha de la película** no muestra el cupo por función: no se agregó nada ahí, y la demo se hace desde la selección.
