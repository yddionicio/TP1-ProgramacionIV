# Prueba de punta a punta: cancelación de una función por el cine

**Fecha:** 30/11/2026. **Rama:** `fase-7b-cancelar-funcion`.

**Entorno:** build de producción servido de forma estática, con el service worker activo, contra la base real. La RPC `cancelar_funcion` se llamó de verdad, sin simular nada.

**Cuentas usadas:** las autorizadas del proyecto (no se creó ningún usuario).

| Rol en la prueba | Cuenta |
|---|---|
| Cliente A | marial |
| Cliente B, con crédito | mariae |
| Invitado | sin sesión |
| Administrador | tomasd |
| Empleado | mateod |

## Preparación

Desde el panel, con la programación por lotes de la película demo de 2 minutos (ATP):

| Función | Fecha y hora (Buenos Aires) | Sala | id |
|---|---|---|---|
| F1, para cancelar | 21/12/2026 20:00 | Sala 1 | `93faf527-eb3f-43c6-a286-6f6812ca672e` |
| F2, para reubicarse | 22/12/2026 20:00 | Sala 1 | `42bb20ed-f1aa-4514-97bf-ada0b4483154` |

Compras en F1, hechas desde la app:

| Compra | Cuenta | Detalle | Total | Crédito usado | Puntos ganados | Crédito esperado |
|---|---|---|---|---|---|---|
| `221c5bc0-2d23-4288-b6cf-29e0c441fb57` | A | 1 butaca + 1 pochoclo grande | $12.700 | $0 | 12.700 | $12.700 |
| `86942665-0532-40a2-b15f-6bc5edc028a1` | B | 4 butacas, con el interruptor de crédito | $1.500 | $36.500 | 1.500 | $38.000 |
| `c953d544-15fe-4c0e-b3af-b14c64809722` | Invitado | 1 butaca, código `CAB8C2D6` | $9.500 | $0 | — | $9.500 |

## Cancelación

El administrador canceló F1 desde Panel → Funciones con el motivo "Falla técnica en el proyector de la sala: no podemos garantizar la función.".

Antes de confirmar, el modal mostraba: 3 compras, $50.700 a acreditar (2 con cuenta) y $9.500 de reintegro (1 invitado).

Respuesta real de la RPC:

```json
{"invitados": [{"total": 9500.00, "compra_id": "c953d544-15fe-4c0e-b3af-b14c64809722", "codigo_manual": "CAB8C2D6"}],
 "credito_total": 60200.00, "compras_canceladas": 3, "usuarios_notificados": 2}
```

## Resultados

