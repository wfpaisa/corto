<script lang="ts">
  import type { Snippet } from "svelte";
  import Icon from "./Icon.svelte";

  let {
    title,
    icon,
    count,
    children,
  }: { title: string; icon: string; count?: number; children: Snippet } =
    $props();
</script>

<details open>
  <summary>
    <Icon name={icon} size={18} />
    <span class="section-title">{title}</span>
    {#if count !== undefined}<span class="count">{count}</span>{/if}
    <Icon name="arrow-down-01" size={16} class="disclosure-icon" />
  </summary>
  {@render children()}
</details>

<style>
  details {
    border: 1px solid var(--border);
    border-radius: var(--radius-md);
    background: var(--bg-level2);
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
