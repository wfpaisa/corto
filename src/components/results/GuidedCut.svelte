<script lang="ts">
  import { t, tn } from "$lib/i18n/index.svelte";
  import type { Cut } from "$lib/cuts";
  import { measurementFormat } from "$lib/dimensions";
  import type { Project } from "$lib/model";
  import { portal } from "$lib/portal";
  import type { Rect } from "$lib/solver/adapter";
  import { store } from "$lib/store.svelte";
  import { boardView, viewRect } from "$lib/viewTransform";
  import Icon from "../Icon.svelte";
  import Button from "../ui/Button.svelte";

  let {
    cuts,
    sheetCount,
    settings,
    disabled,
  }: {
    cuts: Cut[];
    sheetCount: number;
    settings: Project["settings"];
    disabled: boolean;
  } = $props();

  const format = $derived(measurementFormat(settings));
  const cut = $derived(cuts[store.ui.guidedStep]);
  const last = $derived(store.ui.guidedStep === cuts.length - 1);

  let innerWidth = $state(1024);
  let innerHeight = $state(768);

  const same = (a: Rect, b: Rect) =>
    Math.abs(a.x - b.x) < 1e-6 &&
    Math.abs(a.y - b.y) < 1e-6 &&
    Math.abs(a.width - b.width) < 1e-6 &&
    Math.abs(a.height - b.height) < 1e-6;

  type Kind = "piece" | "offcut" | "waste" | "later";
  interface Part {
    kind: Kind;
    label: string;
    rect: Rect;
  }

  /** Tablero del corte actual, orientado como la pantalla, y lo que sale del corte. */
  const scene = $derived.by(() => {
    const result = store.result;
    if (!cut || !result) return null;
    const sheet = result.layout.sheets[cut.sheetIndex];
    if (!sheet) return null;
    const stock = result.project.stock.find(({ id }) => id === sheet.stockId);
    const length = stock?.length ?? sheet.root.x + sheet.root.width;
    const width = stock?.width ?? sheet.root.y + sheet.root.height;
    const board = boardView(
      length,
      width,
      innerWidth >= innerHeight ? "horizontal" : "vertical",
    );
    const view = (rect: Rect) => viewRect(rect, board.transpose);
    const label = (panelId: string) =>
      result.project.panels.find(({ id }) => id === panelId)?.label ?? "";

    const kindOf = (rect: Rect): Omit<Part, "rect"> => {
      const placed = sheet.panels.find((panel) => same(panel, rect));
      if (placed) return { kind: "piece", label: label(placed.panelId) };
      const offcut = sheet.offcuts.find((offcut) => same(offcut, rect));
      if (offcut) return { kind: offcut.waste ? "waste" : "offcut", label: "" };
      return { kind: "later", label: "" };
    };

    const parts: Part[] = cut.result
      .filter((rect) => rect.width > 0 && rect.height > 0)
      .map((rect) => ({ ...kindOf(rect), rect }));

    // Piezas que ya salieron en cortes anteriores de este tablero.
    const earlier = cuts
      .slice(0, store.ui.guidedStep)
      .filter((prev) => prev.sheetIndex === cut.sheetIndex);
    const done = sheet.panels.filter((panel) =>
      earlier.some((prev) => prev.result.some((rect) => same(rect, panel))),
    );

    const [first, second] = cut.result.map(view);
    const panel = view({
      x: cut.origin.x,
      y: cut.origin.y,
      width: cut.panel.w,
      height: cut.panel.h,
    });
    const size = Math.max(board.width, board.height);

    return {
      board,
      length,
      width,
      size,
      panel,
      parts: parts.map((part) => ({ ...part, view: view(part.rect) })),
      done: done.map(view),
      previousLines: earlier.map((prev) => cutLine(prev, view)),
      line: cutLine(cut, view),
      label: labelPosition(first, second, panel, size),
    };
  });

  /** Línea de corte en coordenadas de pantalla, a mitad del grosor del disco. */
  function cutLine(target: Cut, view: (rect: Rect) => Rect) {
    const [a, b] = target.result;
    const line =
      target.axis === "x"
        ? view({
            x: (a.x + a.width + b.x) / 2,
            y: a.y,
            width: 0,
            height: a.height,
          })
        : view({
            x: a.x,
            y: (a.y + a.height + b.y) / 2,
            width: a.width,
            height: 0,
          });
    return {
      x1: line.x,
      y1: line.y,
      x2: line.x + line.width,
      y2: line.y + line.height,
    };
  }

  /** La medida va dentro de la parte que mide; si es muy delgada, al lado del corte. */
  function labelPosition(first: Rect, second: Rect, panel: Rect, size: number) {
    const font = size * 0.045;
    if (Math.min(first.width, first.height) > font * 1.4)
      return {
        x: first.x + first.width / 2,
        y: first.y + first.height / 2,
        font,
      };
    return first.width === panel.width
      ? { x: first.x + first.width / 2, y: second.y + font, font }
      : { x: second.x + font * 1.6, y: first.y + first.height / 2, font };
  }

  function go(step: number) {
    const next = cuts[step];
    if (!next) return;
    store.ui.guidedStep = step;
    store.selectSheet(next.sheetIndex);
    store.ui.view = "drawing";
  }

  function start() {
    store.ui.highlightedCut = null;
    store.ui.guiding = true;
    go(store.ui.guidedStep);
  }

  function exit() {
    store.ui.guiding = false;
  }

  function keys(event: KeyboardEvent) {
    if (
      !store.ui.guiding ||
      event.defaultPrevented ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey
    )
      return;
    if (document.querySelector("dialog[open]")) return;
    if (event.key === "Escape") exit();
    else {
      if (
        event.target instanceof Element &&
        event.target.closest("input, select, textarea, [contenteditable]")
      )
        return;
      if (event.key === "ArrowLeft") go(store.ui.guidedStep - 1);
      else if (event.key === "ArrowRight") go(store.ui.guidedStep + 1);
      else return;
    }
    event.preventDefault();
  }

  const marks: Record<Kind, string> = {
    piece: "✓",
    offcut: "▨",
    waste: "▨",
    later: "✂",
  };

  function partTitle(part: Part) {
    if (part.kind === "piece") return part.label || t("guided.piece");
    if (part.kind === "later") return t("guided.later");
    return part.kind === "offcut" ? t("sheet.offcut") : t("sheet.waste");
  }
