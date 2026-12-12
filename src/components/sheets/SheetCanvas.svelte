<script lang="ts">
  import { t } from "$lib/i18n/index.svelte";
  import { prefs } from "$lib/prefs.svelte";
  import { tick, untrack } from "svelte";
  import { SvelteMap } from "svelte/reactivity";
  import type { Cut } from "$lib/cuts";
  import { SHEET_GUTTER_PX, SHEET_PADDING_PX } from "$lib/labels";
  import { measurementFormat } from "$lib/dimensions";
  import { store } from "$lib/store.svelte";
  import type { Project, Stock } from "$lib/model";
  import type { Layout, PlacedPanel, SheetLayout } from "$lib/solver/adapter";
  import {
    boardView,
    resolveOrientation,
    type ViewPreference,
  } from "$lib/viewTransform";
  import type { Snippet } from "svelte";
  import Icon from "../Icon.svelte";
  import CanvasToolbar from "./CanvasToolbar.svelte";
  import SheetView from "./SheetView.svelte";
  import { bandColors } from "$lib/edges";

  let {
    title,
    layout,
    fitRequest,
    project,
    settings,
    activeCut,
    cuts,
    selectedId,
    locked = $bindable(false),
    clear,
    select,
  }: {
    title?: Snippet;
    layout: Layout | null;
    fitRequest: number;
    project: Project;
    settings: Project["settings"];
    activeCut?: Cut;
    cuts: Cut[];
    selectedId?: string;
    locked?: boolean;
    clear: () => void;
    select: (id: string) => void;
  } = $props();

  let viewport: HTMLDivElement;
  let viewportWidth = $state(0);
  let viewportHeight = $state(0);
  let zoom = $state(prefs.zoom);
  let textScale = $state(prefs.textScale);
  let colors = $state(prefs.colors);
  let dimensions = $state(prefs.dimensions);
  let numbers = $state(prefs.numbers);
  $effect(() => {
    Object.assign(prefs, { zoom, textScale, colors, dimensions, numbers });
  });
  const viewKey = "corto:view";
  const nextOrientation: Record<ViewPreference, ViewPreference> = {
    auto: "horizontal",
    horizontal: "vertical",
    vertical: "auto",
  };
  let orientation = $state(readOrientation());
  const drawingOrientation = $derived(
    resolveOrientation(orientation, viewportWidth, viewportHeight),
  );
  let hoveredPiece = $state.raw<PlacedPanel | null>(null);
  let dragging = $state(false);
  const pointers = new SvelteMap<number, { x: number; y: number }>();
  let gesture = false;
  let start: { x: number; y: number } | undefined;

  const minBoardWidth = 240;
  const svgMargins = SHEET_PADDING_PX + SHEET_GUTTER_PX;
  // Título del tablero y su separación, por encima del SVG.
  const sheetHeaderPx = 40;
  const fitBoardWidth = $derived.by(() => {
    const byWidth = viewportWidth - 32 - svgMargins;
    const tallest = drawings.reduce(
      (max, { board }) => Math.max(max, board.height),
      0,
    );
    // Que el tablero más alto quepa entero en el alto visible, sin scroll.
    const byHeight =
      tallest && widest
        ? ((viewportHeight - 32 - svgMargins - sheetHeaderPx) * widest) /
          tallest
        : byWidth;
    return Math.max(minBoardWidth, Math.min(byWidth, byHeight));
  });
  const minZoom = $derived(minBoardWidth / fitBoardWidth);
  const currentZoom = $derived(Math.max(minZoom, zoom));
  /**
   * Cuadrícula adaptable: el paso fino se mantiene entre 10 y 50 px multiplicando o
   * dividiendo por 5, y sus líneas aparecen poco a poco. Al cruzar el límite, las
   * líneas finas pasan a ser las gruesas con la misma intensidad, sin saltos.
   */
  const gridStep = $derived.by(() => {
    let step = 12 * currentZoom;
    while (step < 10) step *= 5;
    while (step >= 50) step /= 5;
    return step;
  });
  const gridFade = $derived(Math.log(gridStep / 10) / Math.log(5));
  const format = $derived(measurementFormat(settings));
  const edgeColors = $derived(
    project.options.edging ? bandColors(project.edgeBands) : undefined,
  );
  const cutsBySheet = $derived.by(() => {
    const groups = layout?.sheets.map(() => [] as Cut[]) ?? [];
    for (const cut of cuts) groups[cut.sheetIndex].push(cut);
    return groups;
  });
  const panels = $derived(
    new Map(
      project.panels.map((panel, i) => [panel.id, { panel, color: i % 12 }]),
    ),
  );
  const sheets = $derived(
    groupSheets(
      layout,
      project.stock,
      project.options.grain,
      10 ** project.settings.decimals,
    ),
  );
  const drawings = $derived(
    sheets.map((group) => ({
      ...group,
      board: boardView(
        group.stock.length,
        group.stock.width,
        drawingOrientation,
      ),
    })),
  );
  const widest = $derived(
    drawings.reduce((max, { board }) => Math.max(max, board.width), 0),
  );

  function readOrientation(): ViewPreference {
    try {
      const saved = localStorage.getItem(viewKey);
      if (saved === "horizontal" || saved === "vertical") return saved;
    } catch {
      // La preferencia se puede cambiar aunque el navegador impida guardarla.
    }
    return "auto";
  }

  function rotate() {
    orientation = nextOrientation[orientation];
    try {
      localStorage.setItem(viewKey, orientation);
    } catch {
      // El cambio sigue disponible durante la sesión.
    }
  }

  function groupSheets(
    layout: Layout | null,
    stock: Stock[],
    grain: boolean,
    factor: number,
  ) {
    const boards = new Map(
      stock.map((row) => [
        row.id,
        {
          ...row,
          length: Math.round(row.length * factor) / factor,
          width: Math.round(row.width * factor) / factor,
        },
      ]),
    );
    const groups = new SvelteMap<
      string,
      {
        sheet: SheetLayout;
        stock: Stock;
        index: number;
        indices: number[];
        cuts: Cut[];
      }
    >();
    layout?.sheets.forEach((sheet, index) => {
      const board = boards.get(sheet.stockId);
      if (!board) return;
      const cuts = cutsBySheet[index];
      // Dos árboles pueden representar el mismo esquema con nodos de una sola rama.
      const pieces = sheet.panels
        .map(({ x, y, width, height, panelId, rotated }) =>
          JSON.stringify([
            x,
            y,
            width,
            height,
            panelId,
            grain && panels.get(panelId)?.panel.grain !== "none" && rotated,
          ]),
        )
        .sort();
      const offcuts = sheet.offcuts
        .map(({ x, y, width, height, waste }) =>
          JSON.stringify([x, y, width, height, waste]),
        )
        .sort();
      const key = JSON.stringify([
        board.length,
        board.width,
        board.grain,
        board.material,
        board.label,
        pieces,
        offcuts,
        cuts.map(({ axis, origin, at, length }) => [
          axis,
          origin.x,
          origin.y,
          at,
          length,
        ]),
      ]);
      const group = groups.get(key);
      if (group) group.indices.push(index);
      else
        groups.set(key, { sheet, stock: board, index, indices: [index], cuts });
    });
    return [...groups.values()];
  }

  const hovered = $derived.by(() => {
    const piece = hoveredPiece;
    return piece && sheets.some(({ sheet }) => sheet.panels.includes(piece))
      ? piece
      : null;
  });

  /** Al elegir una fila, si ninguna de sus piezas está a la vista, lleva el plano a la primera. */
  function revealPanel(id: string) {
    if (!viewport || store.ui.guiding) return;
    const pieces = [
      ...viewport.querySelectorAll<SVGGElement>(
        `.piece[data-panel-id="${CSS.escape(id)}"]`,
      ),
    ];
    if (!pieces.length) return;
    const view = viewport.getBoundingClientRect();
    const visible = pieces.some((piece) => {
      const rect = piece.getBoundingClientRect();
      return (
        rect.bottom > view.top &&
        rect.top < view.bottom &&
        rect.right > view.left &&
        rect.left < view.right
      );
    });
    if (visible) return;
    const rect = pieces[0].getBoundingClientRect();
    viewport.scrollTo({
      top: viewport.scrollTop + rect.top - view.top - view.height / 3,
      left: viewport.scrollLeft + rect.left - view.left - view.width / 3,
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "auto"
        : "smooth",
    });
  }

  const selectedStock = $derived(
    store.selection?.table === "stock" ? store.selection.rowId : undefined,
  );

  /** Al elegir una fila de stock, si ninguno de sus tableros está a la vista, lleva el plano al primero. */
  $effect(() => {
    if (!selectedStock) return;
    untrack(() =>
      requestAnimationFrame(() => {
        if (!viewport || store.ui.guiding) return;
        const sheets = [
          ...viewport.querySelectorAll<HTMLElement>(".sheet.stock-selected"),
        ];
        if (!sheets.length) return;
        const view = viewport.getBoundingClientRect();
        const visible = sheets.some((sheet) => {
          const rect = sheet.getBoundingClientRect();
          const shown =
            Math.min(rect.bottom, view.bottom) - Math.max(rect.top, view.top);
          return shown >= Math.min(rect.height, view.height) / 2;
        });
        if (visible) return;
        const rect = sheets[0].getBoundingClientRect();
        viewport.scrollTo({
          top: viewport.scrollTop + rect.top - view.top - 16,
          behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
            ? "auto"
            : "smooth",
        });
      }),
    );
  });

  $effect(() => {
    const id = selectedId;
    if (id) untrack(() => requestAnimationFrame(() => revealPanel(id)));
  });

  function reportVisibleSheet() {
    if (!viewport?.clientWidth || !viewport.clientHeight || store.ui.guiding)
      return;
    const view = viewport.getBoundingClientRect();
    let mostVisible = 0;
    let visible: (typeof sheets)[number] | undefined;
    for (const element of viewport.querySelectorAll<HTMLElement>(
      "[data-sheet]",
    )) {
      const rect = element.getBoundingClientRect();
      const area =
        Math.max(
          0,
          Math.min(view.bottom, rect.bottom) - Math.max(view.top, rect.top),
        ) *
        Math.max(
          0,
          Math.min(view.right, rect.right) - Math.max(view.left, rect.left),
        );
      if (area <= mostVisible) continue;
      mostVisible = area;
      visible = sheets.find(
        ({ index }) => index === Number(element.dataset.sheet),
      );
    }
    if (visible && !visible.indices.includes(store.ui.sheetIndex))
      store.ui.sheetIndex = visible.index;
  }

  $effect(() => {
    // La petición se vuelve a aplicar al abrir el plano en móvil.
    const request = store.ui.sheetRequest;
    if (!viewportWidth || !viewportHeight || !drawings.length) return;
    const target = untrack(() => store.ui.sheetIndex);
    const group = drawings.find(({ indices }) => indices.includes(target));
    if (!group) return;
    let cancelled = false;
    void tick().then(() => {
      if (
        cancelled ||
        !viewport.clientWidth ||
        store.ui.sheetRequest !== request
      )
        return;
      const element = viewport.querySelector(`[data-sheet="${group.index}"]`);
      if (!element) return;
      const cut =
        activeCut?.sheetIndex === target
          ? element.querySelector("[data-active-cut]")
          : null;
      const view = viewport.getBoundingClientRect();
      const rect = (cut ?? element).getBoundingClientRect();
      viewport.scrollTo({
        top:
          viewport.scrollTop +
          rect.top -
          view.top -
          (cut ? (view.height - rect.height) / 2 : 12),
        left: cut
          ? viewport.scrollLeft +
            rect.left -
            view.left -
            (view.width - rect.width) / 2
          : 0,
      });
    });
    return () => {
      cancelled = true;
    };
  });

  async function adjustZoom(
    factor: number,
    x?: number,
    y?: number,
    previousX = x,
    previousY = y,
  ) {
    const box = viewport.getBoundingClientRect();
    const anchorX = (x ?? box.left + box.width / 2) - box.left;
    const anchorY = (y ?? box.top + box.height / 2) - box.top;
    const originX = previousX === undefined ? anchorX : previousX - box.left;
    const originY = previousY === undefined ? anchorY : previousY - box.top;
    const next = Math.min(8, Math.max(minZoom, currentZoom * factor));
    const ratio = next / currentZoom;
    const left = (viewport.scrollLeft + originX) * ratio - anchorX;
    const top = (viewport.scrollTop + originY) * ratio - anchorY;
    zoom = next;
    await tick();
    viewport.scrollTo(left, top);
  }

  function fit() {
    zoom = 1;
    viewport.scrollTo(0, viewport.scrollTop);
  }

  // Un plano nuevo empieza arriba a la izquierda, con el zoom que eligió la persona.
  $effect(() => {
    if (!fitRequest) return;
    viewport.scrollTo(0, 0);
  });

  function wheel(event: WheelEvent) {
    if (!event.ctrlKey || !sheets.length) return;
    event.preventDefault();
    const delta =
      event.deltaY *
      (event.deltaMode === 1
        ? 16
        : event.deltaMode === 2
          ? viewport.clientHeight
          : 1);
    void adjustZoom(Math.exp(-delta / 300), event.clientX, event.clientY);
  }

  $effect(() => {
    if (!viewportWidth) return;
    const element = viewport;
    element.addEventListener("wheel", wheel, { passive: false });
    return () => element.removeEventListener("wheel", wheel);
  });

  function pointerDown(event: PointerEvent) {
    if ((!sheets.length || event.button !== 0) && event.pointerType !== "touch")
      return;
    const point = { x: event.clientX, y: event.clientY };
    if (!pointers.size) {
      gesture = false;
      start = point;
    }
    pointers.set(event.pointerId, point);
  }

  function pointerMove(event: PointerEvent) {
    const previous = pointers.get(event.pointerId);
    if (!previous || !start) return;
    const point = { x: event.clientX, y: event.clientY };
    const other = [...pointers].find(([id]) => id !== event.pointerId)?.[1];
    if (other) {
      const distance = Math.hypot(previous.x - other.x, previous.y - other.y);
      const factor =
        Math.hypot(point.x - other.x, point.y - other.y) /
        Math.max(1, distance);
      void adjustZoom(
        factor,
        (point.x + other.x) / 2,
        (point.y + other.y) / 2,
        (previous.x + other.x) / 2,
        (previous.y + other.y) / 2,
      );
    } else if (
      gesture ||
      Math.hypot(point.x - start.x, point.y - start.y) >= 5
    ) {
      viewport.scrollBy(previous.x - point.x, previous.y - point.y);
    } else {
      return;
    }
    if (!viewport.hasPointerCapture(event.pointerId))
      viewport.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId, point);
    dragging = gesture = true;
    hoveredPiece = null;
    store.ui.hoveredPanel = null;
  }

  function pointerUp(event: PointerEvent) {
    pointers.delete(event.pointerId);
    if (!pointers.size) dragging = false;
  }
