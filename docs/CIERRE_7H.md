# Cierre (fase 7H)

**Fecha:** 30/11/2026, de 15:30 a 16:05 (UTC). **Rama:** `fase-7h-cierre`.

**Entorno:**
- El build de producción se sirvió de forma estática y contra la base real.
- La PWA se verificó en el sitio publicado.
- Cuentas autorizadas: el administrador (tomasd) y lucass. No se crearon usuarios ni se tocó el esquema.
- No se simuló ninguna llamada a la base.

## 1. Temas de la cursada

Todo se confirmó en el código, y la tabla con archivo y línea está en [DEFENSA.md](DEFENSA.md), sección 2. No hizo falta crear ninguna pipe ni directiva, porque ya existen:
- **Guards:** `authGuard`, `staffGuard`, `soloInvitadosGuard`, `panelGuard`, `seccionGuard` y `primeraSeccionGuard`.
- **Pipes:** 4 (`precioArs`, `fechaLocal`, `duracion` y `fuerzaPassword`).
- **Directivas:** 3 (`*appSoloRol`, `appImgFallback` y `appAlternarPassword`).
- **`@Input`/`@Output`:** con decoradores en `movie-card` y con `input()`/`output()` en el diálogo de confirmación y otros 15 archivos.
- **Validadores propios:** 3 en el registro, más el validador de largo de las propuestas.
- **Lazy loading:** en todas las áreas.
- **Realtime:** 3 canales (`entradas`, `notificaciones` y `lista_espera`).
- **Service worker:** con `ngsw-config.json`, la pantalla `/sin-conexion` y el componente de "Sin conexión".
- **Storage:** bucket `posters`.

## 2. RF-40: lo más vendido del candy

La vista `reporte_candy_vendido` **existe**. Su única fila es "Combo Pareja": combo, 13 unidades, $110.500.
- **Dashboard:** "TOP CANDY BAR · Combo Pareja · 13 unidades vendidas (productos y combos)".
- **Reportes:** "Lo más vendido del candy · 1 ítems · Combo Pareja · Combo · 13 · $110.500".

**Para la defensa:** el "más vendido" incluye combos, y por ahora el único ítem vendido es un combo. "1 ítems" es un plural que no se corrigió.

## 3. RF-07 y RF-30

### RF-07: alerta de estreno

**No se pudo crear la alerta. El error lo da la base.**

**Cómo se probó:**
- No había ninguna película con la preventa todavía cerrada. Interestelar se estrena el 07/12 y su preventa ya está abierta.
- Por eso el administrador creó desde el panel una película de prueba con estreno el 15/01/2027.
- lucass tocó "Avisarme del estreno".

**Error exacto:** `new row violates row-level security policy for table "alertas_estreno"`. En la base no quedó ninguna fila.

**Antes de esta fase**, el front se tragaba el error: el usuario no veía nada y el botón no cambiaba.

**Cambios en el código:**
- Si falla, el usuario ve "No pudimos activar la alerta: tu cuenta no tiene permiso. Avisale al cine." (`core/utils/alertas.ts`, con 2 pruebas unitarias).
- El mismo botón ahora **quita** la alerta, en el detalle y en la tarjeta de Próximamente (`cartelera.service.ts`, `quitarAlertaEstreno`). Si la base no borra la fila, lo informa.

**Sin probar:** quitar una alerta, porque no se pudo crear ninguna.

**Lo que falta en la base, como referencia** (no se ejecutó):

```sql
create policy "alertas: el usuario crea las suyas" on alertas_estreno
  for insert to authenticated with check (usuario_id = auth.uid());
create policy "alertas: el usuario borra las suyas" on alertas_estreno
  for delete to authenticated using (usuario_id = auth.uid());
```

**Películas de prueba creadas y borradas desde el panel:** `5bd15004-1f80-45f9-b48f-f930dba26f69`, `bafb0fa4-24f6-459b-9b56-c78420b5f3de` y `954502d9-f911-4135-92bb-673a76d2ba75`. No queda ninguna.

