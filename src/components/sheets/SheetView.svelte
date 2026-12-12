<script lang="ts">
  import { onMount } from "svelte";
  import { SvelteMap } from "svelte/reactivity";
  import {
    centeredBox,
    placeCutBadge,
    placeRectLabels,
    SHEET_GUTTER_PX,
    SHEET_PADDING_PX,
  } from "$lib/labels";
  import type { Cut } from "$lib/cuts";
  import type { Panel, Stock } from "$lib/model";
  import type { PlacedPanel, Rect, SheetLayout } from "$lib/solver/adapter";
  import { type boardView, viewCut, viewRect } from "$lib/viewTransform";
  import { edgeSides, viewSides } from "$lib/edges";
  import { t } from "$lib/i18n/index.svelte";

  let {
    sheet,
    stock,
    board,
    panels,
    cuts: sourceCuts,
    showCuts,
    activeCut: sourceCut,
    guiding = false,
    pastSheet = false,
    count = 1,
    index,
    displayIndex = index,
    width,
    textScale = 1,
    format,
    formatDimensions,
    colors,
    dimensions,
    labels,
    grain,
    material = true,
    stockSelected = false,
    edgeColors,
    hovered = null,
    selectedId,
    linkedId,
    hover,
    select,
  }: {
    sheet: SheetLayout;
    stock: Stock;
    board: ReturnType<typeof boardView>;
    panels: Map<string, { panel: Panel; color: number }>;
    cuts: Cut[];
    showCuts: boolean;
    activeCut?: Cut;
    guiding?: boolean;
    pastSheet?: boolean;
    displayIndex?: number;
    count?: number;
    index: number;
    width: number;
    textScale?: number;
    format: (value: number) => string;
    formatDimensions: (length: number, width: number) => string;
    colors: boolean;
    dimensions: boolean;
    labels: boolean;
    grain: boolean;
    /** Con Materiales apagado el tablero puede llevar piezas de cualquier material. */
    material?: boolean;
    /** La fila de stock de este tablero está elegida en la tabla. */
    stockSelected?: boolean;
    edgeColors?: ReadonlyMap<string, string>;
    hovered?: PlacedPanel | null;
    selectedId?: string;
    /** Panel resaltado desde la tabla (fila bajo el puntero). */
    linkedId?: string;
    hover?: (panel: PlacedPanel | null) => void;
    select?: (id: string) => void;
  } = $props();

  const id = $props.id();
  const boardWidth = $derived(board.width);
  const boardHeight = $derived(board.height);
  const cuts = $derived(sourceCuts.map((cut) => viewCut(cut, board.transpose)));
  const activeCut = $derived(sourceCut && viewCut(sourceCut, board.transpose));
  const offcuts = $derived(
    sheet.offcuts.map(
      (rect) => [rect, viewRect(rect, board.transpose)] as const,
    ),
  );
  const pieces = $derived(
    sheet.panels.map(
      (rect) => [rect, viewRect(rect, board.transpose)] as const,
    ),
  );
  const geometry = $derived(new Map<Rect, Rect>([...offcuts, ...pieces]));
  const unit = $derived(
    boardWidth / (width - SHEET_PADDING_PX - SHEET_GUTTER_PX),
  );
  const fontPx = $derived(Math.max(10, 12 * textScale));
  const font = $derived(unit * fontPx);
  const pad = $derived(unit * SHEET_PADDING_PX);
  const gutter = $derived(unit * SHEET_GUTTER_PX);
  const boardHeightPx = $derived(
    boardHeight / unit + SHEET_PADDING_PX + SHEET_GUTTER_PX,
  );
  let metrics = $state.raw<{
    context: CanvasRenderingContext2D;
    family: string;
  }>();
  let revealed = $state.raw<Rect | null>(null);

  onMount(() => {
    const context = document.createElement("canvas").getContext("2d");
    if (context) {
      const family = getComputedStyle(
        document.documentElement,
      ).getPropertyValue("--bp-font");
      metrics = { context, family };
    }
  });

  function measureText(text: string, weight = 400) {
    let widthPx = text.length * fontPx * 0.65;
    if (metrics) {
      metrics.context.font = `${weight} ${fontPx}px ${metrics.family}`;
      widthPx = metrics.context.measureText(text).width;
    }
    return { width: (widthPx + 2) * unit, height: font * 1.1 };
  }

  const placedLabels = $derived.by(() => {
    const byRect = new SvelteMap<Rect, ReturnType<typeof placeRectLabels>>();
    for (const [source, rect] of [...offcuts, ...pieces]) {
      const panel =
        "panelId" in source ? panels.get(source.panelId)?.panel : undefined;
      byRect.set(
        source,
        placeRectLabels(
          rect,
          {
            width: dimensions ? format(rect.width) : undefined,
            height: dimensions ? format(rect.height) : undefined,
            name: labels ? panel?.label : undefined,
          },
          (text, bold) => measureText(text, bold ? 650 : 400),
          2 * unit,
        ),
      );
    }
    return byRect;
  });

  function hasHiddenMeasures(rect: Rect) {
    return (
      dimensions &&
      placedLabels.get(rect)?.filter(({ kind }) => kind !== "name").length !== 2
    );
  }

  const guideRect = $derived(
    activeCut && guiding
      ? {
          ...activeCut.origin,
          width: activeCut.panel.w,
          height: activeCut.panel.h,
        }
      : null,
  );
  const inspected = $derived(
    guiding
      ? guideRect
      : dimensions && (revealed || hovered)
        ? (revealed && geometry.get(revealed)) ||
          (hovered && geometry.get(hovered))
        : null,
  );
  const callout = $derived.by(() => {
    if (!inspected) return null;
    const { width, height } = viewRect(inspected, board.transpose);
    const text = formatDimensions(width, height);
    const size = measureText(text, 650);
    size.width += 10 * unit;
    size.height += 5 * unit;
    const anchor = {
      x: inspected.x + inspected.width / 2,
      y: inspected.y + inspected.height / 2,
    };
    if (guiding && activeCut) {
      if (activeCut.axis === "x") {
        anchor.x =
          inspected.x +
          activeCut.at +
          (activeCut.at > inspected.width / 2 ? -1 : 1) *
            (size.width / 2 + 6 * unit);
      } else {
        anchor.y =
          inspected.y +
          activeCut.at +
          (activeCut.at > inspected.height / 2 ? -1 : 1) *
            (size.height / 2 + 6 * unit);
      }
    }
    const center = {
      x: Math.min(
        boardWidth - size.width / 2,
        Math.max(size.width / 2, anchor.x),
      ),
      y: Math.min(
        boardHeight - size.height / 2,
        Math.max(size.height / 2, anchor.y),
      ),
    };
    return { text, center, box: centeredBox(center, size) };
  });

  const rulerOffset = 14;
  const rulerTextY = $derived(font / 2 + 5 * unit);
  const rulerLabels = $derived(
    dimensions
      ? [
          centeredBox(
            {
              x: boardWidth / 2,
              y: boardHeight + rulerOffset * unit + rulerTextY,
            },
            measureText(format(boardWidth)),
          ),
          centeredBox(
            {
              x: boardWidth + rulerOffset * unit + rulerTextY,
              y: boardHeight / 2,
            },
            {
              width: font * 1.1,
              height: measureText(format(boardHeight)).width,
            },
          ),
        ]
      : [],
  );

  const visibleCuts = $derived(
    guiding
      ? activeCut
        ? [activeCut]
        : []
      : showCuts
        ? cuts.map((cut) => (activeCut?.n === cut.n ? activeCut : cut))
        : activeCut
          ? [activeCut]
          : [],
  );

  const cutBadges = $derived.by(() => {
    if (!visibleCuts.length) return [];
    const occupied = [
      ...rulerLabels,
      ...Array.from(placedLabels.values()).flatMap((labels) =>
        labels.map(({ box }) => box),
      ),
    ];
    if (callout) occupied.push(callout.box);
    return visibleCuts.map((cut) => {
      const vertical = cut.axis === "x";
      const start = {
        x: cut.origin.x + (vertical ? cut.at : 0),
        y: cut.origin.y + (vertical ? 0 : cut.at),
      };
      const size = measureText(String(cut.n), 750);
      size.width += 8 * unit;
      size.height += 4 * unit;
      const badge = placeCutBadge(start, cut.length, vertical, size, occupied);
      occupied.push(badge.box);
      return { cut, vertical, start, ...badge };
    });
  });

  function rectKey(rect: Rect) {
    return [rect.x, rect.y, rect.width, rect.height]
      .map((value) => value.toFixed(6))
      .join("/");
  }

  const completed = $derived.by(() => {
    if (!guiding) return [];
    const leaves = [...geometry.values()];
    if (pastSheet) return leaves;
    if (!activeCut) return [];
    const produced = new Set(
      cuts.slice(0, activeCut.n - 1).flatMap((cut) => cut.result.map(rectKey)),
    );
    return leaves.filter((rect) => produced.has(rectKey(rect)));
  });

  function horizontalGrain(piece: PlacedPanel, panel: Panel) {
    const rotated = piece.rotated !== board.transpose;
    return (panel.grain === "length") !== rotated;
  }