</script>

<svelte:window onkeydown={keys} bind:innerWidth bind:innerHeight />

<div class="intro">
  <p>
    {t("guided.title")} · {tn("guided.cuts", cuts.length)} · {tn(
      "library.sheets",
      sheetCount,
    )}
  </p>
  <Button
    size="sm"
    variant="secondary"
    disabled={disabled || !cuts.length || store.ui.guiding}
    onclick={start}
  >
    <Icon name="play" size={14} />
    {store.ui.guidedStep > 0 ? t("guided.continue") : t("guided.start")}
  </Button>
</div>

{#if store.ui.guiding && cut}
  <section class="guided" use:portal aria-label={t("guided.title")}>
    <header>
      <Icon name="layout-01" size={18} />
      <div class="heading">
        <h2>
          {t("guided.stepOf", {
            n: store.ui.guidedStep + 1,
            total: cuts.length,
          })}
        </h2>
        <p>
          {t("guided.sheetOf", { n: cut.sheetIndex + 1, total: sheetCount })}
          {#if scene}· {format.dimensions(scene.length, scene.width)}{/if}
        </p>
      </div>
      <Button
        variant="ghost"
        class="btn-icon"
        tip={t("guided.restart")}
        disabled={store.ui.guidedStep === 0}
        onclick={() => go(0)}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true" class="restart">
          <path d="M4 12a8 8 0 1 0 2.6-5.9" />
          <path d="M4 4v4h4" />
        </svg>
      </Button>
      <Button
        variant="ghost"
        class="btn-icon"
        tip={`${t("guided.exit")} (Esc)`}
        onclick={exit}
      >
        <Icon name="cancel-01" size={18} />
      </Button>
    </header>

    <div
      class="progress"
      role="progressbar"
      aria-label={t("guided.sheetProgress")}
      aria-valuemin={1}
      aria-valuemax={cuts.length}
      aria-valuenow={store.ui.guidedStep + 1}
    >
      {#each cuts as item, i (i)}
        <span
          class:done={i < store.ui.guidedStep}
          class:now={i === store.ui.guidedStep}
          class:new-sheet={i > 0 && item.sheetIndex !== cuts[i - 1].sheetIndex}
        ></span>
      {/each}
    </div>

    <div class="body">
      {#if scene}
        {@const pad = scene.size * 0.02}
        {@const hatch = scene.size * 0.012}
        <svg
          class="board"
          viewBox="{-pad} {-pad} {scene.board.width + pad * 2} {scene.board
            .height +
            pad * 2}"
          preserveAspectRatio="xMidYMid meet"
          role="img"
          aria-label={t("guided.drawing")}
        >
          <defs>
            <pattern
              id="guided-hatch"
              width={hatch}
              height={hatch}
              patternUnits="userSpaceOnUse"
              patternTransform="rotate(45)"
            >
              <line x1="0" y1="0" x2="0" y2={hatch} class="hatch" />
            </pattern>
          </defs>
          <rect
            class="sheet"
            width={scene.board.width}
            height={scene.board.height}
          />
          {#each scene.done as rect, i (i)}
            <rect class="done" {...rect} />
          {/each}
          {#each scene.previousLines as line, i (i)}
            <line class="previous" {...line} />
          {/each}
          <rect class="current" {...scene.panel} />
          {#each scene.parts as part, i (i)}
            <rect class="part {part.kind}" {...part.view} />
          {/each}
          <line class="cut-line" {...scene.line} />
          <text
            class="measure"
            x={scene.label.x}
            y={scene.label.y}
            font-size={scene.label.font}>{format.number(cut.at)}</text
          >
        </svg>
      {/if}

      <aside aria-live="polite">
        <p class="panel">
          {t("guided.panel", {
            panel: format.dimensions(cut.panel.w, cut.panel.h),
          })}
        </p>
        <p class="cut">
          <span>{t("guided.cutAt")}</span>
          <strong>{format.number(cut.at)}</strong>
        </p>
        <p class="direction">
          {t(cut.axis === "x" ? "guided.across" : "guided.along")}
        </p>
        <ul class="parts">
          {#each scene?.parts ?? [] as part, i (i)}
            <li data-kind={part.kind}>
              <span class="mark" aria-hidden="true">{marks[part.kind]}</span>
              <span>
                <b>{partTitle(part)}</b>
                <small
                  >{format.dimensions(part.rect.width, part.rect.height)}</small
                >
              </span>
            </li>
          {/each}
        </ul>
      </aside>
    </div>

    <footer>
      <Button
        size="lg"
        disabled={store.ui.guidedStep === 0}
        onclick={() => go(store.ui.guidedStep - 1)}
        >← {t("common.previous")}</Button
      >
      <Button
        size="lg"
        variant="secondary"
        onclick={() => (last ? exit() : go(store.ui.guidedStep + 1))}
        >{last ? t("guided.finish") : `${t("common.next")} →`}</Button
      >
    </footer>
  </section>
{/if}

<style>
  .intro {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--sp-6);
    padding: var(--sp-8) var(--sp-12);
  }
  .intro p {
    color: var(--text-secondary);
    font-size: var(--text-xs);
  }

  .guided {
    position: fixed;
    z-index: 45;
    inset: 0;
    display: grid;
    grid-template-rows: auto auto minmax(0, 1fr) auto;
    background: var(--guided-bg);
    color: var(--text-primary);
    font-variant-numeric: tabular-nums;
  }
  header {
    display: flex;
    align-items: center;
    gap: var(--sp-8);
    padding: var(--sp-8) var(--sp-16);
    color: var(--text-secondary);
  }
  .heading {
    flex: 1;
    min-width: 0;
  }
  h2 {
    color: var(--text-primary);
    font-size: 1.125rem;
    line-height: 1.2;
  }
  .heading p {
    font-size: var(--text-xs);
  }
  .restart {
    width: 18px;
    height: 18px;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.8;
    stroke-linecap: round;
    stroke-linejoin: round;
  }

  .progress {
    display: flex;
    gap: 2px;
    padding: 0 var(--sp-16);
  }
  .progress span {
    flex: 1;
    height: 4px;
    border-radius: 2px;
    background: var(--border);
  }
  .progress .new-sheet {
    margin-inline-start: var(--sp-8);
  }
  .progress .done {
    background: color-mix(in oklch, var(--accent) 40%, var(--border));
  }
  .progress .now {
    background: var(--accent);
  }

  .body {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(16rem, 22rem);
    align-items: center;
    gap: 1.5rem;
    min-height: 0;
    padding: var(--sp-16);
  }
  .board {
    width: 100%;
    height: 100%;
    min-height: 0;
  }
  .sheet {
    fill: var(--guided-sheet);
    stroke: var(--text-secondary);
    stroke-width: 1.5;
    vector-effect: non-scaling-stroke;
  }
  .done {
    fill: color-mix(in oklch, var(--text-muted) 22%, var(--guided-sheet));
    stroke: var(--text-muted);
    stroke-width: 1;
    vector-effect: non-scaling-stroke;
  }
  .previous {
    stroke: var(--text-muted);
    stroke-width: 1;
    vector-effect: non-scaling-stroke;
  }
  .current {
    fill: color-mix(in oklch, var(--accent) 12%, var(--guided-sheet));
    stroke: var(--text-primary);
    stroke-width: 1.5;
    vector-effect: non-scaling-stroke;
  }
  .part {
    fill: none;
    stroke: var(--text-primary);
    stroke-width: 1.5;
    vector-effect: non-scaling-stroke;
  }
  .part.piece {
    fill: color-mix(in oklch, var(--accent) 32%, var(--guided-sheet));
  }
  .part.offcut,
  .part.waste {
    fill: url(#guided-hatch);
  }
  .hatch {
    stroke: var(--text-muted);
    stroke-width: 1;
    vector-effect: non-scaling-stroke;
  }
  .cut-line {
    stroke: var(--danger);
    stroke-width: 4;
    stroke-linecap: square;
    vector-effect: non-scaling-stroke;
  }
  .measure {
    fill: var(--text-primary);
    stroke: var(--guided-sheet);
    stroke-width: 5;
    stroke-linejoin: round;
    paint-order: stroke;
    font-weight: 700;
    text-anchor: middle;
    dominant-baseline: central;
    vector-effect: non-scaling-stroke;
  }

  aside {
    display: grid;
    gap: var(--sp-8);
  }
  .panel,
  .direction {
    color: var(--text-secondary);
    font-size: var(--text-sm);
  }
  .cut {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: var(--sp-8);
    font-size: 1.25rem;
  }
  .cut strong {
    color: var(--danger);
    font-size: 3.5rem;
    line-height: 1;
  }
  .parts {
    display: flex;
    flex-wrap: wrap;
    gap: var(--sp-6);
    margin: var(--sp-4) 0 0;
    padding: 0;
    list-style: none;
  }
  .parts li {
    display: flex;
    align-items: center;
    gap: var(--sp-8);
    padding: var(--sp-6) var(--sp-8);
    border: 1px solid var(--border);
    border-radius: var(--radius-sm);
    background: var(--bg-level1);
  }
  .parts li[data-kind="piece"] {
    border-color: var(--accent);
  }
  .parts span {
    display: grid;
  }
  .parts .mark {
    color: var(--text-muted);
  }
  .parts [data-kind="piece"] .mark {
    color: var(--accent);
    font-weight: 700;
  }
  .parts b {
    font-size: var(--text-sm);
  }
  .parts small {
    color: var(--text-secondary);
    font-size: var(--text-xs);
  }

  footer {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: var(--sp-8);
    padding: var(--sp-12) var(--sp-16)
      calc(var(--sp-12) + env(safe-area-inset-bottom));
    border-top: 1px solid var(--border);
  }
  footer :global(button) {
    min-height: 48px;
  }

  @media (width < 768px) {
    .body {
      grid-template-columns: 1fr;
      grid-template-rows: minmax(0, 1fr) auto;
      align-items: stretch;
      gap: var(--sp-12);
      padding: var(--sp-12);
    }
    .cut strong {
      font-size: 2.75rem;
    }
    .intro :global(button) {
      min-height: 44px;
    }
  }
</style>
