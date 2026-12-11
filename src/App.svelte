<script lang="ts">
  import { onDestroy, tick } from "svelte";
  import type { Project } from "./lib/model";
  import SheetCanvas from "./components/sheets/SheetCanvas.svelte";
  import SolverProgress from "./components/sheets/SolverProgress.svelte";
  import {
    solve,
    type SolverProgress as Progress,
    type SolverRun,
  } from "./lib/solver/client";
  import { validateCalculation } from "./lib/solver/preflight";
  import FoldSection from "./components/FoldSection.svelte";
  import Icon from "./components/Icon.svelte";
  import Toast from "./components/Toast.svelte";
  import { store } from "./lib/store.svelte";
  import { projectSync, syncProject } from "./lib/url/sync.svelte";
  import { newId, readNumber } from "./lib/model";
  import { blankPanel, blankStock, pieceColumns } from "./lib/grid/pieces";
  import PieceGrid from "./components/grid/PieceGrid.svelte";
  import TopBar from "./components/TopBar.svelte";
  import Input from "./components/ui/Input.svelte";
  import Switch from "./components/ui/Switch.svelte";

  const views = [
    { id: "list", label: "Lista", icon: "list-view" },
    { id: "drawing", label: "Plano", icon: "layout-01" },
    { id: "results", label: "Resultado", icon: "chart-bar-line" },
  ] as const;

  const optionLabels = [
    { key: "labels", label: "Etiquetas" },
    { key: "materials", label: "Materiales" },
    { key: "edging", label: "Canteado" },
    { key: "grain", label: "Dirección de la veta" },
  ] as const;
  const visibleColumns = $derived(
    pieceColumns.filter(
      ({ key }) =>
        (key !== "material" || store.project.options.materials) &&
        (key !== "label" || store.project.options.labels),
    ),
  );

  const summaryLabels = [
    "Tableros usados",
    "Área de piezas",
    "Área de sobrantes",
    "Cortes",
  ];
  syncProject();
  let feedback = $state<{ message: string; error: boolean } | null>(null);
  function notify(message: string, error = false) {
    feedback = { message, error };
  }
  $effect(() => {
    const current = feedback;
    if (!current || current.error) return;
    const timer = setTimeout(() => (feedback = null), 3500);
    return () => clearTimeout(timer);
  });

  let locked = $state(false);
  let progress = $state<Progress | null>(null);
  let initialLength = $state<number>();
  let stopping = $state(false);
  let run: SolverRun | undefined;
  let panelGrid: { revealRow: (id: string) => Promise<void> };
  let activeInput: Project | undefined;

  function cancel() {
    run?.cancel();
    run = undefined;
    activeInput = undefined;
    progress = null;
    stopping = false;
  }

  function sameInput(a: Project, b: Project) {
    return (
      a.panels === b.panels &&
      a.stock === b.stock &&
      a.options === b.options &&
      a.settings === b.settings
    );
  }

  $effect(() => {
    const project = store.project;
    if (activeInput && !sameInput(activeInput, project)) cancel();
  });

  onDestroy(cancel);

  function clear() {
    cancel();
    store.layout = null;
  }

  function stop() {
    if (!run || stopping) return;
    stopping = true;
    run.stop();
  }

  async function calculate() {
    cancel();
    feedback = null;
    const input = store.project;
    const isCurrent = () => sameInput(input, store.project);
    let hasSolution = false;
    let current: SolverRun | undefined;
    try {
      validateCalculation(input);
      initialLength = undefined;
      progress = { pct: 0, sinceImprovementMs: 0, cutLength: 0 };
      current = solve(input, {
        onProgress(value) {
          if (run !== current || !isCurrent()) return;
          progress = value;
          if (hasSolution && initialLength === undefined)
            initialLength = value.cutLength;
        },
        onSolution(layout) {
          if (run === current && isCurrent()) {
            hasSolution = true;
            store.layout = layout;
          }
        },
      });
      run = current;
      activeInput = input;
      store.ui.view = "drawing";
      const best = await current.result;
      if (run === current && isCurrent() && best?.unplaced.length && !stopping)
        notify(
          "El stock no cubre todos los paneles. Revisa las piezas no colocadas en el plano.",
          true,
        );
    } catch (error) {
      if (run === current && isCurrent())
        notify(
          error instanceof Error
            ? error.message
            : "No se pudo calcular el esquema.",
          true,
        );
    } finally {
      if (run === current) {
        cancel();
      }
    }
  }

  async function selectPanel(id: string) {
    store.selection = { table: "panels", rowId: id, column: "length" };
    store.ui.view = "list";
    await tick();
    await panelGrid.revealRow(id);
  }

  function updateKerf(input: HTMLInputElement) {
    const kerf = readNumber(input.value);
    if (Number.isFinite(kerf) && kerf >= 0) store.updateOptions({ kerf });
    input.value = String(store.project.options.kerf);
  }
</script>

<TopBar {notify} {calculate} {stop} running={!!progress} {stopping} />

