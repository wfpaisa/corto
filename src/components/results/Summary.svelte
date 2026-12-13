<script lang="ts">
  import { prefs } from "$lib/prefs.svelte";
  import { unitSymbol, measurementFormat } from "$lib/dimensions";
  import type { Project } from "$lib/model";
  import type { layoutStats, ResultStats } from "$lib/stats";
  import Icon from "../Icon.svelte";
  import Select from "../ui/Select.svelte";
  import { formatNumber, t, tn } from "$lib/i18n/index.svelte";

  let {
    stats,
    project,
    settings,
    sheetIndex,
    selectSheet,
    print = false,
  }: {
    stats: ReturnType<typeof layoutStats> | null;
    project: Project;
    settings: Project["settings"];
    sheetIndex: number;
    selectSheet?: (index: number) => void;
    print?: boolean;
  } = $props();

  const titleId = $props.id();
  /** Los valores se guardan en las preferencias; el texto se traduce. */
  const tabs = ["Total", "Tablero", "Ajustes"] as const;
  const tabNames = {
    Total: "summary.tab.total",
    Tablero: "summary.tab.sheet",
    Ajustes: "summary.tab.settings",
  } as const;
  // Al imprimir se muestra siempre el total.
  // svelte-ignore state_referenced_locally
  let tab = $state<(typeof tabs)[number]>(print ? "Total" : prefs.summaryTab);
  $effect(() => {
    if (!print) prefs.summaryTab = tab;
  });
  const trimSides = ["top", "right", "bottom", "left"] as const;
  const format = $derived(measurementFormat(settings));

  const unit = $derived(unitSymbol(project.settings.unitsPerMeter));
  const suffix = $derived(unit ? " " + unit : "");
  function metricValue(value: number, area = false) {
    const converted = value / project.settings.unitsPerMeter ** (area ? 2 : 1);
    return (
      formatNumber(converted, { maximumFractionDigits: 2 }) +
      (area ? " m²" : " m")
    );
  }
  const activeStats = $derived(
    tab === "Total" ? stats?.total : stats?.sheets[sheetIndex],
  );
</script>

