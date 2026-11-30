# Prueba de punta a punta: lista de espera para funciones agotadas

**Fecha:** 30/11/2026. **Rama:** `fase-7c-lista-espera`.

**Entorno:** build de producción servido de forma estática, con el service worker activo, contra la base real. No se simuló ninguna llamada a la base.

**Cuentas** (las autorizadas; no se creó ningún usuario):

| Rol en la prueba | Cuenta |
|---|---|
| A | mariae |
| B | marial |
| C | lucass |
| Invitado | sin sesión |
| Administrador | tomasd |

## 0. Regresión de `confirmar_compra`

Antes de la prueba de la lista de espera, en F2 (película demo, 22/12 a las 20:00):

| Prueba | Resultado |
|---|---|
| Compra de invitado | ✅ `46b71f96-2e3b-4e84-9d3d-1da9d758b4a7`, $9.500, con QR |
| Compra de mariae con candy | ✅ `e5a73d6f-ff7d-4848-b854-017012201f1f`, $12.700, con el pochoclo guardado. Las dos butacas aparecieron ocupadas en otro navegador |
| Cancelación de esa compra desde Mis entradas | ✅ `cancelada_por = 'cliente'`, +$12.700 de crédito, −12.700 puntos y la butaca libre otra vez |

## Preparación

- La sala **"Sala 0 prueba"** (3 butacas, fila A, 1 a 3) la creó la administradora por SQL.
- Desde el panel se programó la función `68513e50-8b53-4f95-8430-f27835313e52` (demo, 28/12/2026 a las 20:00), que **cayó en "Sala 0 prueba"**.
- `espera_minutos` se cambió a **1** desde Panel → Cupones y Config. Después de recargar, el panel y la base mostraban 1.

## Resultados

| Paso | Resultado |
|---|---|
| A compra las 3 butacas (una compra de 2 y otra de 1) | ✅ Compras `943108d3…` (A1 y A2) y `93461380…` (A3). `cupo_funciones` pasó de 3 a 0 |
| Agotada | ✅ El invitado ve "AGOTADA" e "Iniciá sesión para anotarte"; B ve "Anotarme en la lista de espera" |
| B se anota con 1 y C con 2 | ✅ Mensajes "posición 1" y "posición 2", y las tarjetas muestran "Estás en la lista: posición N" |
| Segundo intento de B (desde una pestaña cargada antes) | ✅ El modal muestra "Ya estás en la lista de espera de esta función" |
| Panel | ✅ La columna "En espera" muestra **2** en la fila del 28/12 |
| A cancela la compra de 2 butacas | ✅ La **oferta llega a B en vivo en 2,5 s**: "¡Te toca comprar!", "Te reservamos 1 butaca hasta las 07:04" con cuenta regresiva, y la campana marca 1 con el ícono de reloj de arena. **C recibe la butaca que sobra** (1 de las 2 que pidió) |
| Invitado en el mapa | ✅ Las 3 butacas aparecen ocupadas (dos reservadas y una vendida) |
| B en el mapa ("Comprar ahora") | ✅ Aviso "Tenés 1 butaca reservada hasta las 07:04 (te quedan 00:46). Ya están seleccionadas.", con la butaca 1 "seleccionada por vos" |
| B compra | ✅ Compra `7e4ce97c-7bad-4643-ab20-37f1e8107a44`. La entrada de B pasa a `comprada`, la reserva temporal `espera:<id de B>` se borró y Mis esperas muestra "COMPRADA" |
| C deja vencer la oferta (1 minuto) | ✅ Mis esperas pasa sola a **"VENCIDA"** (la cuenta regresiva llegó a 0 y recargó). Llega la notificación `lista_espera_vencida` ("Se venció tu tiempo"), la butaca queda libre (`cupo` = 1) y el invitado la ve libre |
| Rechazar | ✅ A compra la butaca libre (`9c5e41e2…`) y se vuelve a agotar. C se anota (posición 1) y B también (posición 2). A cancela `93461380…`: C recibe la oferta, toca **Rechazar** ("Rechazaste la oferta: las butacas pasan a la siguiente persona") y **B recibe la oferta en vivo en 2,5 s** |
| El cine cancela la función con la oferta de B activa | ✅ El modal muestra "Lista de espera 1" y "1 persona en lista de espera será avisada". Resultado: 2 compras canceladas, $19.000 acreditados y 2 usuarios notificados. B recibe en vivo `lista_espera_cerrada` ("Se canceló la función") y `funcion_cancelada`, y su entrada de la lista queda "CANCELADA" |
| Restauración | ✅ `espera_minutos` volvió a **15** desde el panel (verificado al recargar y en la base). "Sala 0 prueba" se **desactivó** desde Panel → Salas (verificado en el panel y en la base) |