<div class="floating-layer">
  {#if projectSync.notice}
    <Toast
      {...projectSync.notice}
      error={!projectSync.notice.undo}
      dismiss={projectSync.dismiss}
    />
  {/if}
  {#if feedback}
    <Toast {...feedback} dismiss={() => (feedback = null)} />
  {/if}
  {#if progress}
    <SolverProgress
      {progress}
      {initialLength}
      decimals={store.project.settings.decimals}
      {stopping}
      {stop}
      {calculate}
    />
  {/if}
</div>

<main class="workspace" data-view={store.ui.view}>
  <aside class="list" id="list" aria-label="Lista del proyecto">
    <PieceGrid
      table="panels"
      bind:this={panelGrid}
      {locked}
      title="Paneles"
      icon="border-full"
      rows={store.project.panels}
      columns={visibleColumns}
      createRow={() => blankPanel(newId())}
      update={(rows, bands) => store.replaceRows("panels", rows, bands)}
      {notify}
    />
    <PieceGrid
      table="stock"
      {locked}
      title="Tableros en stock"
      icon="layers-01"
      rows={store.project.stock}
      columns={visibleColumns}
      createRow={() => blankStock(newId())}
      update={(rows, bands) => store.replaceRows("stock", rows, bands)}
      {notify}
    />
    <FoldSection title="Opciones" icon="settings-02">
      <div class="options">
        <label class="option">
          <span>Grosor del disco</span>
          <Input
            class="kerf"
            disabled={locked}
            inputmode="decimal"
            value={String(store.project.options.kerf)}
            onchange={(event) => updateKerf(event.currentTarget)}
          />
        </label>
        {#each optionLabels as { key, label } (key)}
          <div class="option">
            <span>{label}</span>
            <Switch
              ariaLabel={label}
              disabled={locked}
              checked={store.project.options[key]}
              onchange={(checked) => store.updateOptions({ [key]: checked })}
            />
          </div>
        {/each}
      </div>
    </FoldSection>
  </aside>

  <section class="drawing card" id="drawing" aria-labelledby="drawing-title">
    <div class="card-heading">
      <Icon name="layout-01" size={18} />
      <h2 id="drawing-title">Plano de corte</h2>
    </div>
    <SheetCanvas
      layout={store.layout}
      project={store.project}
      bind:locked
      selectedId={store.selection?.table === "panels"
        ? store.selection.rowId
        : undefined}
      {clear}
      select={selectPanel}
    />
  </section>

  <aside class="results" id="results" aria-label="Resultado">
    <button
      class="tablet-result-toggle"
      type="button"
      aria-expanded={store.ui.tabletResultsOpen}
      aria-controls="result-cards"
      onclick={() => (store.ui.tabletResultsOpen = !store.ui.tabletResultsOpen)}
    >
      <Icon name="chart-bar-line" size={18} />
      Resultado
      <Icon
        name={store.ui.tabletResultsOpen ? "arrow-up-01" : "arrow-down-01"}
        size={16}
      />
    </button>
    <div
      class="result-cards"
      id="result-cards"
      class:collapsed={!store.ui.tabletResultsOpen}
    >
      <section class="card" aria-labelledby="summary-title">
        <div class="card-heading">
          <Icon name="chart-bar-line" size={18} />
          <h2 id="summary-title">Resumen</h2>
        </div>
        <dl class="metrics">
          {#each summaryLabels as label (label)}
            <div>
              <dt>{label}</dt>
              <dd aria-label="Sin datos">—</dd>
            </div>
          {/each}
        </dl>
      </section>

      <section class="card" aria-labelledby="cuts-title">
        <div class="card-heading">
          <Icon name="scissor" size={18} />
          <h2 id="cuts-title">Secuencia de cortes</h2>
        </div>
        <table aria-labelledby="cuts-title">
          <thead>
            <tr>
              <th scope="col">#</th>
              <th scope="col">Panel</th>
              <th scope="col">Corte</th>
              <th scope="col">Resultado</th>
            </tr>
          </thead>
          <tbody>
            <tr><td colspan="4" class="empty-row">Sin cortes calculados</td></tr
            >
          </tbody>
        </table>
      </section>
    </div>
  </aside>
</main>

<nav class="mobile-nav" aria-label="Vistas del proyecto">
  {#each views as view (view.id)}
    <button
      type="button"
      aria-controls={view.id}
      aria-pressed={store.ui.view === view.id}
      onclick={() => (store.ui.view = view.id)}
    >
      <Icon name={view.icon} size={20} />
      {view.label}
    </button>
  {/each}
</nav>

<style>
  .floating-layer {
    position: fixed;
    inset: auto var(--sp-12) var(--sp-12);
    z-index: 40;
    display: grid;
    justify-items: center;
    gap: var(--sp-8);
    pointer-events: none;
  }

  .workspace {
    display: grid;
    grid-template-columns: clamp(19rem, 29vw, 26.25rem) minmax(0, 1fr) clamp(
        15rem,
        21vw,
        18.75rem
      );
    gap: var(--sp-16);
    min-height: calc(100dvh - 4rem);
    padding: var(--sp-16) clamp(0.75rem, 2vw, 1.5rem);
  }

  .list,
  .result-cards {
    display: grid;
    align-content: start;
    gap: var(--sp-12);
    min-width: 0;
  }

  .results {
    min-width: 0;
  }

  .card {
    min-width: 0;
    border: 1px solid var(--border);
    border-radius: var(--radius-md);
    background: var(--bg-level2);
  }

  .card-heading {
    display: flex;
    align-items: center;
    min-height: 3rem;
    gap: var(--sp-8);
    padding: 0 var(--sp-12);
    border-bottom: 1px solid var(--border);
  }

  .card-heading :global(i) {
    color: var(--accent-soft-text);
  }

  .card-heading h2 {
    font-size: var(--text-sm);
    font-weight: 700;
  }

  table {
    width: 100%;
    border-collapse: collapse;
    text-align: left;
  }

  thead {
    background: var(--bg-field);
    border-bottom: 1px solid var(--border);
  }

  th {
    padding: var(--sp-8) var(--sp-12);
    color: var(--text-secondary);
    font-size: var(--text-xs);
    font-weight: 600;
  }

  th + th {
    border-left: 1px solid var(--border);
  }

  .empty-row {
    padding: var(--sp-20) var(--sp-12);
    color: var(--text-muted);
    text-align: center;
  }

  .options {
    padding: var(--sp-4) var(--sp-12);
  }

  .option {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--sp-8);
    min-height: 2.5rem;
    color: var(--text-secondary);
  }

  .option + .option {
    border-top: 1px solid var(--border);
  }

  .option :global(.kerf) {
    width: 4.25rem;
    text-align: end;
    font-family: var(--font-mono);
  }

  .drawing {
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }

  .metrics {
    margin: 0;
    padding: var(--sp-4) var(--sp-12);
  }

  .metrics div {
    display: flex;
    justify-content: space-between;
    gap: var(--sp-8);
    padding-block: var(--sp-8);
  }

  .metrics div + div {
    border-top: 1px solid var(--border);
  }

  dt {
    color: var(--text-secondary);
  }

  dd {
    margin: 0;
    color: var(--text-muted);
    font-family: var(--font-mono);
  }

  .mobile-nav,
  .tablet-result-toggle {
    display: none;
  }

  @media screen and (width >= 1024px) {
    .floating-layer > :global(.progress-card) {
      position: fixed;
      inset: auto auto var(--sp-12) clamp(0.75rem, 2vw, 1.5rem);
      width: min(28vw, 23rem);
    }
  }

  @media (768px <= width < 1024px) {
    .workspace {
      grid-template-columns: minmax(17rem, 2fr) minmax(0, 3fr);
      grid-template-rows: 1fr auto;
    }

    .results {
      grid-column: 1 / -1;
    }

    .tablet-result-toggle {
      display: flex;
      align-items: center;
      gap: var(--sp-8);
      width: 100%;
      min-height: 2.75rem;
      padding: 0 var(--sp-12);
      border: 1px solid var(--border);
      border-radius: var(--radius-md);
      background: var(--bg-level2);
      font-weight: 700;
    }

    .tablet-result-toggle :global(i:last-child) {
      margin-inline-start: auto;
    }

    .result-cards {
      grid-template-columns: repeat(2, minmax(0, 1fr));
      margin-top: var(--sp-12);
    }

    .result-cards.collapsed {
      display: none;
    }
  }

  @media print {
    .floating-layer,
    .mobile-nav {
      display: none;
    }
    .workspace {
      display: block;
      padding: 0;
    }
    .workspace .drawing {
      display: block;
      border: 0;
      overflow: visible;
      background: white;
    }
    .workspace .list,
    .workspace .results {
      display: none;
    }
  }

  @media screen and (width < 768px) {
    .floating-layer {
      bottom: calc(3.5rem + var(--sp-12) + env(safe-area-inset-bottom));
    }

    .workspace {
      grid-template-columns: minmax(0, 1fr);
      min-height: calc(100dvh - 3.75rem);
      padding-bottom: calc(4.5rem + env(safe-area-inset-bottom));
    }

    .workspace:where(:not([data-view="list"])) .list,
    .workspace:where(:not([data-view="drawing"])) .drawing,
    .workspace:where(:not([data-view="results"])) .results {
      display: none;
    }

    .option {
      min-height: 44px;
    }

    .mobile-nav {
      position: fixed;
      inset: auto 0 0;
      z-index: 10;
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: var(--sp-4);
      padding: var(--sp-4) var(--sp-8)
        calc(var(--sp-4) + env(safe-area-inset-bottom));
      border-top: 1px solid var(--border);
      background: var(--bg-level2);
    }

    .mobile-nav button {
      display: grid;
      justify-items: center;
      align-content: center;
      gap: 2px;
      min-height: 3rem;
      padding: var(--sp-4);
      border: 0;
      border-radius: var(--radius-sm);
      background: transparent;
      color: var(--text-secondary);
      font-size: var(--text-xs);
      font-weight: 650;
    }

    .mobile-nav button[aria-pressed="true"] {
      background: var(--accent-soft);
      color: var(--accent-soft-text);
    }
  }
</style>
