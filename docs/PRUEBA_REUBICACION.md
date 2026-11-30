# Prueba de punta a punta: reubicación tras la cancelación de una función

**Fecha:** 30/11/2026. **Rama:** `fase-7i-reubicacion`.

**Entorno:** build de producción servido de forma estática, con el service worker, contra la base real. Las RPC `cancelar_funcion` y `confirmar_compra` se llamaron de verdad, sin simular nada. No se creó ningún usuario ni se tocó la base.

**Cuentas:** las autorizadas del proyecto.

| Rol | Cuenta |
|---|---|
| Cliente A | marial |
| Cliente C | lucass |
| Administrador | tomasd |
| Invitado | sin sesión |

## Qué se implementó (solo front)

1. **Desde el aviso.** La notificación `funcion_cancelada` trae `datos.compra_id`, y tocarla en la campana (o en el aviso del sistema) abre `/compra/reubicar/:compraId`. En Mis entradas, el botón "Reubicarme" va a la misma pantalla.
2. **La oferta.** Lista las otras funciones futuras y no canceladas de la misma película con butacas libres >= las de la compra cancelada. Usa `cupo_funciones`. El orden va de la más cercana a la cancelada a la más lejana. La lógica está en `core/utils/reubicacion.ts`, con pruebas en `reubicacion.spec.ts`.
3. **Sin funciones.** Si no hay ninguna, muestra "No hay otras funciones: tu crédito queda en tu cuenta."
4. **El mapa y el checkout.** Al elegir una función, el mapa muestra el cartel "Reubicación: usá tu crédito". El checkout activa el crédito solo y la diferencia se paga normal.
5. **Invitados.** La ruta pide sesión, así que un invitado va al login. Su reintegro es manual en boletería.
6. **Saldo al día.** La oferta y el checkout vuelven a leer el perfil, porque el crédito de la cancelación llega después de iniciar sesión. Ver el error 1.

## Funciones de prueba

Todas son de la película demo de 2 minutos, en Sala 0 prueba (3 butacas), programadas desde el panel.

| Función | Fecha (Buenos Aires) | id | Estado |
|---|---|---|---|
| F1 | 12/01/2027 20:00 | `2c133616-cfbe-45f9-8b69-38eec8b9959e` | cancelada |
| F2 | 13/01/2027 20:00 | `03cde250-4880-461b-a3f5-4b6ef1f922e4` | activa, con 3 compras |
| F3 | 19/01/2027 20:00 | `5244a723-0c7e-4f98-b1d7-bc8d9f95726c` | cancelada |
| F4 | 20/01/2027 20:00 | `5a98cff8-ae0f-403e-b228-b510bfa57c7f` | cancelada |
| F5 | 26/01/2027 20:00 | `8e4166f6-c517-4d0f-a55d-2f6adae992ed` | cancelada |
| F6 | 27/01/2027 20:00 | `eb242a1a-affa-433d-80c3-bade79352e65` | cancelada |

## Resultados

| # | Caso | Resultado |
|---|---|---|
| 1 | A compra 2 butacas en F1 ($19.000) y el cine cancela F1 | ✅ La RPC informa 1 compra y $19.000 a cuentas. El aviso llegó en vivo (campana 3 → 4). El crédito de A pasó de $107.700 a $126.700. |
| 2 | La oferta de A, con 2 butacas | ✅ La lista es 13/01 (3 libres), 19/01 (3 libres), 22/12 (516) y después el resto. **Está ordenada por cercanía y no por fecha:** 22/12 es anterior pero está más lejos. Una sala de 3 butacas entra porque 3 ≥ 2. La cancelada no aparece. |
| 3 | A se reubica en F2 con 2 butacas y 2 productos | ✅ El mapa tiene el cartel. El checkout trae el interruptor de crédito activado y dice "Aplicamos $25.400 de crédito; te queda por pagar $0". La compra `fe677e9a…` quedó **confirmada** con total $0 y crédito usado $25.400. Saldo: $126.700 − $25.400 = **$101.300**, que coincide con la base. |
| 4 | C (crédito $0) compra 1 butaca en F3 y el cine la cancela | ✅ El aviso llegó en vivo (8 → 9) y el crédito pasó de $0 a $9.500. Tocar el aviso en la campana llevó a `/compra/reubicar/46bfca24…`. La oferta, con 1 butaca, mostró F2 con 1 libre (la sala se fue llenando) como la más cercana. |
| 5 | C se reubica sin el saldo al día | ❌ Lo detectó la prueba: ver el error 1. El checkout seguía viendo crédito $0 y la compra `c069f295…` se pagó completa ($12.700, crédito usado $0). No se perdió dinero: los $9.500 quedaron en la cuenta. Se corrigió. |
| 6 | Con el arreglo: diferencia a pagar | ✅ C tenía $19.000 de crédito después de cancelar F4. Eligió el 22/12 con 2 butacas y 2 productos ($25.400). El checkout dijo "Aplicamos $19.000 de crédito; te queda por pagar $6.400". La compra `ece1928d…` quedó **confirmada** con total $6.400 y crédito usado $19.000. Saldo final **$0** y puntos +6.400 (solo por lo pagado). |
| 7 | Con el arreglo y la app abierta desde antes de la cancelación | ✅ C inició sesión con $9.500. El cine canceló F6 y el aviso llegó en vivo (10 → 11). Tocarlo abrió la oferta de **esa** compra (`2dd693e2…`). La oferta dice "hoy tenés **$19.000**" y el checkout aplica $19.000, el saldo real de la base. Esta vez la compra no se confirmó. |
| 8 | Invitado | ✅ `/compra/reubicar/<id>` sin sesión lleva a `/auth/login`. |
| 9 | Consola | ✅ Sin errores en las corridas. |

