<script lang="ts">
  import type { Snippet } from "svelte";
  import { prefs } from "$lib/prefs.svelte";
  import Icon from "./Icon.svelte";

  let {
    title,
    name = title,
    icon,
    count,
    actions,
    children,
  }: {
    title: string;
    /** Clave con la que se recuerda si está abierta; no cambia con el idioma. */
    name?: string;
    icon: string;
    count?: number;
    actions?: Snippet;
    children: Snippet;
  } = $props();
</script>

<div class="section">
  <details
    open={prefs.folds[name] ?? true}
    ontoggle={(event) => (prefs.folds[name] = event.currentTarget.open)}
    class:has-actions={actions}
  >
    <summary>
      <Icon name={icon} size={18} />
      <span class="section-title"
        >{title}{#if count !== undefined}
          <span class="count">({count})</span>{/if}</span
      >
      <Icon name="arrow-down-01" size={16} class="disclosure-icon" />
    </summary>
    {@render children()}
  </details>
  {#if actions}
    <div class="actions">{@render actions()}</div>
  {/if}
</div>

<style>
  details {
    border: 1px solid var(--border);
    border-radius: var(--radius-md);
    background: var(--bg-level2);
  }
  .section {
    position: relative;
    min-width: 0;
  }
  .has-actions summary {
    padding-inline-end: 3.5rem;
  }
  .actions {
    position: absolute;
    inset: 0 0.25rem auto auto;
    height: 3rem;
    display: flex;
    align-items: center;
    z-index: 2;
  }

  summary {
    display: flex;
    align-items: center;
    gap: var(--sp-8);
    min-height: 3rem;
    padding: 0 var(--sp-12);
    border-radius: var(--radius-md);
    cursor: pointer;
    list-style: none;
  }

  summary::-webkit-details-marker {
    display: none;
  }

  summary:hover {
    background: var(--bg-hover);
  }

  details[open] summary {
    border-bottom: 1px solid var(--border);
    border-end-start-radius: 0;
    border-end-end-radius: 0;
  }

  summary > :global(i) {
    color: var(--accent-soft-text);
  }

  .section-title {
    flex: 1;
    font-weight: 700;
  }

  .count {
    min-width: 1.5rem;
    padding: 0 var(--sp-4);
    border-radius: var(--radius-sm);
    background: var(--bg-hover);
    color: var(--text-muted);
    font: var(--text-xs) / 1.5 var(--font-mono);
    text-align: center;
  }

  summary :global(.disclosure-icon) {
    color: var(--text-muted);
    rotate: -90deg;
  }

  details[open] summary :global(.disclosure-icon) {
    rotate: 0deg;
  }
</style>
