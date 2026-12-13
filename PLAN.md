# Corto — plan de implementación

Optimizador de cortes para tableros de madera (guillotina, con grosor de disco).
SPA estática en Svelte 5 + Vite + TypeScript, sin backend. El solver es
[gdrr-2bp](https://github.com/JeroenGar/gdrr-2bp) (MIT, Jeroen Gardeyn) compilado a
WebAssembly y ejecutado en un Web Worker.

Las capturas de `docs/referencias/` muestran la distribución y las funciones
deseadas. Son referencia de funciones, **no** de marca: la app se llama **Corto**,
no se copian nombre, logo ni colores del producto de las capturas.

Marca cada casilla `[x]` solo cuando el criterio de aceptación de la etapa se cumple
y `pnpm check` pasa.

---

## 1. Arquitectura

```
corto/
├─ solver/                 crate Rust "corto-solver" (gdrr-2bp adaptado, MIT)
│  ├─ LICENSE-gdrr          licencia original
│  └─ src/wasm.rs           API wasm-bindgen
├─ src/
│  ├─ main.ts, App.svelte
│  ├─ lib/
│  │  ├─ model.ts           tipos y valores por defecto
│  │  ├─ store.svelte.ts    estado global ($state), autoguardado
│  │  ├─ persist.ts         localStorage + archivo .corto.json
│  │  ├─ url/compact.ts     #z=  (JSON → deflate-raw → base64url)
│  │  ├─ url/readable.ts    formato legible para IA (ver §4)
│  │  ├─ solver/pkg/        salida de wasm-pack (se versiona)
│  │  ├─ solver/worker.ts   Web Worker: corre el solver por pasos
│  │  ├─ solver/adapter.ts  proyecto → entrada gdrr, gdrr → Layout
│  │  ├─ solver/validate.ts comprueba solapes, kerf y límites
│  │  ├─ cuts.ts            árbol de guillotina → secuencia de cortes
│  │  ├─ stats.ts           resumen (áreas, cortes, longitud de corte)
│  │  ├─ grid/              lógica de la tabla tipo hoja (selección, TSV)
│  │  ├─ excel.ts           CSV / Excel (read-excel-file, write-excel-file)
│  │  └─ theme.svelte.ts    claro / oscuro / sistema
│  ├─ components/
│  │  ├─ ui/                copiados y adaptados de /home/projects/planer/web
│  │  ├─ grid/PieceGrid.svelte
│  │  ├─ sheets/SheetCanvas.svelte, SheetView.svelte, CanvasToolbar.svelte
│  │  ├─ results/Summary.svelte, CutSequence.svelte, GuidedCut.svelte
│  │  └─ modals/EdgeModal, SettingsModal, AiModal, ShareModal
│  └─ styles/theme.css      tokens (copiados de planer, recortados)
├─ public/llms.txt          contexto completo para IAs (ver §5)
└─ docs/referencias/        capturas
```

Comandos (`package.json`, gestor **pnpm**):

| comando | qué hace |
|---|---|
| `pnpm dev` | Vite en desarrollo |
| `pnpm build` | build estático en `dist/` |
| `pnpm build:wasm` | `wasm-pack build solver --release --target web --out-dir ../src/lib/solver/pkg` |
| `pnpm test` | Vitest (TS) + `cargo test` en `solver/` |
| `pnpm check` | `svelte-check` + eslint + `pnpm test` |

`src/lib/solver/pkg/` se versiona para que la SPA compile sin Rust.

## 2. Modelo de datos

```ts
type Grain = "none" | "length" | "width";      // veta a lo largo / a lo ancho
type EdgeId = string | null;                    // id de EdgeBand o sin canto

interface Panel {           // pieza a cortar
  id: string; length: number; width: number; qty: number;
  material: string; label: string; grain: Grain; enabled: boolean;
  edges: { top: EdgeId; left: EdgeId; bottom: EdgeId; right: EdgeId };
}
interface Stock {           // tablero en stock
  id: string; length: number; width: number; qty: number;
  material: string; label: string; grain: Grain; enabled: boolean;
}
interface EdgeBand { id: string; name: string; thickness: number }

interface Project {
  v: 1; name: string;
  panels: Panel[]; stock: Stock[]; edgeBands: EdgeBand[];
  options: {
    kerf: number;                       // grosor del disco
    labels: boolean; materials: boolean; edging: boolean; grain: boolean;
  };
  settings: {
    decimals: 0 | 1 | 2 | 3;
    dimOrder: "LxW" | "WxL";
    priority: "waste" | "stages";       // menor desperdicio | menos etapas de corte
    maxStages: number | null;           // null = sin límite
    minOffcut: number;                  // sobrantes menores se marcan como desperdicio
    trim: { top: number; right: number; bottom: number; left: number }; // saneado
    timeLimitSec: number;               // por defecto 8
  };
}
```

Reglas: `qty` entero ≥ 1; medidas > 0; coma o punto decimal al pegar; las filas
vacías del final no cuentan. Con `materials` activo, piezas y tableros solo se cruzan
si el material coincide (vacío = "sin material"). Con `grain` activo y la pieza con
veta ≠ `none` y el tablero con veta ≠ `none`, la pieza no rota; si no, puede rotar 90°.

## 3. Solver (gdrr-2bp → WASM)

Adaptaciones sobre una copia del código de gdrr-2bp en `solver/`:

1. Rotación por pieza: el parser ya crea `PartType` con `fixed_rotation`; usar un campo
   opcional por ítem (`"Rotation": "fixed"`) en vez del `rotationAllowed` global.
2. Un solo hilo y por pasos: extraer el bucle LAHC de `optimize_with_stats` a una
   estructura `Session` con `step(budget_ms) -> Progress` que guarda el historial, el
   óptimo local y el mejor global entre llamadas. Sin `std::thread`, `mpsc` ni `ctrlc`.
3. Tiempo: `web-time::Instant` en lugar de `std::time::Instant`.
4. Aleatoriedad: `getrandom` con la característica `wasm_js`; semilla fija opcional.
5. Fuera del build wasm (feature `cli`): `colored`, `svg`, `horrorshow`, `ctrlc`, el binario.
6. API wasm-bindgen:
   ```ts
   class Solver {
     constructor(instanceJson: string, configJson: string);
     step(budgetMs: number): { iterations: number; improved: boolean; done: boolean };
     best(): string | undefined;   // JSON con CuttingPatterns del mejor resultado
   }
   ```
7. Conservar `LICENSE` original como `solver/LICENSE-gdrr` y citar el paper en el README.

Adaptador (`adapter.ts`):

- Escala a enteros: factor `10^decimals` (u64 en gdrr).
- Kerf exacto en guillotina: pieza `(L+k, W+k)`, tablero `(L−trimL−trimR+k, W−trimT−trimB+k)`.
  Al dibujar se resta `k` y se desplaza por el saneado.
- Una corrida por grupo de material (o una sola si `materials` está apagado).
- `priority: "stages"` → `maxStages = 3` si el usuario no fijó otro.
- Si sobran piezas por falta de stock se informan como "no colocadas".

Worker (`worker.ts`): recibe el proyecto, crea los `Solver`, llama `step(50)` en bucle
hasta `timeLimitSec`, publica `progress { pct, sinceImprovementMs, cutLength }` y cada
mejora `solution`. Mensajes `stop` (= "Usar este esquema") y `cancel`.

Post-proceso: `cuts.ts` recorre el árbol de guillotina en orden (etapa 1 → 2 → …) y
produce `Cut { n, sheetIndex, panel: [w,h], axis: "x"|"y", at, result, offcut? }`
como la tabla "Secuencia de cortes" de la captura 1. `validate.ts` comprueba que no
haya solapes contando kerf, que todo esté dentro del tablero y la veta.

## 4. URL

Dos formatos en el hash (nunca en query, no van al servidor):

**Compacto** (lo genera la app, se actualiza solo con `history.replaceState`, con
retardo de 400 ms): `#z=<base64url(deflate-raw(JSON del Project))>` con
`CompressionStream`.

**Legible** (lo puede escribir una IA o una persona). Parámetros separados por `&`,
valores con `encodeURIComponent` donde haga falta:

| clave | valor | ejemplo |
|---|---|---|
| `n` | nombre del proyecto | `n=Cocina` |
| `k` | kerf | `k=0.3` |
| `d` | decimales | `d=1` |
| `t` | saneado: 1 valor o `arriba,derecha,abajo,izquierda` | `t=1` |
| `ms` | máximo de etapas | `ms=3` |
| `s` | tableros: `LxWxCant` y modificadores con `~`, separados por `;` | `s=244x183x5~m=MDF18` |
| `p` | piezas, igual que `s` | `p=60x40x2~e=Puerta~v=l~c=1,1,0,0` |
| `cb` | cantos, separados por `;`, opcional `nombre:grosor` | `cb=PVC blanco:1;ABS roble` |

Modificadores: `m=` material, `e=` etiqueta, `v=l|w` veta (largo/ancho),
`c=sup,izq,inf,der` (índice 1-based en `cb`, 0 = sin canto), `off` = deshabilitada.
Con `m=` presente se activa la opción de materiales; con `v=` la de veta; con `c=` la
de canteado; con `e=` la de etiquetas.

Al abrir la app: si hay hash se carga (antes se respalda el estado local en
`corto:backup` y se avisa con un toast que permite deshacer); si no, se usa
localStorage `corto:project`. Tras cargar un hash legible se reescribe en formato `#z=`.
Pruebas: ida y vuelta de ambos formatos, y el parseo de los ejemplos de `llms.txt`.

## 5. Contexto para IA

- `public/llms.txt`: qué es Corto, el modelo, la gramática de §4 completa con
  3 ejemplos (estantería, cocina con materiales y veta, cantos) y la URL base. Una IA
  con ese link puede armar el enlace sola.
- Botón "IA" en la barra superior → `AiModal`: muestra el mismo texto con la URL base
  real (`location.origin + location.pathname`), botón "Copiar contexto", botón
  "Copiar link legible del proyecto actual" y un campo para pegar un link generado por
  una IA y abrirlo.

## 6. Vistas

### Escritorio (≥ 1024 px): tres columnas

**Barra superior**: logo "Corto" + nombre del proyecto editable · botón primario
`▶ Calcular` · `Guardar ▾` (Descargar `.corto.json`, Importar archivo, Copiar link,
Copiar link legible) · `IA` · alternar tema (claro/oscuro/sistema) · ⚙ Ajustes.

**Columna izquierda** (≈ 420 px, secciones plegables como en la captura 2):
- *Paneles (n)*: tabla `Longitud | Anchura | Cant. | Material | Etiqueta | iconos | ⋮`.
  Iconos por fila: canteado (abre modal, captura 4), veta (alterna ninguna/largo/ancho,
  captura 3), habilitada (check). Material y Etiqueta solo se ven si su opción está
  activa. Menú de fila (captura 5): Duplicar, Insertar fila, Intercambiar anchura y
  longitud, Eliminar. Menú ☰ de la tabla (captura 6): Cargar lista, Guardar lista,
  Importar CSV o Excel, Pegar del portapapeles, Descargar plantilla CSV, Exportar a
  CSV, Exportar a Excel, Copiar al portapapeles, Borrar todo.
- *Tableros en stock (n)*: misma tabla sin canteado.
- *Opciones*: Kerf (número), interruptores Etiquetas, Materiales, Canteado, Dirección
  de la veta.

**Tabla tipo hoja** (lo más importante para el uso real):
- Selección de celda y de rango con ratón y Shift+flechas; navegación con flechas,
  Tab, Enter; escribir sobreescribe; F2 o doble clic edita; Supr borra.
- Pegar (Ctrl+V) TSV de Excel/Sheets/LibreOffice desde la celda activa: crea filas si
  faltan, acepta `,` decimal, ignora una fila de encabezados si la detecta.
- Copiar (Ctrl+C) el rango como TSV. Deshacer/rehacer (Ctrl+Z / Ctrl+Y).
- Siempre hay una fila vacía al final para seguir escribiendo.
- Arrastrar fila por el asa para reordenar.

**Centro: plano** (capturas 1, 7, 8, 9):
- Barra: bloquear edición, zoom −/+, ajustar, tamaño de texto −/+, colores por pieza,
  cotas, numeración de cortes, limpiar resultado.
- Un SVG por tablero, apilados, con cotas totales con marcas diagonales y líneas
  de extensión, medidas de cada pieza, etiquetas, sobrantes rayados y líneas de veta.
- Pasar el ratón por una pieza resalta las iguales y muestra sus cotas; clic selecciona
  la fila de la tabla (y al revés).
- Con "numeración de cortes": líneas y números en azul marino (horizontales) y
  verde azulado (verticales) en claro, y en cian y ámbar en oscuro.
- Sin resultado: estado vacío que invita a cargar piezas y pulsar Calcular.

**Columna derecha** (≈ 300 px):
- *Resumen* con pestañas Total / Tablero / Ajustes: tableros usados (por medida),
  área de piezas y %, área de sobrantes y %, cortes, longitud de corte, paneles,
  sobrantes, piezas no colocadas (si hay).
- *Secuencia de cortes*: tabla `# | Panel | Corte | Resultado` agrupada por tablero;
  botón `Empezar` → *Corte guiado*: muestra un corte a la vez, lo resalta en el plano,
  botones Anterior/Siguiente y teclas ←/→, contador "corte 5 de 25".

**Progreso**: tarjeta flotante "Mejorando el esquema · 36 %", "Última mejora hace 15 s",
"Longitud total de corte: 1369.4 → 1289.1", barra, botón "Usar este esquema".

**Ajustes** (modal, captura 9): Idioma (español, inglés, portugués, francés y alemán), Decimales, Orden de
las dimensiones, Prioridad de optimización (menor desperdicio / menos etapas), Máximo
de etapas, Dimensión mínima de recorte, Saneado de bordes (4 lados), Tiempo de cálculo.

### Tableta (768–1023 px)
Izquierda y plano; Resumen y Secuencia pasan a un panel inferior plegable.

### Móvil (< 768 px)
Barra superior compacta (Calcular + menú ⋮). Navegación inferior fija con 3 pestañas:
**Lista** (tablas y opciones) · **Plano** · **Resultado** (resumen y secuencia).
Tablas con primera columna fija y desplazamiento horizontal; toques de 44 px;
modales a pantalla completa; zoom del plano con pellizco.

### Tema
Preferencia en `corto:theme` (`light|dark|system`). El plano comparte geometría y
tipografía entre temas. Las variables CSS definen el plano azul con líneas blancas
en oscuro y el papel azulado con tinta azul en claro. La impresión usa tinta azul
sobre papel blanco.

### Exportar / imprimir
CSV y Excel de piezas y tableros; "Imprimir / PDF" con hoja de estilos de impresión:
un tablero por página + resumen + secuencia de cortes.

## 7. Etapas

Cada etapa termina con `pnpm check` en verde y un commit
`etapa N: <resumen>` (con la línea `Co-Authored-By` que indique el supervisor).

- [x] **Etapa 0 — Plan**: este documento, `AGENTS.md`, capturas.
- [x] **Etapa 1 — Base**: Vite + Svelte 5 + TS + pnpm, eslint/prettier, Vitest;
  componentes `ui/` y `Icon` + fuente de iconos copiados de planer (solo lo necesario,
  sin dependencias de `@shared` ni pocketbase); tokens de tema; alternador de tema;
  esqueleto responsive de las 3 columnas y de las pestañas móviles.
  *Acepta*: `pnpm dev` muestra el esqueleto en claro y oscuro, en 1440 px y 390 px.
- [x] **Etapa 2 — Solver WASM**: crate `solver/`, adaptaciones de §3, `pnpm build:wasm`,
  worker y adaptador, `validate.ts`.
  *Acepta*: prueba Vitest con el ejemplo de las capturas (piezas 30×20×4, 10×30×3,
  50×80×3, 40×10×10; tablero 120×140×4; kerf 0.3) coloca las 20 piezas en 2 tableros,
  sin solapes con kerf, en < 3 s; prueba con veta fija que no rota; `cargo test` pasa;
  el `.wasm` pesa < 600 KB.
- [x] **Etapa 3 — Modelo, guardado y URL**: `model.ts`, store, autoguardado en
  localStorage, descargar/importar `.corto.json`, formatos `#z=` y legible, respaldo y
  toast al cargar un hash.
  *Acepta*: pruebas de ida y vuelta; recargar la página conserva todo; un link legible
  de `llms.txt` abre el proyecto correcto.
- [x] **Etapa 4 — Tablas**: tabla tipo hoja para paneles y stock con todo lo de §6,
  modal de canteado, veta, materiales, etiquetas, menús, CSV/Excel.
  *Acepta*: pegar 3 filas × 3 columnas copiadas de una hoja crea 3 piezas; Ctrl+C
  devuelve TSV; deshacer funciona; las pruebas de `grid/` pasan.
- [x] **Etapa 5 — Plano**: SVG de tableros, cotas, sobrantes, veta, barra de
  herramientas, resaltado y selección sincronizada con la tabla, numeración de cortes.
  *Acepta*: el ejemplo se ve como las capturas 1 y 7 (con estilo propio), en claro y
  oscuro.
- [x] **Etapa 6 — Resultados**: Resumen con pestañas, Secuencia de cortes, Corte
  guiado, tarjeta de progreso con "Usar este esquema", modal de Ajustes.
  *Acepta*: los números del resumen cuadran con `stats.ts` (pruebas); la secuencia
  reproduce el plano corte por corte.
- [x] **Etapa 7 — IA y compartir**: `public/llms.txt`, `AiModal`, copiar links,
  abrir link pegado.
  *Acepta*: un link escrito a mano siguiendo `llms.txt` carga el proyecto.
- [x] **Etapa 8 — Móvil, impresión y pulido**: pestañas móviles, modales a pantalla
  completa, pellizco, impresión/PDF, accesibilidad (foco visible, aria, contraste),
  README.
  *Acepta*: revisión en 390 px y 1440 px, claro y oscuro, sin desbordes; build final
  < 1 MB sin contar el `.wasm`.
- [x] **Pulido visual — Blueprint**. Paletas del plano e interfaz, cuadrícula con
  zoom, cotas con marcas diagonales, rayados, corte guiado e impresión con tinta azul.
  *Acepta*: el ejemplo calculado se verifica en 1440 × 900 y 390 × 844, en ambos
  temas, con capturas en `docs/revision/`. Pasan `pnpm check` y `pnpm build`.
- [x] **Corrección de legibilidad del plano**. Texto y líneas de tamaño fijo en
  pantalla, cotas ocultas consultables, números de corte con detección de solapes
  y ajuste automático al ancho con un mínimo de 240 px por tablero.
  *Acepta*: pruebas de colocación de etiquetas y verificación con Playwright en
  1440 × 900 y 390 × 844, en ambos temas. Capturas en
  `docs/revision/legibilidad-*.png`. Pasan `pnpm check` y `pnpm build`.
- [x] **Orientación del plano**. El botón «Girar plano» alterna entre automática,
  horizontal y vertical. La preferencia se guarda en `corto:view`. El plano
  adapta cotas, veta y cortes a la orientación elegida. El informe se imprime
  en apaisado con los tableros horizontales.
  *Acepta*: pruebas de ida y vuelta, cortes y cotas. Playwright verifica los tres
  modos en 1440 × 900 y 390 × 844, con capturas en `docs/revision/girar-*.png`.
  Pasan `pnpm check` y `pnpm build`.
- [x] **Etapa 9 — Comentarios de usuarios**. Corrige lo que reportó un usuario que
  llegó desde Reddit. Todos los textos nuevos van en los 5 diccionarios
  (`es`, `en`, `pt`, `fr`, `de`), y `es` es la referencia.

  **9.1 Grosor del disco y unidades** (errores que se descubren en la sierra)
  - `model.ts`: agrega `defaultKerf(unitsPerMeter)` = `0.003 * unitsPerMeter`
    (3 mm en la unidad del proyecto, o sea 0,3 cm con la unidad por defecto).
  - Al leer un proyecto (link legible, `#z=`, `.corto.json`, localStorage) que trae
    `um` o `unitsPerMeter` pero no trae kerf, usa `defaultKerf(um)`, no 0.3.
    `readable.ts` hoy deja 0.3 aunque llegue `um=1000`.
  - **Modal de Ajustes**: si «Unidades por metro» cambia al guardar, multiplica por
    `nuevo / anterior` todo lo que es longitud de ajuste: kerf, sobrante mínimo,
    saneado (4 lados), sobresaliente de canto y grosor de cada canto
    (`edgeBands[].thickness`). Esto se hace sin preguntar.
    Si hay piezas o tableros, aparece bajo el campo un Switch «Convertir también
    las medidas de piezas y tableros», encendido por defecto, con una ayuda corta:
    «Apágalo si las medidas ya estaban escritas en la nueva unidad». Si está
    encendido se escalan también `length` y `width` de piezas y tableros (y se
    borra `cellText` de esos campos). Todo el cambio es una sola acción de deshacer.
    La lógica de escalado va en una función pura `convertUnits(project, factor,
    { rows })` en `lib/`, con pruebas.
  - **Barra de opciones, campo Grosor de disco**: debajo o al lado, un aviso en
    `--warning` cuando el kerf en mm (`kerf * 1000 / unitsPerMeter`) sea > 0 y < 1,
    o > 10. Texto: «0,3 mm es muy fino para un disco. ¿Querías decir 3 mm?» con un
    botón «Usar 3» que multiplica (o divide, si es > 10) por 10. Un kerf de 0 no
    avisa. Usa el formato de número del proyecto y la unidad real.
  - `public/llms.txt`: explica que si se da `um` sin `k`, el grosor por defecto
    son 3 mm en esa unidad, y pide escribir siempre `k` en la misma unidad.

  **9.2 Links con `p=` o `s=` repetidos**
  - `readable.ts`: usa `params.getAll("p")` y `params.getAll("s")` y suma las
    filas de todos, en orden. Para el resto de claves sigue valiendo la última.
  - `llms.txt`: cambia la nota de claves repetidas: `p` y `s` repetidos se suman;
    se recomienda igual una sola `p` con filas separadas por `;`.
  - Pruebas: `#p=10x10x1&p=20x20x2&s=100x100x1` da 2 piezas y 1 tablero.

  **9.3 Aviso de piezas sin colocar con la causa real**
  - Antes de calcular (`preflight.ts`), con materiales activos, detecta los grupos
    de piezas cuyo material no tiene ningún tablero activo. No bloquees el cálculo
    si otros grupos sí tienen tablero; guarda la lista para el aviso.
  - Detecta también piezas que no caben en ningún tablero de su material, ni
    rotadas cuando la veta lo permite (cuenta saneado y kerf igual que el adapter).
  - Al terminar, en lugar de `app.unplaced` genérico, muestra el primer motivo que
    aplique, con números y nombres:
    - «2 piezas son de «Roble», y no hay tableros de ese material. Agrega uno o
      cambia el material.» (si hay varios materiales, los lista separados por coma)
    - «La pieza «Puerta» (250 × 60) no cabe en ningún tablero de «MDF».»
    - Si ninguno aplica: «No alcanzan los tableros: faltan N piezas. Agrega más
      tableros o aumenta la cantidad.»
  - Si ningún grupo tiene tablero, el error previo existente (`preflight.noStock`)
    también nombra los materiales sin tablero.
  - La lógica es una función pura (`explainUnplaced` o similar) con pruebas.

  **9.4 Unidades visibles**
  - **Tablas de Paneles y Stock**: los encabezados Largo y Ancho usan `withUnit`
    («Largo (cm)»). Si la unidad no es conocida, quedan sin paréntesis.
  - **Resumen** (pestañas Total y Tablero): áreas con «m²» (convertidas con
    `unitsPerMeter`), longitudes de corte y de canto con «m», el resto de medidas
    con la unidad del proyecto. Revisa que la impresión (`PrintReport`,
    `PrintList`) use las mismas unidades.
  - Ajustes: «Unidades por metro» muestra al lado la unidad detectada
    («= mm», «= cm»…), o «unidad personalizada» si no se reconoce.

  **9.5 Primera visita**
  - **WelcomeModal**: segundo botón, principal, «Probar un ejemplo». Carga el
    ejemplo «Cocina» de `llms.txt` (constante en `lib/`, no lee el archivo en
    ejecución), cierra el modal, marca `prefs.welcomed` y lanza el cálculo. El
    botón actual queda como secundario «Empezar vacío».
  - **Tablas vacías**: cuando Paneles no tiene filas, muestra en el cuerpo de la
    tabla un texto corto y un enlace-botón «Cargar un ejemplo» que hace lo mismo.
    Si el proyecto actual tiene datos, cargar el ejemplo pide confirmación.
  - **Fila «+» de PieceGrid**: un solo clic (o toque) crea la fila y entra a
    editar la primera celda (Largo) con el cursor listo para escribir. Enter
    sigue llevando a la siguiente celda como ahora. Vale igual para Stock.

  *Acepta*: pruebas Vitest de `convertUnits`, kerf por defecto con `um`, `p=`
  repetidos y `explainUnplaced`; Playwright (con `timeout`, en 1440 × 900 y
  390 × 844) comprueba: «Probar un ejemplo» deja el plano calculado; un clic en
  «+» deja un input enfocado; cambiar a 1000 unidades por metro convierte 0.3 en
  3; encabezados con unidad. Capturas en `docs/revision/etapa9-*.png`. Pasan
  `pnpm check` y `pnpm build`.