{#snippet metric(label: string, value: string | number, percent?: number)}
  <div>
    <dt>{label}</dt>
    <dd>
      {value}
      {#if percent !== undefined}<small>{format.number(percent)} %</small>{/if}
    </dd>
  </div>
{/snippet}

{#snippet metrics(value: ResultStats)}
  <dl>
    <div>
      <dt>{t("summary.boards")}</dt>
      <dd>
        {#each value.boards as { length, width, count } (length + "×" + width)}
          <span>{format.dimensions(length, width)}{suffix} ×{count}</span>
        {:else}
          0
        {/each}
      </dd>
    </div>
    {@render metric(
      t("summary.panelArea"),
      metricValue(value.panelArea, true),
      value.panelPercent,
    )}
    {@render metric(
      t("summary.offcutArea"),
      metricValue(value.offcutArea, true),
      value.offcutPercent,
    )}
    {@render metric(t("summary.cuts"), value.cutCount)}
    {@render metric(t("summary.cutLength"), metricValue(value.cutLength))}
    {@render metric(t("summary.placed"), value.panelCount)}
    {@render metric(t("summary.offcuts"), value.offcutCount)}
    {#if value.unplacedCount}
      {@render metric(t("canvas.unplaced"), value.unplacedCount)}
    {/if}
  </dl>
  {#if value.edging.length}
    <h3>{t("summary.edging")}</h3>
    <dl class="edging">
      {#each value.edging as band (band.id)}
        <div>
          <dt>
            <span class="swatch" style:background={band.color}
            ></span>{band.name}
          </dt>
          <dd>
            {metricValue(band.total)}
            <small>· {tn("summary.strips", band.pieces)}</small>
          </dd>
        </div>
      {/each}
    </dl>
  {/if}
{/snippet}

<section aria-labelledby={titleId}>
  <header>
    <Icon name="chart-bar-line" size={18} />
    <h2 id={titleId}>{t("summary.title")}</h2>
  </header>
  {#if print}
    {#if stats}{@render metrics(stats.total)}{/if}
  {:else}
    <div class="tabs" role="group" aria-label={t("summary.views")}>
      {#each tabs as name (name)}
        <button
          type="button"
          aria-pressed={tab === name}
          onclick={() => (tab = name)}>{t(tabNames[name])}</button
        >
      {/each}
    </div>

    {#if tab === "Ajustes"}
      <dl>
        {@render metric(
          t("app.kerf"),
          format.number(project.options.kerf) + suffix,
        )}
        <div>
          <dt>{t("summary.trim")}</dt>
          <dd class="trim">
            {#each trimSides as side (side)}
              <span
                >{t(`settings.side.${side}`)}
                {format.number(project.settings.trim[side]) + suffix}</span
              >
            {/each}
          </dd>
        </div>
        {@render metric(
          t("summary.priority"),
          project.settings.priority === "waste"
            ? t("settings.priority.waste")
            : t("settings.priority.stages"),
        )}
        {@render metric(
          t("settings.stages"),
          project.settings.maxStages ??
            (project.settings.priority === "stages"
              ? t("summary.stagesAuto")
              : t("settings.stages.none")),
        )}
        {@render metric(
          t("summary.time"),
          format.number(project.settings.timeLimitSec) + " s",
        )}
      </dl>
    {:else}
      {#if tab === "Tablero" && stats?.sheets.length}
        <div class="sheet-select">
          <Select
            aria-label={t("summary.sheet")}
            value={String(sheetIndex)}
            onchange={(event) =>
              selectSheet?.(Number(event.currentTarget.value))}
          >
            {#each stats.sheets as sheet, index (index)}
              <option value={String(index)}
                >{t("sheet.title", { n: index + 1 })} · {format.dimensions(
                  sheet.boards[0].length,
                  sheet.boards[0].width,
                )}{suffix}</option
              >
            {/each}
          </Select>
        </div>
      {/if}
      {#if activeStats}
        {@render metrics(activeStats)}
      {:else}
        <p>{stats ? t("summary.noBoards") : t("summary.noResults")}</p>
      {/if}
    {/if}
  {/if}
</section>

<style>
  section {
    min-width: 0;
    border: 1px solid var(--border);
    border-radius: var(--radius-md);
    background: var(--bg-level2);
  }
  header {
    display: flex;
    align-items: center;
    gap: var(--sp-8);
    padding: var(--sp-12);
    border-bottom: 1px solid var(--border);
  }
  header :global(i) {
    color: var(--accent-soft-text);
  }
  h2,
  h3 {
    font-size: var(--text-sm);
  }
  h3 {
    padding: var(--sp-8) var(--sp-12) 0;
  }
  .edging small {
    display: block;
  }
  .edging dt {
    white-space: nowrap;
  }
  .swatch {
    display: inline-block;
    width: 0.7rem;
    height: 0.7rem;
    margin-right: var(--sp-6, 6px);
    border-radius: 2px;
    vertical-align: -1px;
  }
  .tabs {
    display: flex;
    gap: var(--sp-4);
    margin: var(--sp-8) var(--sp-12);
    padding: var(--sp-4);
    border-radius: var(--radius-sm);
    background: var(--bg-field);
  }
  .tabs button {
    flex: 1;
    padding: var(--sp-6) var(--sp-4);
    border: 0;
    border-radius: var(--radius-sm);
    background: transparent;
    color: var(--text-secondary);
    font-size: var(--text-xs);
    font-weight: 650;
  }
  .tabs button[aria-pressed="true"] {
    background: var(--accent-soft);
    color: var(--accent-soft-text);
  }
  dl {
    margin: 0;
    padding: 0 var(--sp-12) var(--sp-8);
  }
  dl div {
    display: flex;
    justify-content: space-between;
    gap: var(--sp-8);
    padding: var(--sp-6) 0;
  }
  dl div + div {
    border-top: 1px solid var(--border);
  }
  dt {
    color: var(--text-secondary);
    overflow-wrap: anywhere;
  }
  dd {
    margin: 0;
    text-align: end;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }
  dd span {
    display: block;
  }
  small {
    margin-inline-start: var(--sp-4);
    white-space: nowrap;
    color: var(--text-secondary);
    font-size: var(--text-xs);
    font-weight: 400;
  }
  .sheet-select,
  p {
    padding: 0 var(--sp-12) var(--sp-8);
  }
  p {
    color: var(--text-secondary);
  }
  @media print {
    section {
      border: 0;
    }
    header,
    dl,
    h3 {
      padding: 0;
    }
    header {
      margin-block-end: 0.4rem;
    }
    header :global(i) {
      display: none;
    }
  }
  @media screen and (width < 768px) {
    .tabs button {
      min-height: 44px;
    }
  }
</style>
