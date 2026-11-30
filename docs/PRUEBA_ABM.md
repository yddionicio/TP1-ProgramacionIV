# Auditoría de los ABM del panel (fase 7G)

**Fecha:** 30/11/2026, de 15:01 a 15:20 (UTC). **Rama:** `fase-7g-abm`.

**Entorno:** el build de producción, servido de forma estática y contra la base real. Todas las acciones se hicieron desde el panel, con el administrador (tomasd). No se simuló ninguna llamada a la base y no se tocó el esquema ni las funciones.

**Método:**
- **Alta** con datos mínimos: solo los campos obligatorios del formulario, sin tocar los opcionales.
- **Edición** de un campo.
- **Baja** desde el panel.
- Después de cada paso se consultó la base (solo lectura) para confirmar el resultado.
- Los datos de prueba llevan el prefijo `ABM7G`.

## El bug reportado: producto con "Sin categoría"

- **Error:** `null value in column "categoria_id" of relation "productos" violates not-null constraint` (23502).
- **Causa:** el formulario ofrecía "Sin categoría" y mandaba `categoria_id: null`, que la base no acepta.
- **Arreglo en el front:**
  - La categoría es obligatoria ("Categoría *").
  - Ya no existe la opción "Sin categoría". Hay un placeholder deshabilitado, "Elegí una categoría".
  - Al crear un producto, queda preseleccionada la primera categoría.
  - Al editar, si el producto no tiene categoría o tiene una borrada, el campo queda vacío y muestra "Elegí una categoría.".
  - Hay mensajes por campo para el nombre, el precio y la imagen.
  - Si no hay ninguna categoría, el formulario muestra "Todavía no hay categorías: creá una antes de cargar productos." con un botón **Crear categoría**, que lleva a la pestaña Categorías con el formulario abierto.
- **Pruebas unitarias:** `validarProducto` en [core/utils/candy.ts](../src/app/core/utils/candy.ts) tiene 5 pruebas.
- **Red de seguridad:** cualquier error 23502 del panel se muestra como "No se pudo …: falta completar un dato obligatorio (columna)." en lugar del texto de Postgres.

## Resultados

| ABM | Alta | Edición | Baja | Error exacto (si falló) | Cambio en el código |
|---|---|---|---|---|---|
| Películas | ❌ → ✅ | ✅ Nombre y género de prueba asignado. Siguió sin preventa (`dias_preventa 7`, `precio_preventa null`) | ✅ | Alta solo con el nombre y sin preventa: `23502 null value in column "dias_preventa" of relation "peliculas" violates not-null constraint`. El panel decía "Ocurrió un error al guardar la película. Revisá la consola." | `dias_preventa` nunca va null; sin preventa queda en 7, el valor que tienen las películas existentes. La preventa se lee de `precio_preventa` al editar (ver el error latente abajo). El error se muestra con `mensajeErrorAdmin` |
| Géneros | ✅ | ✅ | ✅ "…se eliminó." | — | — |
| Salas | No aplica: el panel no crea salas | ✅ Fila A de Sala 0 prueba a VIP y vuelta a normal. El panel avisó "2 butacas están vendidas para funciones futuras y no se cambian: A1, A2" y cambió 1. Al final, las 3 quedaron `normal` | ✅ Baja lógica: "quedó desactivada" y "quedó activa" | — | — |
| Funciones (17/03/2027) | ✅ "1 función generada" | ✅ "Función reprogramada." (20:00 → 22:00) | ✅ "Función eliminada." | — | — |
| Categorías de candy | ✅ | ✅ | ✅ (después de borrar el producto) | — | — |
| Productos | ✅ Con la categoría de prueba | ✅ Precio 3500 → 4200. Al abrir, mostró la categoría del producto | ✅ | Antes del arreglo: el bug reportado | El del punto anterior |
| Combos | ✅ Con 1 producto en el contenido | ✅ Descripción | ✅ | — (sin productos, el panel avisa "Agregá al menos un producto al contenido del combo.") | — |
| Cupones | ✅ Código y valores por defecto (general, 15 %, activo) | ✅ 15 → 20 % | ✅ | — | — |
| Recompensas | ✅ Tipo entrada, 200 puntos | ✅ Pasó a tipo producto. Sin elegir producto no guarda; con el producto de prueba, sí | ✅ | — | — |

