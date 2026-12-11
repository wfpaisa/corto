<script lang="ts">
  import type { Cut } from "$lib/cuts";
  import type { Panel, Stock } from "$lib/model";
  import type { PlacedPanel, Rect, SheetLayout } from "$lib/solver/adapter";

  let {
    sheet,
    stock,
    panels,
    cuts,
    showCuts,
    activeCut,
    guiding = false,
    pastSheet = false,
    count = 1,
    index,
    displayIndex = index,
    width,
    zoom = 1,
    textScale = 1,
    format,
    formatDimensions,
    colors,
    dimensions,
    labels,
    grain,
    hovered = null,
    selectedId,
    hover,
    select,
  }: {
    sheet: SheetLayout;
    stock: Stock;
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
    zoom?: number;
    textScale?: number;
    format: (value: number) => string;
    formatDimensions: (length: number, width: number) => string;
    colors: boolean;
    dimensions: boolean;
    labels: boolean;
    grain: boolean;
    hovered?: PlacedPanel | null;
    selectedId?: string;
    hover?: (panel: PlacedPanel | null) => void;
    select?: (id: string) => void;
  } = $props();

  const id = $props.id();
  const boardWidth = $derived(stock.length);
  const boardHeight = $derived(stock.width);
  const unit = $derived(boardWidth / Math.max(1, width - 58));
  const font = $derived(unit * 13 * textScale);
  const pad = $derived(unit * 12);
  const gutter = $derived(unit * 46);
  const boardHeightPx = $derived(((boardHeight + pad + gutter) / unit) * zoom);
  const horizontalPeers = $derived(
    hovered && sheet.panels.includes(hovered)
      ? sheet.panels.filter(
          (piece) =>
            piece.panelId === hovered?.panelId &&
            Math.abs(piece.y + piece.height - hovered.y - hovered.height) <
              unit / 10,
        )
      : [],
  );
  const verticalPeers = $derived(
    hovered && sheet.panels.includes(hovered)
      ? sheet.panels.filter(
          (piece) =>
            piece.panelId === hovered?.panelId &&
            Math.abs(piece.x + piece.width - hovered.x - hovered.width) <
              unit / 10,
        )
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

  function rectKey(rect: Rect) {
    return [rect.x, rect.y, rect.width, rect.height]
      .map((value) => value.toFixed(6))
      .join("/");
  }

  const completed = $derived.by(() => {
    if (!guiding) return [];
    const leaves = [...sheet.panels, ...sheet.offcuts];
    if (pastSheet) return leaves;
    if (!activeCut) return [];
    const produced = new Set(
      cuts.slice(0, activeCut.n - 1).flatMap((cut) => cut.result.map(rectKey)),
    );
    return leaves.filter((rect) => produced.has(rectKey(rect)));
  });

  function horizontalGrain(piece: PlacedPanel, panel: Panel) {
    return (panel.grain === "length") !== piece.rotated;
  }
</script>

{#snippet ruler(
  value: number,
  x: number,
  y: number,
  offset: number,
  vertical = false,
)}
  {@const distance = unit * offset}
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
    <text
      x={value / 2}
      y={Math.min(font, unit * 16) + unit * 2}
      font-size={font}>{format(value)}</text
    >
  </g>
{/snippet}