**Error 1 (corregido):** el perfil en memoria (`usuarioActual().credito_cuenta`) no se actualiza cuando la base acredita por una cancelación. Ahora la oferta de reubicación y el checkout llaman a `refrescarPerfil()` al abrirse.

## Datos de prueba que quedaron (para la limpieza)

**No se borró nada.**

- **Funciones:** F1 a F6, con los ids de arriba. F1, F3, F4, F5 y F6 están canceladas.
- **Compras canceladas por el cine:**
  - `26bc189a-82e2-422a-a02c-a092efb36191` (A, F1, 2 butacas, $19.000)
  - `46bfca24-4d2a-4d8b-8c8f-bc1e47895875` (C, F3, $9.500)
  - `2e871ec8-08f1-47b6-87d4-3417e38401fb` (C, F4, $9.500)
  - `fd50b467-c906-4d0c-b409-0107a8e07c61` (C, F5, $9.500)
  - `2dd693e2-b910-4d7d-b186-3be958323977` (C, F6, $9.500)
- **Compras confirmadas de reubicación:**
  - `fe677e9a-966a-4cdf-ab70-b9ba23fd970a` (A, F2, total $0, crédito $25.400)
  - `c069f295-7f7d-493a-8f10-5d8fb65f7003` (C, F2, total $12.700, sin crédito: el caso del error 1)
  - `ece1928d-e574-4ccc-9592-026f7d38b7aa` (C, función del 22/12 `42bb20ed-f1aa-4514-97bf-ada0b4483154` de la fase 7B, total $6.400, crédito $19.000)
- **Notificaciones `funcion_cancelada`:**
  - A: `9e7dc9a5-a67d-4eda-a17d-0f229ea63e82`
  - C: `b5cd2b02-a747-48b2-bbe3-e4813ac78fb9`, `d141453b-93cd-4a79-9729-b112351f60a3`, `78f6f0ec-ba1e-4de5-84f6-540afe5aeed6` y `2dd6e3ef-c2e6-425e-8182-d101b937b198`
- **Movimientos de puntos:** la acumulación y la reversión de cada compra cancelada, más la acumulación de `c069f295…` y de `ece1928d…`.
- **Log:** 5 registros `cancelar_funcion` y las altas de las 6 funciones.

| Cuenta | Crédito antes | Crédito después | Puntos antes | Puntos después |
|---|---|---|---|---|
| marial (A) | $107.700 | $101.300 | 196.700 | 196.700 |
| lucass (C) | $0 | $19.000 (lo acreditado por F5 y F6) | 27.300 | 46.400 |

**Alerta de estreno (RF-07), en la misma fase:** la película de prueba `e6edca4b-83c6-4d76-bcce-55473eaf7d7c` ("ABM7H estreno") y la alerta `a27ba454-9a28-4948-9558-953b01aeb240` se crearon y se borraron, la película desde el panel y la alerta desde la app. No quedó ninguna de las dos.

## Sin probar

- **La oferta vacía con la base real**, porque la película demo tiene muchas funciones. El filtro que la produce tiene pruebas unitarias.
- **Tocar el aviso del sistema** de Windows: el click no se puede automatizar. Usa el mismo `destinoNotificacion` que la campana.
- **Volver a abrir la oferta de una compra ya reubicada:** se puede mientras quede crédito. Es una decisión: la reubicación se basa en el crédito, no en la compra.