| # | Verificación | Resultado |
|---|---|---|
| 1 | Resultado del modal | ✅ 3 compras canceladas y 2 usuarios notificados. La tabla de invitados muestra `CAB8C2D6` / `C953D544` / $9.500. `credito_total` = $60.200 = $12.700 + $38.000 + $9.500: **incluye al invitado**. Por eso el modal ahora muestra por separado "Crédito acreditado a cuentas" ($50.700) y "Total devuelto (con reintegros)" ($60.200). |
| 2 | Crédito y puntos después | ✅ A: crédito $0 → $12.700 y puntos 22.300 → 9.600. B: crédito $0 → $38.000 y puntos 179.200 → 177.700. Hubo movimientos `reversion` −12.700 y −1.500, y ninguna `devolucion` (no hubo canjes). |
| 3 | Notificación en vivo | ✅ Llegó a la campana de A y de B en unos 2,3 s, con el ícono `event_busy`. Texto: "Cancelamos tu función: La función de "Harry Potter (demo 2 min)" del 21/12/2026 20:00 fue cancelada por el cine. Motivo: …. Te acreditamos $12.700,00 …" (B: $38.000,00). El click lleva a `/perfil?tab=entradas` y la marca como leída. |
| 4 | Mis entradas y reubicación | ✅ El ticket dice "Cancelada por el cine", muestra el motivo y "Te acreditamos $ 12.700", sin QR. **Reubicarme** lleva a `/compra/<demo>/funciones?reubicar=1`, con el aviso "Tenés $ 12.700 de crédito…". El 21/12 ya no aparece y el 22/12 sí. La compra en F2 con el crédito activado fue la `8e89cf0e-ce8e-4809-b6f4-5cdc1a037549` (total $0, crédito usado $9.500), y el crédito de A bajó de $12.700 a $3.200. |
| 5 | Comprobante del invitado | ✅ Dice "Función cancelada por el cine: presentá este código en boletería para el reintegro", con el motivo y el "Código para el reintegro CAB8C2D6". No tiene QR ni PDF. |
| 6 | Validador del empleado | ✅ `11B29BD5` (A) y `CAB8C2D6` (invitado) dan "Compra cancelada — La compra fue cancelada: el QR ya no es válido.", en el color de rechazo. |
| 7 | F1 fuera del circuito | ✅ La consulta pública con `cancelada=false` solo devuelve F2, y la selección de funciones no tiene el 21/12. Por enlace directo, `/compra/F1/butacas` y `/checkout` muestran "Función cancelada", sin butacas ni botón para confirmar, y el enlace lleva a las funciones de la película. El panel muestra "CANCELADA" con el motivo y "Sin acciones". |
| 8 | Volver a cancelar F1 | ✅ La fila ya no tiene el botón. Un segundo administrador con el modal abierto desde antes confirmó y la base respondió "No se pudo cancelar la función: La función ya está cancelada". |
| 9 | Butacas, log y reportes | ✅ `butacas_ocupadas(F1)` devuelve `[]`. El log muestra `cancelar_funcion` (Funciones `93faf527…`), con el detalle `{motivo, credito_total: 60200, compras_canceladas: 3, usuarios_notificados: 2, invitados_a_reintegrar: 1}`. En Reportes la recaudación total sigue en $261.600: las compras canceladas no suman. |
| 10 | La sala queda libre | ✅ Programar otra demo el 21/12 a las 20:00 creó `b66bb1ea-d567-4ae7-b724-0b1bf7b84545` en **Sala 1**, la misma sala de F1. Se borró porque no tenía compras. |

## Observaciones

- **Doble punto en la notificación:** el texto termina en "…la función.. Te acreditamos" porque el motivo terminaba en punto y la base agrega ". ". Se corrige en la función de la base (por ejemplo, con `rtrim(p_motivo, '.')`).
- **Mensaje del segundo intento:** el error agrega "La operación es atómica: no se canceló ninguna compra ni se acreditó crédito." Es correcto para ese intento, aunque la función ya estaba cancelada desde antes.
- **Etiquetas nuevas del modal:** "Crédito acreditado a cuentas" y "Total devuelto" se agregaron después de la prueba. Están cubiertas por pruebas unitarias, pero no se vieron con otra cancelación real.

## Datos que quedaron (para restituir por SQL)

| Cuenta | Crédito antes | Crédito después | Puntos antes | Puntos después |
|---|---|---|---|---|
| marial (A) | $0 | $3.200 | 9.600 | 9.600 |
| mariae (B) | $36.500 | $38.000 | 177.700 | 177.700 |

- **Funciones:**
  - F1 `93faf527-eb3f-43c6-a286-6f6812ca672e`, cancelada, con 3 compras.
  - F2 `42bb20ed-f1aa-4514-97bf-ada0b4483154`, con 1 compra.
- **Compras:**
  - `221c5bc0-2d23-4288-b6cf-29e0c441fb57`, `86942665-0532-40a2-b15f-6bc5edc028a1` y `c953d544-15fe-4c0e-b3af-b14c64809722`: canceladas por el cine.
  - `8e89cf0e-ce8e-4809-b6f4-5cdc1a037549` (A en F2): confirmada.
- **Notificaciones:** 2 `funcion_cancelada`, una para A y otra para B.
- **Movimientos de puntos:** 2 de `acumulacion` y 2 de `reversion` sobre las compras de F1.
- **Registros de log:** 1 `cancelar_funcion`, más las altas y modificaciones de las funciones y las compras.
- **Función del punto 10** (`b66bb1ea…`): borrada.
