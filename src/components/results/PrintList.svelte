<script lang="ts">
  import { edgeSummary } from "$lib/edges";
  import { withUnit, measurementFormat } from "$lib/dimensions";
  import type { Project } from "$lib/model";
  import { t } from "$lib/i18n/index.svelte";

  /** Hoja impresa cuando todavía no hay plano: la lista para revisar o cortar a mano. */
  let { project }: { project: Project } = $props();

  const format = $derived(measurementFormat(project.settings));
  const panels = $derived(project.panels.filter(({ enabled }) => enabled));
  const stock = $derived(project.stock.filter(({ enabled }) => enabled));
  const edging = $derived(
    project.options.edging && project.edgeBands.length > 0,
  );
</script>

<div class="print-report">
  <h1>{project.name}</h1>
  <p class="notice">
    {t("print.noPlan")}
  </p>

  <h2>{t("print.pieces")}</h2>
  {#if panels.length}
    <table>
      <thead>
        <tr>
          <th>#</th>
          <th>{withUnit(t("print.size"), project.settings.unitsPerMeter)}</th>
          <th>{t("column.qty")}</th>
          {#if project.options.labels}<th>{t("column.label")}</th>{/if}
          {#if project.options.materials}<th>{t("column.material")}</th>{/if}
          {#if edging}<th>{t("print.edges")}</th>{/if}
        </tr>
      </thead>
      <tbody>
        {#each panels as panel, index (panel.id)}
          <tr>
            <td>{index + 1}</td>
            <td>{format.dimensions(panel.length, panel.width)}</td>
            <td>{panel.qty}</td>
            {#if project.options.labels}<td>{panel.label}</td>{/if}
            {#if project.options.materials}<td>{panel.material}</td>{/if}
            {#if edging}<td>{edgeSummary(panel, project.edgeBands)}</td>{/if}
          </tr>
        {/each}
      </tbody>
    </table>
  {:else}
    <p>{t("print.noPieces")}</p>
  {/if}

  <h2>{t("grid.stock")}</h2>
  {#if stock.length}
    <table>
      <thead>
        <tr>
          <th>#</th>
          <th>{withUnit(t("print.size"), project.settings.unitsPerMeter)}</th>
          <th>{t("column.qty")}</th>
          {#if project.options.materials}<th>{t("column.material")}</th>{/if}
        </tr>
      </thead>
      <tbody>
        {#each stock as board, index (board.id)}
          <tr>
            <td>{index + 1}</td>
            <td>{format.dimensions(board.length, board.width)}</td>
            <td>{board.qty}</td>
            {#if project.options.materials}<td>{board.material}</td>{/if}
          </tr>
        {/each}
      </tbody>
    </table>
  {:else}
    <p>{t("print.noSheets")}</p>
  {/if}
</div>

<style>
  .print-report {
    display: none;
  }
  @media print {
    .print-report {
      display: block;
      color: black;
      font-size: 10pt;
    }
    h1 {
      margin: 0 0 0.4rem;
      font-size: 1rem;
      overflow-wrap: anywhere;
    }
    h2 {
      margin: 1rem 0 0.4rem;
      font-size: 0.9rem;
    }
    .notice {
      margin: 0;
      padding: 0.4rem 0.6rem;
      border: 1px solid #999;
      border-radius: 4px;
    }
    table {
      width: 100%;
      border-collapse: collapse;
    }
    th,
    td {
      padding: 0.2rem 0.5rem;
      border-bottom: 1px solid #ccc;
      text-align: start;
      font-variant-numeric: tabular-nums;
    }
    th {
      border-bottom-color: #666;
      font-weight: 600;
    }
    tr {
      break-inside: avoid;
    }
  }
</style>