**Error latente encontrado en Películas, ya corregido:**
- Al editar, el formulario marcaba "Tiene preventa" si `dias_preventa > 0`.
- Las 12 películas sin preventa tienen `dias_preventa = 7`, así que todas aparecían con la preventa marcada.
- Al guardar cualquiera de ellas, se le agregaba sin querer una preventa de $8.000.
- Ahora la preventa se define por `precio_preventa`, igual que en las funciones. Hay 4 pruebas unitarias en [core/utils/peliculas.ts](../src/app/core/utils/peliculas.ts).

**Observaciones, sin cambio en el código:**
- Películas, Cupones y Recompensas no muestran un aviso de éxito al borrar; la lista se actualiza.
- **Sala 0 prueba estaba activa al empezar esta fase.**
  - Al cierre de la 7F (14:46) estaba desactivada, y esta auditoría no la activó: la primera función de prueba ya cayó en esa sala.
  - Entre las 14:50 y las 15:00, el log muestra actividad manual con la cuenta del administrador: una película "PRUEBA…", cambios de rol y el producto "nachos". Los cambios de salas no quedan en el log.
  - Se la dejó **activa, como se la encontró**, después de probar la desactivación y la reactivación.
  - Esos datos no son de esta prueba y no se tocaron.

**Una corrección sobre la primera pasada del script:** "Películas, Géneros, Categorías, Combos y Cupones no guardan" fue un falso negativo del script, no de la app. Hacía click en "Guardar" antes de que Angular habilitara el botón (`[disabled]="!formNombre.trim()"`). Con una pausa de 0,6 s guardaron todos, salvo el error real de Películas.

## Datos de prueba

Todos se crearon y se borraron desde el panel. En la base no queda ningún registro con `ABM7G` ni funciones del 17/03/2027.

| Dato | Ids | Estado |
|---|---|---|
| Géneros | 20, 21 | Borrados |
| Película | `c3f74187-ad4e-477e-b7f2-352381921418` | Borrada |
| Categorías de candy | 7, 8 | Borradas |
| Productos | `b041075a-93e6-4369-8703-458017acd307`, `694a96c7-b368-4140-ae43-3c71c73026a3` | Borrados |
| Combo | `e6ac3d0e-14ff-404c-ad38-47554c7fd308` | Borrado |
| Recompensas | `2015f54e-3189-4c69-b869-699e51b49d56`, `185918b5-57c1-4bc5-a7f8-1d06f6fa150c` | Borradas |
| Cupón | `5614f703-be7a-4b0d-9793-1516b81588a4` | Borrado |
| Funciones (Sala 0 prueba, 17/03/2027) | `e2379873-f339-494a-b5a5-ee0f8dc3ec1d`, `817a4c43-4433-447e-aa08-86a7461e9c3c` | Borradas |
| Fila A de Sala 0 prueba | — | Vuelta a `normal` (2 veces) |

## Pruebas y build

`npm ci --legacy-peer-deps=false`, **114 pruebas en 12 archivos** y el build de producción, con Node 22.

## Después del deploy

`main` = `origin/main` = `baf7822`. Netlify publicó `main-BK257BV4.js` (el mismo hash que el build local) a los 32 s del push.

| Verificación en https://cineapp-yd.netlify.app | Resultado |
|---|---|
| Carga | ✅ Cartelera, sin errores de consola |
| Login del administrador | ✅ Va a `/admin/dashboard` |
| Alta de un producto con categoría | ✅ El selector dice "Categoría *" y tiene el placeholder deshabilitado "Elegí una categoría", con "Bebidas" preseleccionada. "Producto creado." con `categoria_id` 2 (id `706da63c-9453-4f59-a10b-062dee69a918`) |
| Baja de ese producto | ✅ "…se eliminó." No queda en la base |
| Insignia de Netlify a 375 px | ✅ La insignia ocupa y 664–728 y el menú inferior 740–812: no se superponen |

Capturas, fuera del repositorio: `g1-producto-validacion`, `g4-candy-producto-creado-1280` y `g4-insignia-publicado-375`.