### RF-30: cupón para mayores de 50

**La regla** está en `core/services/cupones.service.ts`, `obtenerCuponAutomatico`:
- Primero se ofrece el cupón de primera compra.
- Si no corresponde, se ofrece el cupón activo de tipo `mayores_50` si la persona tiene 50 años o más.
- El cupón `MAYORES50` (15 %) está activo.

**Cambio:** antes, la edad se calculaba como días / 365,25, que puede fallar cerca del cumpleaños. Ahora se cuenta por calendario, en hora de Buenos Aires (`core/utils/cupones.ts`, con 6 pruebas unitarias: cumple hoy, cumple mañana, 29 de febrero, fecha con hora y fechas inválidas).

**No se pudo probar con una cuenta:** la persona más grande entre las cuentas nació en 1989.

## 4. PWA (sitio publicado)

| Verificación | Resultado |
|---|---|
| Instalable | ✅ `Page.getInstallabilityErrors` devolvió `[]`. El manifest no tiene errores: `standalone`, `start_url /` y 10 íconos (72 a 512) |
| Service worker | ✅ Activo y controlando la página |
| Sin red: cartelera | ✅ Carga desde la caché (13 películas) |
| Sin red: pantalla sin datos guardados | ✅ "Sin conexión · No hay conexión a Internet y no tenemos guardados los horarios de esta película. Conectate y tocá Reintentar." |
| Sin red: `/sin-conexion` | ✅ "Sin conexión · Tu sesión sigue abierta, pero sin conexión no podemos verificar tus permisos…" |
| `ngsw.json`, `ngsw-worker.js` y `manifest.webmanifest` | ✅ `Cache-Control: no-cache`. Solo el JS con hash va `max-age=31536000, immutable` |

**Sin probar:** tocar "Instalar" en el diálogo del navegador. No se puede automatizar; se verificó que Chrome no informa errores de instalabilidad.

## 5. Auditoría del panel (administrador)

**Errores de consola:** 0 en las 13 secciones.

**Textos en inglés:** solo aparecen los nombres de los íconos Material Symbols (`edit`, `delete`, `search` y `save`), que no se ven como texto.

**Textos incorrectos, corregidos:**
- **Películas:** las 14 decían "Preventa activa (7 días antes a )", con el badge PREVENTA, aunque solo 2 tienen precio de preventa. Ahora la lista usa el precio, igual que el formulario desde la 7G.
- **Salas:** Sala 0 prueba decía "1 filas (la J y la K forman la fila accesible)". Ahora dice "1 fila", y la nota aparece solo si la sala tiene la fila J.

**Para la limpieza (no se tocaron):**

| Qué | Id | Nombre |
|---|---|---|
| Sala | `cc21d96d-af7c-492d-adff-fecfd731add6` | Sala 0 prueba (activa) |
| Película | `6e16b8ed-a2aa-42ef-9ffa-936184bebc38` | PRUEBA 7A (estreno 2026-11-30) |
| Productos de las pruebas manuales | `2a2f8172-da7f-4861-99fa-99c4af9a413c`, `c5eb3c1c-a23f-400e-be0e-cf04f2745770` | Nachos con queso, nachos |

Además siguen los datos registrados en [PRUEBA_VERIFICACIONES.md](PRUEBA_VERIFICACIONES.md), por ejemplo la función F en Sala 0 y la compra `df11b729…`.

## Pruebas y build

`npm ci --legacy-peer-deps=false`, **122 pruebas en 14 archivos** y el build de producción, con Node 22.

## Capturas

Están fuera del repositorio:
- `h1-alerta-activada-375` y `h1-proximamente-375`
- `h2-offline-cartelera-375`, `h2-offline-sin-conexion-375` y `h2-pantalla-sin-conexion-375`
- `h3-dashboard-1280` y `h3-reportes-candy-1280`