</script>

{#snippet ruler(value: number, x: number, y: number, vertical = false)}
  {@const distance = unit * rulerOffset}
  {@const tick = unit * 2.5}
  {@const extension = -distance + unit * 2}
  <g
    class="ruler"
    transform={vertical
      ? `translate(${x + distance} ${y + value}) rotate(-90)`
      : `translate(${x} ${y + distance})`}
  >
    <path
      class="extension"
      d={`M0 ${extension} V${tick} M${value} ${extension} V${tick}`}
    />
    <path
      d={`M0 0 H${value} M${-tick} ${tick} l${2 * tick} ${-2 * tick} M${value - tick} ${tick} l${2 * tick} ${-2 * tick}`}
    />
    <text x={value / 2} y={rulerTextY} font-size={font}>{format(value)}</text>
  </g>
{/snippet}

{#snippet measures(rect: Rect, offcut = false)}
  <g class="measures" class:offcut aria-hidden="true">
    {#each placedLabels.get(rect) ?? [] as { kind, text, center, vertical } (kind)}
      <text
        class:label={kind === "name"}
        transform={`translate(${center.x} ${center.y})${vertical ? " rotate(-90)" : ""}`}
        font-size={font}>{text}</text
      >
    {/each}
  </g>
{/snippet}

<figure class="sheet" class:stock-selected={stockSelected} data-sheet={index}>
  <figcaption style:font-size={`${fontPx}px`}>
    <span
      >{t("sheet.title", { n: displayIndex + 1 })}{#if stock.label}
        · {stock.label}{/if}{#if material && stock.material}
        · {stock.material}{/if}</span
    >
    {#if count > 1}<span
        class="count"
        aria-label={t("sheet.repeat", { n: count })}>×{count}</span
      >{/if}
  </figcaption>
  <!-- El clic no enfoca piezas ni sobrantes: algunos navegadores dibujan un
       anillo grueso alrededor del elemento enfocado. El teclado sigue igual. -->
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <svg
    onmousedown={(event) => event.preventDefault()}
    aria-label={t("sheet.label", { n: displayIndex + 1 })}
    {width}
    height={boardHeightPx}
    viewBox={`${-pad} ${-pad} ${boardWidth + pad + gutter} ${boardHeight + pad + gutter}`}
  >
    <defs>
      {#each Object.entries( { offcut: 6, waste: 3, completed: 6 } ) as [kind, spacing] (kind)}
        {@const step = unit * spacing}
        <pattern
          id={`${id}-${kind}`}
          width={step}
          height={step}
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(45)"
        >
          <path
            class="hatch"
            stroke-width={unit * 0.85}
            d={`M${step / 2} 0 v${step}`}
          />
        </pattern>
      {/each}
      {#each [true, false] as horizontal (horizontal)}
        <pattern
          id={`${id}-grain-${horizontal}`}
          width={unit * 7}
          height={unit * 7}
          patternUnits="userSpaceOnUse"
          patternTransform={horizontal ? undefined : "rotate(90)"}
        >
          <path
            class="grain"
            stroke-width={unit * 0.65}
            d={`M0 ${unit * 3.5} h${unit * 7}`}
          />
        </pattern>
      {/each}
    </defs>
    <!-- Fondo liso: la cuadrícula del plano queda fuera del tablero. -->
    <rect class="board-base" width={boardWidth} height={boardHeight} />
    {#each offcuts as [offcut, rect] (offcut)}
      {@const name = `${offcut.waste ? t("sheet.waste") : t("sheet.offcut")} · ${formatDimensions(offcut.width, offcut.height)}`}
      {@const inspectable = select && !guiding && hasHiddenMeasures(offcut)}
      <!-- svelte-ignore a11y_no_noninteractive_tabindex (Los sobrantes con cotas ocultas tienen un botón para revelarlas.) -->
      <g
        class:waste={offcut.waste}
        role={inspectable ? "button" : undefined}
        tabindex={inspectable ? 0 : undefined}
        aria-label={name}
        onfocus={inspectable ? () => (revealed = offcut) : undefined}
        onblur={inspectable ? () => (revealed = null) : undefined}
        onclick={inspectable
          ? () => (revealed = revealed === offcut ? null : offcut)
          : undefined}
        onkeydown={inspectable
          ? (event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                revealed = offcut;
              }
            }
          : undefined}
      >
        <title>{name}</title>
        <rect
          class="offcut-hatch"
          x={rect.x}
          y={rect.y}
          width={rect.width}
          height={rect.height}
          fill={`url(#${id}-${offcut.waste ? "waste" : "offcut"})`}
        />
        {@render measures(offcut, true)}
      </g>
    {/each}
    {#each pieces as [piece, rect] (piece)}
      {@const info = panels.get(piece.panelId)}
      {#if info}
        {@const panel = info.panel}
        {@const label = labels ? panel.label : ""}
        {@const name = [label, formatDimensions(piece.width, piece.height)]
          .filter(Boolean)
          .join(" · ")}
        {@const active =
          piece.panelId === hovered?.panelId ||
          piece.panelId === selectedId ||
          piece.panelId === linkedId ||
          piece === revealed}
        <g
          class="piece"
          class:tinted={colors}
          class:highlight={active}
          data-panel-id={piece.panelId}
          style:--piece-tint={colors
            ? `var(--bp-tint-${info.color})`
            : undefined}
        >
          <!-- svelte-ignore a11y_no_noninteractive_tabindex (El plano interactivo asigna role="button" a las piezas.) -->
          <g
            class="piece-hit"
            role={select ? "button" : undefined}
            tabindex={select && !guiding ? 0 : undefined}
            aria-label={name}
            transform={`translate(${rect.x} ${rect.y})`}
            onpointerenter={(event) => {
              if (event.pointerType !== "touch") {
                revealed = null;
                hover?.(piece);
              }
            }}
            onpointerleave={() => hover?.(null)}
            onfocus={() => hover?.(piece)}
            onblur={() => hover?.(null)}
            onclick={select
              ? (event) => {
                  if (guiding) return;
                  if (
                    "pointerType" in event &&
                    event.pointerType === "touch" &&
                    hasHiddenMeasures(piece) &&
                    revealed !== piece
                  ) {
                    revealed = piece;
                    return;
                  }
                  revealed = null;
                  select(piece.panelId);
                }
              : undefined}
            onkeydown={(event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                select?.(piece.panelId);
              }
            }}
          >
            <title>{name}</title>
            <rect class="piece-base" width={rect.width} height={rect.height} />
            <rect class="piece-fill" width={rect.width} height={rect.height} />
            {#if grain && panel.grain !== "none"}
              <rect
                width={rect.width}
                height={rect.height}
                fill={`url(#${id}-grain-${horizontalGrain(piece, panel)})`}
              />
            {/if}
            {#if edgeColors}
              {@const map = viewSides(piece.rotated === board.transpose)}
              {@const inset = unit * 2}
              {#each edgeSides as { key } (key)}
                {@const band = panel.edges[key]}
                {@const color = band && edgeColors.get(band)}
                {#if color}
                  {@const side = map[key]}
                  <line
                    class="edge-band"
                    stroke={color}
                    x1={side === "right" ? rect.width - inset : inset}
                    x2={side === "left" ? inset : rect.width - inset}
                    y1={side === "bottom" ? rect.height - inset : inset}
                    y2={side === "top" ? inset : rect.height - inset}
                  />
                {/if}
              {/each}
            {/if}
            {#if active}
              {@const inset = Math.min(
                unit * 4,
                rect.width / 4,
                rect.height / 4,
              )}
              {@const grip = Math.min(
                unit * 6,
                rect.width / 3,
                rect.height / 3,
              )}
              <rect
                class="select-outline"
                x={inset}
                y={inset}
                width={rect.width - inset * 2}
                height={rect.height - inset * 2}
              />
              {#each [[0, 0], [rect.width - grip, 0], [0, rect.height - grip], [rect.width - grip, rect.height - grip]] as [gx, gy] (`${gx}:${gy}`)}
                <rect
                  class="select-grip"
                  x={gx}
                  y={gy}
                  width={grip}
                  height={grip}
                />
              {/each}
            {/if}
          </g>
          {@render measures(piece)}
        </g>
      {/if}
    {/each}
    <rect class="board-edge" width={boardWidth} height={boardHeight} />
    {#if stockSelected}
      <rect
        class="board-selected"
        x={-unit * 1.5}
        y={-unit * 1.5}
        width={boardWidth + unit * 3}
        height={boardHeight + unit * 3}
      />
    {/if}
    {#if dimensions}
      {@render ruler(boardWidth, 0, boardHeight)}
      {@render ruler(boardHeight, boardWidth, 0, true)}
    {/if}
    {#if guiding}
      {@const x = activeCut?.origin.x ?? 0}
      {@const y = activeCut?.origin.y ?? 0}
      {@const w = activeCut?.panel.w ?? 0}
      {@const h = activeCut?.panel.h ?? 0}
      <path
        class="guide-shade"
        fill-rule="evenodd"
        d={`M0 0 H${boardWidth} V${boardHeight} H0 Z M${x} ${y} h${w} v${h} h${-w} Z`}
      />
      {#each completed as rect (rect)}
        <rect
          class="completed"
          x={rect.x}
          y={rect.y}
          width={rect.width}
          height={rect.height}
          fill={`url(#${id}-completed)`}
        />
      {/each}
    {/if}
    {#each cutBadges as { cut, vertical, start } (cut.n)}
      <g
        class="cut"
        class:vertical
        class:active={cut === activeCut}
        data-active-cut={cut === activeCut ? "" : undefined}
        aria-label={t("sheet.cut", { n: cut.n })}
      >
        <path
          d={`M${start.x} ${start.y} ${vertical ? "v" : "h"} ${cut.length}`}
        />
      </g>
    {/each}
    {#each cutBadges as { cut, vertical, center, box } (cut.n)}
      <g
        class="cut"
        class:vertical
        class:active={cut === activeCut}
        aria-hidden="true"
      >
        <rect class="badge" {...box} rx={box.height / 2} />
        <text x={center.x} y={center.y} font-size={font}>{cut.n}</text>
      </g>
    {/each}
    {#if callout}
      <g class="callout" role="tooltip">
        <rect {...callout.box} rx={4 * unit} />
        <text x={callout.center.x} y={callout.center.y} font-size={font}
          >{callout.text}</text
        >
      </g>
    {/if}
  </svg>
</figure>

<style>
  .sheet {
    width: max-content;
    margin: 0;
    break-inside: avoid;
  }
  .sheet.stock-selected figcaption {
    color: var(--bp-highlight);
  }
  figcaption {
    display: flex;
    align-items: center;
    gap: var(--sp-8);
    margin-inline-start: var(--sp-12);
    margin-block-end: var(--sp-6);
    max-width: 40ch;
    overflow-wrap: anywhere;
    color: var(--bp-ink);
    font-family: var(--bp-font);
    font-weight: 650;
  }
  .count {
    flex: none;
    padding-inline: var(--sp-6);
    border-radius: var(--radius-sm);
    background: var(--bp-fill);
  }
  svg {
    display: block;
    overflow: visible;
    user-select: none;
    font-family: var(--bp-font);
  }
  text {
    text-anchor: middle;
    dominant-baseline: central;
    fill: var(--bp-ink);
  }
  path:not(.hatch, .grain),
  rect {
    vector-effect: non-scaling-stroke;
  }
  .board-base {
    fill: var(--bp-board);
    pointer-events: none;
  }
  .board-edge {
    fill: none;
    stroke: var(--bp-ink);
    stroke-width: 1.5px;
    pointer-events: none;
  }
  .board-selected {
    fill: none;
    stroke: var(--bp-highlight);
    stroke-width: 3px;
    pointer-events: none;
  }
  .piece {
    cursor: pointer;
  }
  .piece-hit:focus {
    outline: none;
  }
  .piece-base {
    fill: var(--bp-piece-base);
  }
  .piece-fill {
    fill: var(--bp-piece);
    stroke: var(--bp-ink);
    stroke-width: 0.85px;
  }
  .tinted .piece-fill {
    fill: oklch(
      var(--bp-tint-lightness) var(--bp-tint-chroma) var(--piece-tint) /
        var(--bp-tint-alpha)
    );
  }
  .edge-band {
    vector-effect: non-scaling-stroke;
    stroke-width: 3px;
    stroke-linecap: butt;
    pointer-events: none;
  }
  .highlight .piece-fill,
  .piece-hit:focus-visible .piece-fill {
    stroke: var(--bp-highlight);
    stroke-width: 3px;
  }
  .select-outline {
    fill: none;
    stroke: var(--bp-highlight);
    stroke-width: 2px;
    stroke-dasharray: 6 3;
    pointer-events: none;
  }
  .select-grip {
    fill: var(--bp-highlight);
    stroke: var(--bp-highlight);
    stroke-width: 1.25px;
    pointer-events: none;
  }
  /* El anillo de foco del navegador salía grueso y fuera del tablero: el
     sobrante enfocado se marca con su propio borde, dentro del plano. */
  g[role="button"] {
    cursor: pointer;
    outline: none;
  }
  g[role="button"]:focus > .offcut-hatch {
    stroke: var(--bp-highlight);
    stroke-width: 1.5px;
  }
  .offcut-hatch {
    stroke: var(--bp-ink-soft);
    stroke-width: 0.75px;
  }
  .hatch {
    stroke: var(--bp-hatch);
  }
  .grain {
    stroke: var(--bp-grain);
  }
  .offcut text {
    fill: var(--bp-measure-soft);
  }
  .waste .offcut-hatch {
    opacity: 0.44;
  }
  .label,
  .callout {
    font-weight: 650;
  }
  .ruler,
  .cut,
  .measures,
  .callout {
    pointer-events: none;
  }
  .ruler path {
    stroke: var(--bp-ink);
    stroke-width: 0.8px;
  }
  .ruler .extension {
    stroke: var(--bp-ink-soft);
  }
  .ruler text,
  .measures text {
    paint-order: stroke;
    stroke: var(--bp-bg);
    stroke-width: 3px;
    stroke-linejoin: round;
    vector-effect: non-scaling-stroke;
  }
  .cut {
    --cut-color: var(--bp-cut-h);
  }
  .cut.vertical {
    --cut-color: var(--bp-cut-v);
  }
  .cut path {
    stroke: var(--cut-color);
    stroke-width: 1.2px;
  }
  .guide-shade {
    fill: var(--bp-guide-shade);
  }
  .completed {
    opacity: 0.5;
  }
  .guide-shade,
  .completed {
    pointer-events: none;
  }
  .cut.active path {
    stroke: var(--bp-highlight);
    stroke-width: 4px;
    paint-order: stroke;
    filter: drop-shadow(0 0 2px var(--bp-halo));
  }
  .cut.active .badge {
    fill: var(--bp-highlight);
    stroke: var(--bp-highlight);
  }
  .cut.active text {
    fill: #fff;
  }
  .badge,
  .callout rect {
    fill: var(--bp-bg);
    stroke: var(--cut-color, var(--bp-ink));
    stroke-width: 1px;
  }
  .cut text {
    fill: var(--cut-color);
    font-weight: 750;
  }
  @media print {
    .sheet {
      width: 100%;
    }
    svg {
      width: 100%;
      height: auto;
      max-height: 86vh;
      print-color-adjust: exact;
    }
  }
</style>
