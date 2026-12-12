<script lang="ts">
  import type { Snippet } from "svelte";
  import type { ViewPreference } from "$lib/viewTransform";
  import Icon from "../Icon.svelte";
  import Button from "../ui/Button.svelte";
  import { t } from "$lib/i18n/index.svelte";

  let {
    title,
    locked = $bindable(false),
    colors = $bindable(true),
    dimensions = $bindable(true),
    numbers = $bindable(false),
    hasLayout,
    zoom,
    minZoom,
    orientation,
    rotate,
    textScale = $bindable(1),
    adjustZoom,
    fit,
    clear,
  }: {
    /** Encabezado de la tarjeta; comparte fila con los botones para ahorrar alto. */
    title?: Snippet;
    locked: boolean;
    colors: boolean;
    dimensions: boolean;
    numbers: boolean;
    hasLayout: boolean;
    zoom: number;
    minZoom: number;
    orientation: ViewPreference;
    rotate: () => void;
    textScale: number;
    adjustZoom: (factor: number) => void;
    fit: () => void;
    clear: () => void;
  } = $props();

  let bar = $state<HTMLElement>();
  // Si la fila no cabe, se difumina el borde donde aún hay botones por ver.
  let more = $state({ before: false, after: false });

  function measure() {
    if (!bar) return;
    const scrolled = Math.abs(bar.scrollLeft);
    more = {
      before: scrolled > 1,
      after: scrolled + bar.clientWidth < bar.scrollWidth - 1,
    };
  }

  $effect(() => {
    if (!bar) return;
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(bar);
    for (const child of bar.children) observer.observe(child);
    return () => observer.disconnect();
  });

  const orientationNames = {
    auto: "toolbar.orientation.auto",
    horizontal: "toolbar.orientation.horizontal",
    vertical: "toolbar.orientation.vertical",
  } as const satisfies Record<ViewPreference, string>;
</script>

<div
  class="toolbar"
  class:more-before={more.before}
  class:more-after={more.after}
  role="group"
  aria-label={t("toolbar.label")}
  bind:this={bar}
  onscroll={measure}
>
  {#if title}
    <div class="title">{@render title()}</div>
  {/if}
  <Button
    variant="ghost"
    class="btn-icon"
    tip={t("toolbar.lock")}
    aria-pressed={locked}
    onclick={() => (locked = !locked)}
  >
    <Icon name={locked ? "lock-key" : "lock-open"} size={18} />
  </Button>
  <div class="tools">
    <Button
      variant="ghost"
      class="btn-icon"
      tip={t("toolbar.zoomOut")}
      disabled={!hasLayout || zoom <= minZoom}
      onclick={() => adjustZoom(1 / 1.25)}
      ><Icon name="zoom-out" size={18} /></Button
    >
    <Button
      variant="ghost"
      class="btn-icon"
      tip={t("toolbar.zoomIn")}
      disabled={!hasLayout || zoom >= 8}
      onclick={() => adjustZoom(1.25)}><Icon name="zoom-in" size={18} /></Button
    >
    <Button
      variant="ghost"
      class="btn-icon"
      tip={t("toolbar.fit")}
      disabled={!hasLayout}
      onclick={fit}><Icon name="square-arrow-left-right" size={18} /></Button
    >
    <Button
      variant="ghost"
      class="btn-icon"
      aria-label={t("toolbar.rotate")}
      tip={t("toolbar.orientation", {
        value: t(orientationNames[orientation]),
      })}
      onclick={rotate}><Icon name="rotate-cw-square" size={18} /></Button
    >
  </div>
  <div class="tools">
    <Button
      variant="ghost"
      class="btn-icon"
      tip={t("toolbar.textSmaller")}
      aria-label={`A− ${t("toolbar.textSmaller")}`}
      disabled={!hasLayout || textScale <= 0.8}
      onclick={() =>
        (textScale = Math.max(8, Math.round(textScale * 10) - 1) / 10)}
      ><span aria-hidden="true">A−</span></Button
    >
    <Button
      variant="ghost"
      class="btn-icon"
      tip={t("toolbar.textLarger")}
      aria-label={`A+ ${t("toolbar.textLarger")}`}
      disabled={!hasLayout || textScale >= 1.8}
      onclick={() =>
        (textScale = Math.min(18, Math.round(textScale * 10) + 1) / 10)}
      ><span aria-hidden="true">A+</span></Button
    >
  </div>
  <div class="tools">
    <Button
      variant="ghost"
      class="btn-icon"
      tip={t("toolbar.colors")}
      aria-pressed={colors}
      onclick={() => (colors = !colors)}
      ><Icon name="palette" size={18} /></Button
    >
    <Button
      variant="ghost"
      class="btn-icon"
      tip={t("toolbar.dimensions")}
      aria-pressed={dimensions}
      onclick={() => (dimensions = !dimensions)}
      ><Icon name="ruler" size={18} /></Button
    >
    <Button
      variant="ghost"
      class="btn-icon"
      tip={t("toolbar.numbers")}
      aria-pressed={numbers}
      onclick={() => (numbers = !numbers)}
      ><Icon name="sorting-one-9" size={18} /></Button
    >
  </div>
  <div class="tools">
    <Button
      variant="ghost"
      class="btn-icon"
      tip={t("toolbar.clear")}
      disabled={!hasLayout}
      onclick={clear}><Icon name="eraser" size={18} /></Button
    >
  </div>
</div>

<style>
  .toolbar,
  .tools {
    display: flex;
    align-items: center;
  }
  .toolbar {
    gap: 2px;
    overflow-x: auto;
    padding: var(--sp-4);
    border-bottom: 1px solid var(--border);
  }
  .more-after {
    mask-image: linear-gradient(to right, #000 calc(100% - 2.5rem), transparent);
  }
  .more-before {
    mask-image: linear-gradient(to left, #000 calc(100% - 2.5rem), transparent);
  }
  .more-before.more-after {
    mask-image: linear-gradient(
      to right,
      transparent,
      #000 2.5rem,
      #000 calc(100% - 2.5rem),
      transparent
    );
  }
  .title {
    display: flex;
    flex: none;
    align-items: center;
    gap: var(--sp-8);
    /* Empuja los botones al extremo derecho de la fila. */
    margin-inline-end: auto;
    padding-inline: var(--sp-8) var(--sp-12);
    white-space: nowrap;
  }
  .title :global(i) {
    color: var(--accent-soft-text);
  }
  .title :global(h2) {
    font-size: var(--text-sm);
    font-weight: 700;
  }
  .tools {
    gap: 2px;
    padding-inline-start: 2px;
    border-inline-start: 1px solid var(--border);
  }
  .toolbar :global(.btn-icon) {
    flex: none;
    width: 2rem;
    min-height: 2rem;
    padding: 0;
  }
  .toolbar :global([aria-pressed="true"]) {
    background: var(--accent-soft);
    color: var(--accent-soft-text);
  }
  .toolbar span {
    font-weight: 700;
  }
  @media (width < 768px) {
    /* Una sola fila que se desplaza; la barra inferior ya dice que es el plano. */
    .toolbar {
      position: relative;
      scrollbar-width: none;
    }
    .toolbar::-webkit-scrollbar {
      display: none;
    }
    .title {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
      padding: 0;
    }
    .toolbar :global(.btn-icon) {
      width: 40px;
      min-height: 40px;
    }
  }
</style>
