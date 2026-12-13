<script lang="ts">
  import { bandColors } from "$lib/edges";
  import { sheetCuts } from "$lib/cuts";
  import { withUnit, measurementFormat } from "$lib/dimensions";
  import { prefs } from "$lib/prefs.svelte";
  import type { Project } from "$lib/model";
  import type { Layout } from "$lib/solver/adapter";
  import type { layoutStats } from "$lib/stats";
  import { boardView } from "$lib/viewTransform";
  import SheetView from "../sheets/SheetView.svelte";
  import CutSequence from "./CutSequence.svelte";
  import Summary from "./Summary.svelte";

  let {
    project,
    layout,
    stats,
  }: {
    project: Project;
    layout: Layout;
    stats: ReturnType<typeof layoutStats>;
  } = $props();

  const settings = $derived(project.settings);
  const format = $derived(measurementFormat(settings));
  const stock = $derived(
    new Map(project.stock.map((board) => [board.id, board])),
  );
  const panels = $derived(
    new Map(
      project.panels.map((panel, index) => [
        panel.id,
        { panel, color: index % 12 },
      ]),
    ),
  );
  const groups = $derived(layout.sheets.map(sheetCuts));
</script>

<!-- El plano impreso sigue los botones del plano: colores, cotas, numeración y tamaño del texto. -->
<div class="print-report">
  {#each layout.sheets as sheet, index (index)}
    {@const board = stock.get(sheet.stockId)}
    {#if board}
      {@const { length, width } = stats.sheets[index].boards[0]}
      <section class="print-board">
        <h1>{withUnit(project.name, settings.unitsPerMeter)}</h1>
        <SheetView
          {sheet}
          {index}
          stock={board}
          board={boardView(length, width, "horizontal")}
          {panels}
          cuts={groups[index]}
          showCuts={prefs.numbers}
          width={680}
          textScale={prefs.textScale}
          dimensions={prefs.dimensions}
          colors={prefs.colors}
          labels={project.options.labels}
          grain={project.options.grain}
          edgeColors={project.options.edging
            ? bandColors(project.edgeBands)
            : undefined}
          format={format.number}
          formatDimensions={format.dimensions}
        />
      </section>
    {/if}
  {/each}

  <section class="print-results">
    <h1>{withUnit(project.name, settings.unitsPerMeter)}</h1>
    <div class="summary">
      <Summary {stats} {project} {settings} sheetIndex={0} print />
    </div>
    <div class="sequence">
      <CutSequence
        cuts={groups.flat()}
        sheetCount={layout.sheets.length}
        {settings}
        print
      />
    </div>
  </section>
</div>

<style>
  .print-report {
    display: none;
  }
  @media print {
    .print-report {
      display: block;
    }
    .print-board {
      break-after: page;
    }
    h1 {
      margin-block-end: 0.65rem;
      font-size: 1rem;
      overflow-wrap: anywhere;
    }
    .summary {
      float: inline-start;
      width: 32%;
      break-inside: avoid;
    }
    .sequence {
      margin-inline-start: 35%;
    }
  }
</style>