</script>

<CanvasToolbar
  {title}
  bind:locked
  bind:colors
  bind:dimensions
  bind:numbers
  bind:textScale
  hasLayout={!!layout}
  zoom={currentZoom}
  {minZoom}
  {orientation}
  {rotate}
  {adjustZoom}
  {fit}
  {clear}
/>

<!-- svelte-ignore a11y_no_noninteractive_tabindex (Permite desplazar el plano con el teclado.) -->
<div
  class="viewport"
  class:has-sheets={sheets.length}
  class:dragging
  style:--grid-step={`${gridStep}px`}
  style:--grid-fade={gridFade.toFixed(3)}
  bind:this={viewport}
  bind:clientWidth={viewportWidth}
  bind:clientHeight={viewportHeight}
  class:guiding={store.ui.guiding}
  onscroll={reportVisibleSheet}
  role="region"
  aria-label={t("canvas.label")}
  tabindex={sheets.length ? 0 : undefined}
  onpointerdown={pointerDown}
  onpointermove={pointerMove}
  onpointerup={pointerUp}
  onpointercancel={pointerUp}
  onpointerleave={(event) => {
    if (!viewport.hasPointerCapture(event.pointerId)) pointerUp(event);
  }}
  onlostpointercapture={(event) => {
    // En táctil el dedo nace capturado por la pieza; al pasar la captura al
    // visor, ese aviso sube hasta aquí y no debe contar como soltar el dedo.
    if (event.target === viewport) pointerUp(event);
  }}
  onclickcapture={(event) => {
    if (gesture && event.detail) event.stopPropagation();
  }}
