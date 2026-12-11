<script lang="ts">
  import type { ViewPreference } from "$lib/viewTransform";
  import Icon from "../Icon.svelte";
  import Button from "../ui/Button.svelte";
  import { t } from "$lib/i18n/index.svelte";

  let {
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

  const orientationNames = {
    auto: "toolbar.orientation.auto",
    horizontal: "toolbar.orientation.horizontal",
    vertical: "toolbar.orientation.vertical",
  } as const satisfies Record<ViewPreference, string>;
</script>

<div class="toolbar" role="group" aria-label={t("toolbar.label")}>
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
    .toolbar {
      flex-wrap: wrap;
    }
    .toolbar :global(.btn-icon) {
      width: 44px;
      min-height: 44px;
    }
  }
</style>
