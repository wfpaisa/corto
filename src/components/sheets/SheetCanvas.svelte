<script lang="ts">
  import { tick } from "svelte";
  import { SvelteMap } from "svelte/reactivity";
  import { sheetCuts, type Cut } from "$lib/cuts";
  import type { Project, Stock } from "$lib/model";
  import type { Layout, PlacedPanel, SheetLayout } from "$lib/solver/adapter";
  import Icon from "../Icon.svelte";
  import CanvasToolbar from "./CanvasToolbar.svelte";
  import SheetView from "./SheetView.svelte";

  let {
    layout,
    project,
    selectedId,
    locked = $bindable(false),
    clear,
    select,
  }: {
    layout: Layout | null;
    project: Project;
    selectedId?: string;
    locked?: boolean;
    clear: () => void;
    select: (id: string) => void;
  } = $props();

  let viewport: HTMLDivElement;
  let viewportWidth = $state(0);
  let zoom = $state(1);
  let textScale = $state(1);
  let colors = $state(true);
  let dimensions = $state(true);
  let numbers = $state(false);
  let hoveredPiece = $state.raw<PlacedPanel | null>(null);
  let dragging = $state(false);
  const pointers = new SvelteMap<number, { x: number; y: number }>();
  let gesture = false;
  let start: { x: number; y: number } | undefined;

  const boardWidth = $derived(Math.max(100, viewportWidth - 32));
  const formatter = $derived(
    new Intl.NumberFormat("es", {
      maximumFractionDigits: project.settings.decimals,
    }),
  );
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
  const widest = $derived(
    sheets.reduce((max, { stock }) => Math.max(max, stock.length), 0),
  );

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
        count: number;
        cuts: Cut[];
      }
    >();
    layout?.sheets.forEach((sheet, index) => {
      const board = boards.get(sheet.stockId);
      if (!board) return;
      const cuts = sheetCuts(sheet, index);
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
      if (group) group.count++;
      else groups.set(key, { sheet, stock: board, index, count: 1, cuts });
    });
    return [...groups.values()];
  }

  const hovered = $derived.by(() => {
    const piece = hoveredPiece;
    return piece && sheets.some(({ sheet }) => sheet.panels.includes(piece))
      ? piece
      : null;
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
    const next = Math.min(8, Math.max(0.25, zoom * factor));
    const ratio = next / zoom;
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
  }

  function pointerUp(event: PointerEvent) {
    pointers.delete(event.pointerId);
    if (!pointers.size) dragging = false;
  }
</script>

<CanvasToolbar
  bind:locked
  bind:colors
  bind:dimensions
  bind:numbers
  bind:textScale
  hasLayout={!!layout}
  {zoom}
  {adjustZoom}
  {fit}
  {clear}
/>

<!-- svelte-ignore a11y_no_noninteractive_tabindex (Permite desplazar el plano con el teclado.) -->
<div
  class="viewport"
  class:has-sheets={sheets.length}
  class:dragging
  bind:this={viewport}
  bind:clientWidth={viewportWidth}
  role="region"
  aria-label="Vista de tableros"
  tabindex={sheets.length ? 0 : undefined}
  onpointerdown={pointerDown}
  onpointermove={pointerMove}
  onpointerup={pointerUp}
  onpointercancel={pointerUp}
  onpointerleave={(event) => {
    if (!viewport.hasPointerCapture(event.pointerId)) pointerUp(event);
  }}
  onlostpointercapture={pointerUp}
  onclickcapture={(event) => {
    if (gesture && event.detail) event.stopPropagation();
  }}
>
  {#if layout?.unplaced.length}
    <div class="unplaced">
      <h3><Icon name="alert-02" size={17} /> Piezas no colocadas</h3>
      <ul>
        {#each layout.unplaced as { panelId, count } (panelId)}
          {@const panel = panels.get(panelId)?.panel}
          {#if panel}
            <li>
              {count} × {formatter.format(panel.length)} × {formatter.format(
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
      <h3>Sin plano de corte</h3>
      <p>Agrega paneles y tableros en stock. Luego pulsa Calcular.</p>
    </div>
  {:else}
    <div class="sheets">
      {#each sheets as { sheet, stock, index, count, cuts } (index)}
        <SheetView
          {sheet}
          {stock}
          {index}
          {count}
          {panels}
          cuts={numbers ? cuts : []}
          width={58 + ((boardWidth - 58) * stock.length) / widest}
          {zoom}
          {textScale}
          format={formatter.format}
          {colors}
          {dimensions}
          labels={project.options.labels}
          grain={project.options.grain}
          {hovered}
          {selectedId}
          hover={(piece) => {
            if (!dragging) hoveredPiece = piece;
          }}
          {select}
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
    padding: var(--sp-16);
    background-color: var(--bg-drawing);
    background-image:
      linear-gradient(var(--drawing-grid) 1px, transparent 1px),
      linear-gradient(90deg, var(--drawing-grid) 1px, transparent 1px);
    background-size: 24px 24px;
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
    color: var(--text-secondary);
    text-wrap: balance;
  }
  .board-outline {
    width: 6.5rem;
    height: 4.25rem;
    margin: 0 auto var(--sp-24);
    border: 1px solid var(--accent);
    background: var(--accent-soft);
    outline: 1px dashed var(--border-strong);
    outline-offset: 4px;
  }
  @media (width < 768px) {
    .viewport {
      max-height: calc(100dvh - 14rem - env(safe-area-inset-bottom));
    }
  }
  @media print {
    .viewport {
      overflow: visible;
      max-height: none;
      padding: 0;
      background: white;
    }
    .sheets {
      display: block;
      width: auto;
    }
  }
</style>
