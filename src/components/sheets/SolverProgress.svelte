<script lang="ts">
  import { i18n, t } from "$lib/i18n/index.svelte";
  import type { SolverProgress } from "$lib/solver/client";
  import Icon from "../Icon.svelte";
  import Button from "../ui/Button.svelte";

  let {
    progress,
    initialLength,
    decimals,
    stopping,
    stop,
    calculate,
  }: {
    progress: SolverProgress;
    initialLength?: number;
    decimals: number;
    stopping: boolean;
    stop: () => void;
    calculate: () => void;
  } = $props();

  const pct = $derived(Math.floor(progress.pct));
  const seconds = $derived(Math.floor(progress.sinceImprovementMs / 1000));
  const format = $derived(
    new Intl.NumberFormat(i18n.locale, { maximumFractionDigits: decimals }),
  );
</script>

<section class="progress-card" aria-label={t("progress.label")}>
  <h2>
    <Icon name="layout-01" size={17} />
    {t("progress.title")}
    <span>· {pct} %</span>
  </h2>
  <progress aria-label={t("progress.label")} max="100" value={pct}></progress>
  {#if initialLength !== undefined}
    <p>{t("progress.lastImprovement", { s: seconds })}</p>
    <p>
      {t("progress.length", {
        from: format.format(initialLength),
        to: format.format(progress.cutLength),
      })}
    </p>
  {/if}
  <div class="actions">
    <Button size="sm" variant="ghost" onclick={calculate}
      >{t("app.recalculate")}</Button
    >
    <Button size="sm" variant="secondary" disabled={stopping} onclick={stop}>
      {t("progress.use")}
    </Button>
  </div>
</section>

<style>
  .progress-card {
    display: grid;
    gap: var(--sp-6);
    width: min(100%, 23rem);
    padding: var(--sp-12);
    border: 1px solid var(--border-strong);
    border-radius: var(--radius-md);
    background: var(--bg-float);
    box-shadow: var(--shadow-xl);
    pointer-events: auto;
  }
  h2 {
    display: flex;
    align-items: center;
    gap: var(--sp-6);
    font-size: var(--text-sm);
  }
  h2 :global(i),
  h2 span {
    color: var(--accent-soft-text);
  }
  progress {
    width: 100%;
    height: var(--sp-8);
    accent-color: var(--accent);
  }
  p {
    color: var(--text-secondary);
    font-size: var(--text-xs);
  }
  .actions {
    display: flex;
    justify-content: flex-end;
    flex-wrap: wrap;
    gap: var(--sp-4);
  }
  @media (width < 768px) {
    .progress-card :global(button) {
      min-height: 44px;
    }
  }
</style>