{#snippet measures(rect: Rect, offcut = false)}
  {@const w = format(rect.width)}
  {@const h = format(rect.height)}
  {@const top = Math.min(
    font,
    rect.width / (w.length * 0.65 + 0.6),
    rect.height / 2.4,
  )}
  {@const side = Math.min(
    font,
    rect.height / (h.length * 0.65 + 0.6),
    rect.width / 2.4,
  )}
  <g class="measures" class:offcut aria-hidden="true">
    {#if top >= unit * 4}
      <text x={rect.width / 2} y={top * 1.03} font-size={top}>{w}</text>
    {/if}
    {#if side >= unit * 4}
      <text
        transform={`translate(${side * 1.03} ${rect.height / 2}) rotate(-90)`}
        font-size={side}>{h}</text
      >
    {/if}
  </g>
{/snippet}

<figure class="sheet" data-sheet={index}>
  <figcaption>
    <span
      >Tablero {displayIndex + 1}{#if stock.label}
        · {stock.label}{/if}{#if stock.material}
        · {stock.material}{/if}</span
    >
    {#if count > 1}<span
        class="count"
        aria-label={`${count} tableros con este esquema`}>×{count}</span
      >{/if}
  </figcaption>
  <svg
    aria-label={`Plano del tablero ${displayIndex + 1}`}
    width={width * zoom}
    height={boardHeightPx}
    viewBox={`${-pad} ${-pad} ${boardWidth + pad + gutter} ${boardHeight + pad + gutter}`}
  >
    <defs>
      {#each Object.entries( { offcut: 7, waste: 3.5, completed: 7 } ) as [kind, spacing] (kind)}
        {@const step = unit * spacing}
        <pattern
          id={`${id}-${kind}`}
          width={step}
          height={step}
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(45)"
        >
          <path class="hatch" d={`M${step / 2} 0 v${step}`} />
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
          <path class="grain" d={`M0 ${unit * 3.5} h${unit * 7}`} />
        </pattern>
      {/each}
    </defs>
    {#each sheet.offcuts as offcut (offcut)}
      <g
        transform={`translate(${offcut.x} ${offcut.y})`}
        class:waste={offcut.waste}
      >
        <title
          >{offcut.waste ? "Desperdicio" : "Sobrante"} · {formatDimensions(
            offcut.width,
            offcut.height,
          )}</title
        >
        <rect
          class="offcut-hatch"
          width={offcut.width}
          height={offcut.height}
          fill={`url(#${id}-${offcut.waste ? "waste" : "offcut"})`}
        />
        {#if dimensions}{@render measures(offcut, true)}{/if}
      </g>
    {/each}
    {#each sheet.panels as piece (piece)}
      {@const info = panels.get(piece.panelId)}
      {#if info}
        {@const panel = info.panel}
        {@const label = labels ? panel.label : ""}
        {@const name = [label, formatDimensions(piece.width, piece.height)]
          .filter(Boolean)
          .join(" · ")}
        {@const labelFont = Math.min(
          font,
          piece.height / 4,
          piece.width / Math.max(3, label.length * 0.65 + (dimensions ? 5 : 2)),
        )}
        <g
          class="piece"
          class:tinted={colors}
          class:highlight={piece.panelId === hovered?.panelId ||
            piece.panelId === selectedId}
          data-panel-id={piece.panelId}
          style:--piece-tint={colors
            ? `var(--bp-tint-${info.color})`
            : undefined}
          transform={`translate(${piece.x} ${piece.y})`}
        >
          <!-- svelte-ignore a11y_no_noninteractive_tabindex (El plano interactivo asigna role="button" a las piezas.) -->
          <g
            class="piece-hit"
            role={select ? "button" : undefined}
            tabindex={select && !guiding ? 0 : undefined}
            aria-label={name}
            onpointerenter={(event) => {
              if (event.pointerType !== "touch") hover?.(piece);
            }}
            onpointerleave={() => hover?.(null)}
            onclick={select ? () => select?.(piece.panelId) : undefined}
            onkeydown={(event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                select?.(piece.panelId);
              }
            }}
          >
            <title>{name}</title>
            <rect
              class="piece-fill"
              width={piece.width}
              height={piece.height}
            />
            {#if grain && panel.grain !== "none"}
              <rect
                width={piece.width}
                height={piece.height}
                fill={`url(#${id}-grain-${horizontalGrain(piece, panel)})`}
              />
            {/if}
          </g>
          {#if dimensions}{@render measures(piece)}{/if}
          {#if label && labelFont >= unit * 4}
            <text
              class="label"
              aria-hidden="true"
              x={piece.width / 2}
              y={piece.height / 2}
              font-size={labelFont}
              dominant-baseline="central">{label}</text
            >
          {/if}
        </g>
      {/if}
    {/each}
    <rect class="board-edge" width={boardWidth} height={boardHeight} />
    {#if dimensions}
      {@render ruler(boardWidth, 0, boardHeight, 16)}
      {@render ruler(boardHeight, boardWidth, 0, 16, true)}
    {/if}
    {#if dimensions && hovered && !guiding}
      {#each horizontalPeers as peer (peer)}
        {@render ruler(peer.width, peer.x, peer.y + peer.height, 5)}
      {/each}
      {#each verticalPeers as peer (peer)}
        {@render ruler(peer.height, peer.x + peer.width, peer.y, 5, true)}
      {/each}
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
    {#each visibleCuts as cut (cut.n)}
      {@const vertical = cut.axis === "x"}
      {@const x = cut.origin.x + (vertical ? cut.at : 0)}
      {@const y = cut.origin.y + (vertical ? 0 : cut.at)}
      <g
        class="cut"
        class:vertical
        class:active={cut === activeCut}
        data-active-cut={cut === activeCut ? "" : undefined}
        transform={`translate(${x} ${y})`}
        aria-label={`Corte ${cut.n}`}
      >
        <path d={`M0 0 ${vertical ? "v" : "h"} ${cut.length}`} />
        <text
          x={vertical ? 0 : cut.length / 2}
          y={vertical
            ? cut.length / 2 - Math.min(cut.length / 4, font * 1.5)
            : 0}
          font-size={font}
          dominant-baseline="central">{cut.n}</text
        >
      </g>
    {/each}
  </svg>
</figure>

<style>
  .sheet {
    width: max-content;
    margin: 0;
    break-inside: avoid;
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
    font-size: var(--text-xs);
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
    fill: var(--bp-ink);
  }
  path,
  rect {
    vector-effect: non-scaling-stroke;
  }
  .board-edge {
    fill: none;
    stroke: var(--bp-ink);
    stroke-width: 1.5px;
    pointer-events: none;
  }
  .piece {
    cursor: pointer;
  }
  .piece-hit:focus {
    outline: none;
  }
  .piece-fill {
    fill: var(--bp-fill);
    stroke: var(--bp-ink);
    stroke-width: 0.85px;
  }
  .tinted .piece-fill {
    fill: oklch(
      var(--bp-tint-lightness) var(--bp-tint-chroma) var(--piece-tint) /
        var(--bp-tint-alpha)
    );
  }
  .highlight .piece-fill,
  .piece-hit:focus-visible .piece-fill {
    stroke: var(--bp-highlight);
    stroke-width: 2px;
    filter: drop-shadow(0 0 3px var(--bp-halo));
  }
  .offcut-hatch {
    stroke: var(--bp-ink-soft);
    stroke-width: 0.75px;
  }
  .hatch {
    stroke: var(--bp-hatch);
    stroke-width: 0.85px;
  }
  .grain {
    stroke: var(--bp-grain);
    stroke-width: 0.65px;
  }
  .offcut text {
    fill: var(--bp-measure-soft);
  }
  .waste .offcut-hatch {
    opacity: 0.44;
  }
  .label {
    font-weight: 650;
  }
  .ruler,
  .cut,
  .measures,
  .label {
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
  .offcut text,
  .cut text {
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
    stroke-width: 3px;
    paint-order: stroke;
    filter: drop-shadow(0 0 2px var(--bp-halo));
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
