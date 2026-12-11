<script lang="ts">
  import type { Cut } from "$lib/cuts";
  import { measurementFormat } from "$lib/dimensions";
  import type { Project } from "$lib/model";
  import { portal } from "$lib/portal";
  import { store } from "$lib/store.svelte";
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
    if (document.querySelector('[aria-modal="true"]')) return;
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
</script>

<svelte:window onkeydown={keys} />

<div class="intro">
  <p>
    Corte guiado · {cuts.length}
    {cuts.length === 1 ? "corte" : "cortes"} · {sheetCount}
    {sheetCount === 1 ? "tablero" : "tableros"}
  </p>
  <Button
    size="sm"
    variant="secondary"
    disabled={disabled || !cuts.length || store.ui.guiding}
    onclick={start}
  >
    <Icon name="play" size={14} />
    {store.ui.guidedStep > 0 ? "Continuar" : "Empezar"}
  </Button>
</div>

{#if store.ui.guiding && cut}
  <section class="guided-controls" use:portal aria-label="Corte guiado">
    <div aria-live="polite">
      <p class="sheet-number">Tablero {cut.sheetIndex + 1}</p>
      <h2>
        Corte {store.ui.guidedStep + 1} de {cuts.length} · Panel {format.dimensions(
          cut.panel.w,
          cut.panel.h,
        )} · {cut.axis} = {format.number(cut.at)}
      </h2>
    </div>
    <div class="actions">
      <Button
        disabled={store.ui.guidedStep === 0}
        onclick={() => go(store.ui.guidedStep - 1)}>Anterior</Button
      >
      <Button
        variant="secondary"
        disabled={store.ui.guidedStep === cuts.length - 1}
        onclick={() => go(store.ui.guidedStep + 1)}>Siguiente</Button
      >
      <Button variant="ghost" onclick={exit}>Salir</Button>
    </div>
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
  .intro p,
  .sheet-number {
    color: var(--text-secondary);
    font-size: var(--text-xs);
  }
  .guided-controls {
    position: fixed;
    z-index: 15;
    bottom: var(--sp-12);
    left: 50%;
    translate: -50% 0;
    width: min(calc(100% - 2rem), 34rem);
    display: grid;
    gap: var(--sp-8);
    padding: var(--sp-12) var(--sp-16);
    border: 1px solid var(--border-strong);
    border-radius: var(--radius-md);
    background: var(--bg-float);
    box-shadow: var(--shadow-xl);
    font-variant-numeric: tabular-nums;
  }
  h2 {
    font-size: var(--text-base);
  }
  .actions {
    display: flex;
    justify-content: flex-end;
    gap: var(--sp-8);
  }
  @media (width < 768px) {
    .guided-controls {
      inset: auto 0 0;
      translate: none;
      width: 100%;
      padding-bottom: calc(var(--sp-12) + env(safe-area-inset-bottom));
      border-radius: var(--radius-md) var(--radius-md) 0 0;
    }
    .actions :global(button) {
      flex: 1;
      min-height: 44px;
    }
    .intro :global(button) {
      min-height: 44px;
    }
  }
  @media print {
    .guided-controls {
      display: none;
    }
  }
</style>