>
  {#if layout?.unplaced.length}
    <div class="unplaced">
      <h3><Icon name="alert-02" size={17} /> {t("canvas.unplaced")}</h3>
      <ul>
        {#each layout.unplaced as { panelId, count } (panelId)}
          {@const panel = panels.get(panelId)?.panel}
          {#if panel}
            <li>
              {count} × {format.dimensions(
                panel.length,
                panel.width,
              )}{#if project.options.labels && panel.label}
                · {panel.label}{/if}{#if project.options.materials && panel.material}
                · {panel.material}{/if}
            </li>
          {/if}
        {/each}
      </ul>
    </div>
  {/if}
  {#if !layout}
    <div class="empty">
      <div class="board-outline" aria-hidden="true"></div>
      <h3>{t("canvas.empty.title")}</h3>
      <p>{t("canvas.empty.text")}</p>
    </div>
  {:else}
    <div class="sheets">
      {#each drawings as { sheet, stock, board, index, indices, cuts } (index)}
        {@const focused =
          activeCut && indices.includes(activeCut.sheetIndex)
            ? activeCut
            : undefined}
        {@const displayIndex =
          focused?.sheetIndex ??
          (indices.includes(store.ui.sheetIndex) ? store.ui.sheetIndex : index)}
        <SheetView
          {sheet}
          {stock}
          {board}
          material={project.options.materials}
          stockSelected={stock.id === selectedStock}
          {index}
          {displayIndex}
          count={indices.length}
          {panels}
          {cuts}
          showCuts={numbers}
          activeCut={focused}
          guiding={store.ui.guiding}
          pastSheet={indices.every(
            (sheetIndex) => sheetIndex < (activeCut?.sheetIndex ?? 0),
          )}
          width={svgMargins +
            Math.max(
              minBoardWidth,
              (fitBoardWidth * currentZoom * board.width) / widest,
            )}
          {textScale}
          format={format.number}
          formatDimensions={format.dimensions}
          {colors}
          {dimensions}
          labels={project.options.labels}
          grain={project.options.grain}
          {edgeColors}
          {hovered}
          {selectedId}
          linkedId={store.ui.hoveredPanel ?? undefined}
          hover={(piece) => {
            if (!dragging && !store.ui.guiding) {
              hoveredPiece = piece;
              store.ui.hoveredPanel = piece?.panelId ?? null;
            }
          }}
          select={(id) => {
            if (!store.ui.guiding) {
              store.ui.sheetIndex = displayIndex;
              select(id);
            }
          }}
        />
      {/each}
    </div>
  {/if}
</div>

<style>
  .viewport {
    flex: 1;
    min-height: 23rem;
    max-height: calc(100dvh - 11rem);
    overflow: auto;
    scrollbar-gutter: stable;
    padding: var(--sp-16);
    --grid-major-step: calc(var(--grid-step) * 5);
    --grid-minor: color-mix(
      in srgb,
      var(--bp-grid-major) calc(var(--grid-fade) * 100%),
      transparent
    );
    color: var(--bp-ink);
    background-color: var(--bp-bg);
    background-image:
      linear-gradient(var(--bp-grid-major) 1px, transparent 1px),
      linear-gradient(90deg, var(--bp-grid-major) 1px, transparent 1px),
      linear-gradient(var(--grid-minor) 1px, transparent 1px),
      linear-gradient(90deg, var(--grid-minor) 1px, transparent 1px),
      radial-gradient(ellipse at 45% 36%, var(--bp-bg-center), var(--bp-bg));
    background-size:
      var(--grid-major-step) var(--grid-major-step),
      var(--grid-major-step) var(--grid-major-step),
      var(--grid-step) var(--grid-step),
      var(--grid-step) var(--grid-step),
      100% 100%;
    background-attachment: local, local, local, local, scroll;
  }
  .has-sheets {
    touch-action: none;
    cursor: grab;
  }
  .dragging,
  .dragging :global(.piece) {
    cursor: grabbing;
  }
  .sheets {
    display: grid;
    justify-items: start;
    width: max-content;
    gap: 2.75rem;
  }
  .unplaced {
    position: sticky;
    left: var(--sp-16);
    max-width: 32rem;
    margin-block-end: var(--sp-16);
    padding: var(--sp-8) var(--sp-12);
    color: var(--warning);
    background: var(--warning-bg);
    border: 1px solid currentColor;
    border-radius: var(--radius-md);
  }
  .unplaced h3 {
    display: flex;
    align-items: center;
    gap: var(--sp-6);
    font-size: var(--text-sm);
  }
  .unplaced ul {
    margin: var(--sp-4) 0 0;
    padding-inline-start: var(--sp-20);
  }
  .empty {
    display: grid;
    min-height: 100%;
    place-content: center;
    text-align: center;
  }
  .empty h3 {
    font-size: clamp(1.25rem, 2vw, 1.625rem);
    letter-spacing: -0.025em;
  }
  .empty p {
    max-width: 34ch;
    margin: var(--sp-8) auto 0;
    color: var(--bp-text-soft);
    text-wrap: balance;
  }
  .board-outline {
    width: 6.5rem;
    height: 4.25rem;
    margin: 0 auto var(--sp-24);
    border: 1px solid var(--bp-ink);
    background: var(--bp-fill);
    outline: 1px dashed var(--bp-ink-soft);
    outline-offset: 4px;
  }
  @media (width >= 1024px) {
    .viewport {
      min-height: 0;
      max-height: none;
    }
  }
  @media (width < 768px) {
    .viewport {
      max-height: calc(100dvh - 14rem - env(safe-area-inset-bottom));
    }
    .viewport.guiding {
      min-height: 12rem;
      max-height: max(
        12rem,
        calc(100dvh - 18rem - env(safe-area-inset-bottom))
      );
    }
  }
</style>