En ninguna corrida hubo errores en la consola.

## Observaciones

- **Plural con 1 minuto:** con `espera_minutos = 1`, el texto de la notificación dice "por 1 minutos". Se corrige en la base.
- **Texto del vencimiento:** cuando la oferta vence y no queda nadie, el texto dice "pasaron a la siguiente persona de la lista" igual. Es correcto en general, aunque en este caso no había nadie más.
- **Entrada de B en "Comprada":** queda así aunque el cine canceló después la compra que hizo con ella. La compra figura cancelada por el cine en Mis entradas.
- **Aviso al desactivar la sala (corregido):** decía "1 función futura" contando la función cancelada. Se corrigió en el front (commit `c5dc874`), pero no se vio en el navegador.

## Datos que quedaron (para restituir por SQL)

| Cuenta | Crédito antes | Crédito después | Puntos antes | Puntos después |
|---|---|---|---|---|
| mariae (A) | $50.700 | $88.700 | 177.700 | 177.700 |
| marial (B) | $3.200 | $12.700 | 9.600 | 9.600 |
| lucass (C) | $0 | $0 | 27.300 | 27.300 |

Los saldos anteriores a la regresión de mariae eran: crédito $38.000 y puntos 177.700.

- **Función:** `68513e50-8b53-4f95-8430-f27835313e52` en "Sala 0 prueba" (desactivada), **cancelada** con el motivo "Prueba de cierre de la lista de espera".
- **Compras de la función:**

  | Compra | Cuenta | Total | Estado | Código |
  |---|---|---|---|---|
  | `943108d3-fa34-4319-b6bf-581ffa3963d6` | A | $19.000 | cancelada por el cliente | `D896EC9D` |
  | `93461380-6804-42af-b503-96e8d5607176` | A | $9.500 | cancelada por el cliente | `67A7BB5F` |
  | `7e4ce97c-7bad-4643-ab20-37f1e8107a44` | B | $9.500 | cancelada por el cine | `F0F27F5D` |
  | `9c5e41e2-8671-4015-95d9-e4e5817bccc9` | A | $9.500 | cancelada por el cine | `DBD8CA94` |

- **Entradas de `lista_espera`:**

  | Entrada | Cuenta | Cantidad | Estado |
  |---|---|---|---|
  | `ffc3e508-f392-422e-815e-74ca6e140931` | B | 1 | comprada |
  | `4040a9da-8fce-482c-971c-ecdb8bf27df6` | C | 2 | vencida |
  | `13cd70bd-8b4f-4f9a-940d-a82978c8b339` | C | 1 | cancelada (rechazó) |
  | `2bd356e0-1054-4e8f-9072-3ddfe69a301b` | B | 1 | cancelada (función cancelada) |

- **Compras de la regresión en F2:** `46b71f96…` (invitado, confirmada) y `e5a73d6f…` (mariae, cancelada por ella).
- **Otras filas:** las notificaciones de la lista (`lista_espera_disponible`, `lista_espera_vencida` y `lista_espera_cerrada`) y `funcion_cancelada`, los movimientos de puntos (acumulación y reversión) y los registros del log.
