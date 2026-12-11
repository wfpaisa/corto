<script lang="ts">
  import type { ViewPreference } from "$lib/viewTransform";
  import Icon from "../Icon.svelte";
  import Button from "../ui/Button.svelte";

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

  const orientationNames: Record<ViewPreference, string> = {
    auto: "automática",
    horizontal: "horizontal",
    vertical: "vertical",
  };
</script>

<div class="toolbar" role="group" aria-label="Herramientas del plano">
  <Button
    variant="ghost"
    class="btn-icon"
    tip="Bloquear edición"
    aria-pressed={locked}
    onclick={() => (locked = !locked)}
  >
    <Icon name={locked ? "lock-key" : "lock-open"} size={18} />
  </Button>
  <div class="tools">
    <Button
      variant="ghost"
      class="btn-icon"
      tip="Alejar"
      disabled={!hasLayout || zoom <= minZoom}
      onclick={() => adjustZoom(1 / 1.25)}
      ><Icon name="zoom-out" size={18} /></Button
    >
    <Button
      variant="ghost"
      class="btn-icon"
      tip="Acercar"
      disabled={!hasLayout || zoom >= 8}
      onclick={() => adjustZoom(1.25)}><Icon name="zoom-in" size={18} /></Button
    >
    <Button
      variant="ghost"
      class="btn-icon"
      tip="Ajustar al ancho"
      disabled={!hasLayout}
      onclick={fit}><Icon name="square-arrow-left-right" size={18} /></Button
    >
    <Button
      variant="ghost"
      class="btn-icon"
      aria-label="Girar plano"
      tip={`Orientación: ${orientationNames[orientation]}`}
      onclick={rotate}><Icon name="rotate-cw-square" size={18} /></Button
    >
  </div>
  <div class="tools">
    <Button
      variant="ghost"
      class="btn-icon"
      tip="Reducir tamaño de texto"
      aria-label="A− Reducir tamaño de texto"
      disabled={!hasLayout || textScale <= 0.8}
      onclick={() =>
        (textScale = Math.max(8, Math.round(textScale * 10) - 1) / 10)}
      ><span aria-hidden="true">A−</span></Button
    >
    <Button
      variant="ghost"
      class="btn-icon"
      tip="Aumentar tamaño de texto"
      aria-label="A+ Aumentar tamaño de texto"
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
      tip="Colores por pieza"
      aria-pressed={colors}
      onclick={() => (colors = !colors)}
      ><Icon name="palette" size={18} /></Button
    >
    <Button
      variant="ghost"
      class="btn-icon"
      tip="Cotas"
      aria-pressed={dimensions}
      onclick={() => (dimensions = !dimensions)}
      ><Icon name="ruler" size={18} /></Button
    >
    <Button
      variant="ghost"
      class="btn-icon"
      tip="Numeración de cortes"
      aria-pressed={numbers}
      onclick={() => (numbers = !numbers)}
      ><Icon name="sorting-one-9" size={18} /></Button
    >
  </div>
  <div class="tools">
    <Button
      variant="ghost"
      class="btn-icon"
      tip="Limpiar resultado"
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
