<script lang="ts">
  import { flushSync, onDestroy, tick } from "svelte";
  import type { Project } from "./lib/model";
  import { getCuts } from "./lib/cuts";
  import { orderDimensions } from "./lib/dimensions";
  import { layoutStats } from "./lib/stats";
  import PrintList from "./components/results/PrintList.svelte";
  import PrintReport from "./components/results/PrintReport.svelte";
  import Summary from "./components/results/Summary.svelte";
  import CutSequence from "./components/results/CutSequence.svelte";
  import AiModal from "./components/modals/AiModal.svelte";
  import LibraryModal from "./components/modals/LibraryModal.svelte";
  import LinkModal from "./components/modals/LinkModal.svelte";
  import WelcomeModal from "./components/modals/WelcomeModal.svelte";
  import SettingsModal from "./components/modals/SettingsModal.svelte";
  import Button from "./components/ui/Button.svelte";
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
  import { library } from "./lib/library.svelte";
  import { prefs } from "./lib/prefs.svelte";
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
    [
      ...orderDimensions(
        pieceColumns[0],
        pieceColumns[1],
        store.project.settings.dimOrder,
      ),
      ...pieceColumns.slice(2),
    ].filter(
      ({ key }) =>
        (key !== "material" || store.project.options.materials) &&
        (key !== "label" || store.project.options.labels),
    ),
  );

  const result = $derived(store.result);
  const cuts = $derived(result ? getCuts(result.layout) : []);
  const stats = $derived(
    result ? layoutStats(result.project, result.layout, cuts) : null,
  );
  const activeCut = $derived(
    cuts[
      store.ui.guiding ? store.ui.guidedStep : (store.ui.highlightedCut ?? -1)
    ],
  );
  let settingsOpen = $state(false);
  let aiOpen = $state(false);
  let libraryOpen = $state(false);
  let libraryRequest = $state<string>();
  let printing = $state(false);
  let fitRequest = $state(0);

  function beforePrint() {
    flushSync(() => (printing = true));
  }

  function afterPrint() {
    printing = false;
  }

  function selectCut(index: number) {
    store.ui.guiding = false;
    store.ui.highlightedCut = index;
    store.selectSheet(cuts[index].sheetIndex);
    store.ui.view = "drawing";
  }

  syncProject();
  // El plano calculado se guarda con su corte de «Mis cortes».
  $effect(() => library.keepPlan(store.project));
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

  let locked = $state(prefs.locked);
  store.ui.view = prefs.view;
  store.ui.tabletResultsOpen = prefs.tabletResultsOpen;
  $effect(() => {
    prefs.locked = locked;
    prefs.view = store.ui.view;
    prefs.tabletResultsOpen = store.ui.tabletResultsOpen;
  });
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

  $effect(() => {
    const project = store.project;
    if (activeInput && activeInput !== project) cancel();
  });

  onDestroy(cancel);

  function clear() {
    cancel();
    store.setLayout(null);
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
    const isCurrent = () => input === store.project;
    store.ui.guiding = false;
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
            if (!hasSolution) fitRequest++;
            hasSolution = true;
            store.setLayout(layout, input);
          }
        },
      });
      run = current;
      activeInput = input;
      store.ui.view = "drawing";
      const best = await current.result;
      if (run === current && isCurrent() && best?.unplaced.length && !stopping)
        notify(
          "El stock no cubre todos los paneles. Revisa las piezas no colocadas en el resultado.",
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

  // Ancho de la lista (divisor entre paneles y plano). Solo en tablet y escritorio.
  const splitKey = "corto:split";
  const minListWidth = 240;
  const minDrawingWidth = 320;
  let workspace = $state<HTMLElement>();
  let listWidth = $state<number | null>(readSplit());
  let resizing = $state(false);

  function readSplit(): number | null {
    try {
      const value = Number(localStorage.getItem(splitKey));
      return Number.isFinite(value) && value > 0 ? value : null;
    } catch {
      return null;
    }
  }

  function saveSplit() {
    try {
      if (listWidth === null) localStorage.removeItem(splitKey);
      else localStorage.setItem(splitKey, String(Math.round(listWidth)));
    } catch {
      // Sin almacenamiento: el ancho dura solo esta sesión.
    }
  }

  /** Límites del ancho de la lista según el espacio actual. */
  function splitBounds() {
    const list = workspace?.querySelector<HTMLElement>(".list");
    const drawing = workspace?.querySelector<HTMLElement>(".drawing");
    if (!list || !drawing) return null;
    const left = list.getBoundingClientRect().left;
    const right = drawing.getBoundingClientRect().right;
    const gap =
      drawing.getBoundingClientRect().left - list.getBoundingClientRect().right;
    return {
      left,
      gap,
      current: list.getBoundingClientRect().width,
      max: Math.max(minListWidth, right - left - gap - minDrawingWidth),
    };
  }

  function setListWidth(width: number) {
    const bounds = splitBounds();
    if (!bounds) return;
    listWidth = Math.min(bounds.max, Math.max(minListWidth, width));
  }

  function splitDown(event: PointerEvent) {
    if (event.button !== 0) return;
    event.preventDefault();
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    resizing = true;
  }

  function splitMove(event: PointerEvent) {
    if (!resizing) return;
    const bounds = splitBounds();
    if (bounds) setListWidth(event.clientX - bounds.left - bounds.gap / 2);
  }

  function splitUp() {
    if (!resizing) return;
    resizing = false;
    saveSplit();
  }

  function splitKeys(event: KeyboardEvent) {
    const bounds = splitBounds();
    if (!bounds) return;
    const step = event.shiftKey ? 64 : 16;
    const next = {
      ArrowLeft: bounds.current - step,
      ArrowRight: bounds.current + step,
      Home: minListWidth,
      End: bounds.max,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    setListWidth(next);
    saveSplit();
  }

  function resetSplit() {
    listWidth = null;
    saveSplit();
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

<svelte:window onbeforeprint={beforePrint} onafterprint={afterPrint} />

<TopBar
  {notify}
  {calculate}
  {stop}
  running={!!progress}
  {stopping}
  openSettings={() => (settingsOpen = true)}
  openAi={() => (aiOpen = true)}
  openLibrary={(request) => {
    libraryRequest = request;
    libraryOpen = true;
  }}
  canPrint={store.project.panels.length > 0}
  print={() => window.print()}
/>
{#if aiOpen}<AiModal close={() => (aiOpen = false)} />{/if}
{#if libraryOpen}<LibraryModal
    close={() => (libraryOpen = false)}
    {notify}
    request={libraryRequest}
  />{/if}
{#if settingsOpen}<SettingsModal close={() => (settingsOpen = false)} />{/if}
{#if projectSync.linkPrompt}
  <LinkModal
    project={projectSync.linkPrompt.project}
    sheets={projectSync.linkPrompt.plan
      ? store.result?.layout.sheets.length
      : undefined}
    firstVisit={!prefs.welcomed}
    {calculate}
    showPlan={() => (store.ui.view = "drawing")}
    close={() => {
      projectSync.closeLinkPrompt();
      prefs.welcomed = true;
    }}
  />
{:else if !prefs.welcomed}
  <WelcomeModal close={() => (prefs.welcomed = true)} />
{/if}

{#snippet staleNotice()}
  <div class="stale" role="status">
    <span>El plano no corresponde a los datos actuales</span>
    <span aria-hidden="true"> · </span>
    <Button size="sm" variant="ghost" disabled={!!progress} onclick={calculate}
      >Recalcular</Button
    >
  </div>
{/snippet}

<div class="floating-layer" class:above-guide={store.ui.guiding}>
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

<main
  class="workspace"
  bind:this={workspace}
  data-view={store.ui.view}
  class:guiding={store.ui.guiding}
  class:resizing
  style:--list-width={listWidth === null ? undefined : `${listWidth}px`}
>
  <aside class="list" id="list" aria-label="Lista del proyecto">
    {#if store.stale}<div class="mobile-stale">
        {@render staleNotice()}
      </div>{/if}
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

  <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions (Divisor movible: role="separator" con valor es interactivo.) -->
  <div
    class="splitter"
    role="separator"
    tabindex="0"
    aria-orientation="vertical"
    aria-controls="list"
    aria-label="Ancho de la lista. Arrastra o usa las flechas; doble clic restablece."
    aria-valuemin={minListWidth}
    aria-valuenow={listWidth === null ? undefined : Math.round(listWidth)}
    title="Arrastra para cambiar el ancho · doble clic para restablecer"
    onpointerdown={splitDown}
    onpointermove={splitMove}
    onpointerup={splitUp}
    onpointercancel={splitUp}
    onlostpointercapture={splitUp}
    ondblclick={resetSplit}
    onkeydown={splitKeys}
  ></div>

  <section class="drawing card" id="drawing" aria-labelledby="drawing-title">
    <div class="card-heading">
      <Icon name="layout-01" size={18} />
      <h2 id="drawing-title">Plano de corte</h2>
    </div>
    {#if store.stale}{@render staleNotice()}{/if}
    <SheetCanvas
      layout={result?.layout ?? null}
      {fitRequest}
      project={result?.project ?? store.project}
      settings={store.project.settings}
      {activeCut}
      {cuts}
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
      {#if store.stale}<div class="mobile-stale">
          {@render staleNotice()}
        </div>{/if}
      <Summary
        {stats}
        project={result?.project ?? store.project}
        settings={store.project.settings}
        sheetIndex={store.ui.sheetIndex}
        selectSheet={(index) => {
          store.ui.guiding = false;
          store.ui.highlightedCut = null;
          store.selectSheet(index);
        }}
      />
      <CutSequence
        {cuts}
        sheetCount={result?.layout.sheets.length ?? 0}
        settings={store.project.settings}
        selected={activeCut}
        disabled={store.stale || !!progress}
        select={selectCut}
      />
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

<!-- El informe está siempre en la página (oculto en pantalla) para que
     imprimir funcione aunque el navegador no avise antes con beforeprint. -->
{#if result && stats}
  <PrintReport {...result} {stats} />
{:else if printing || store.project.panels.length}
  <PrintList project={store.project} />
{/if}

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

  .floating-layer.above-guide {
    top: var(--sp-12);
    bottom: auto;
  }

  .workspace {
    display: grid;
    grid-template-columns:
      min(var(--list-width, clamp(19rem, 29vw, 26.25rem)), 55vw)
      minmax(0, 1fr) clamp(15rem, 21vw, 18.75rem);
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

  /* Divisor entre la lista y el plano: ocupa el hueco a la izquierda del plano. */
  .splitter {
    display: none;
  }

  @media (width >= 768px) {
    .list {
      grid-column: 1;
      grid-row: 1;
    }
    .drawing {
      grid-column: 2;
      grid-row: 1;
    }
    .splitter {
      position: relative;
      z-index: 1;
      display: block;
      grid-column: 2;
      grid-row: 1;
      justify-self: start;
      width: var(--sp-16);
      margin-left: calc(-1 * var(--sp-16));
      cursor: col-resize;
      touch-action: none;
    }
    .splitter::before {
      position: absolute;
      inset: var(--sp-8) calc(50% - 1px);
      border-radius: 1px;
      background: transparent;
      content: "";
      transition: background-color 0.15s;
    }
    .splitter::after {
      position: absolute;
      top: 50%;
      left: calc(50% - 2px);
      width: 4px;
      height: 2.5rem;
      margin-top: -1.25rem;
      border-radius: 2px;
      background: var(--border-strong, var(--border));
      content: "";
      transition: background-color 0.15s;
    }
    .splitter:hover::before,
    .resizing .splitter::before {
      background: var(--accent-soft);
    }
    .splitter:hover::after,
    .splitter:focus-visible::after,
    .resizing .splitter::after {
      background: var(--accent);
    }
    .splitter:focus-visible {
      outline: none;
    }
    .splitter:focus-visible::before {
      background: var(--accent);
    }
    .resizing {
      cursor: col-resize;
      user-select: none;
    }
  }

  @media (width >= 1024px) {
    /* El plano ocupa todo el alto visible y se queda fijo al desplazar la página. */
    .drawing {
      position: sticky;
      top: var(--sp-16);
      align-self: start;
      height: calc(100dvh - 4rem - 2 * var(--sp-16));
      min-height: 26rem;
    }
    .splitter {
      position: sticky;
      top: var(--sp-16);
      align-self: start;
      height: calc(100dvh - 4rem - 2 * var(--sp-16));
      min-height: 26rem;
    }
    .results {
      grid-column: 3;
      grid-row: 1;
    }
  }

  .stale {
    padding: var(--sp-4) var(--sp-12);
    background: var(--warning-bg);
    color: var(--warning);
  }

  .stale :global(button) {
    color: inherit;
    text-decoration: underline;
  }

  .mobile-stale {
    display: none;
  }

  .mobile-nav,
  .tablet-result-toggle {
    display: none;
  }

  @media screen and (width >= 1024px) {
    .drawing {
      align-self: start;
    }

    .floating-layer > :global(.progress-card) {
      position: fixed;
      inset: auto auto var(--sp-12) clamp(0.75rem, 2vw, 1.5rem);
      width: min(28vw, 23rem);
    }
  }

  @media screen and (768px <= width < 1024px) {
    .floating-layer:not(.above-guide) {
      inset: calc(4rem + var(--sp-12)) var(--sp-12) auto;
      justify-items: end;
    }

    .workspace {
      grid-template-columns: min(var(--list-width, 40%), 60vw) minmax(0, 1fr);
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

  @media screen and (width < 768px) {
    .floating-layer {
      bottom: calc(3.5rem + var(--sp-12) + env(safe-area-inset-bottom));
      left: max(var(--sp-12), env(safe-area-inset-left));
      right: max(var(--sp-12), env(safe-area-inset-right));
    }

    .workspace {
      grid-template-columns: minmax(0, 1fr);
      min-height: calc(100dvh - 3.75rem);
      padding-bottom: calc(4.5rem + env(safe-area-inset-bottom));
      padding-left: max(0.75rem, env(safe-area-inset-left));
      padding-right: max(0.75rem, env(safe-area-inset-right));
    }

    .workspace:where(:not([data-view="list"])) .list,
    .workspace:where(:not([data-view="drawing"])) .drawing,
    .workspace:where(:not([data-view="results"])) .results {
      display: none;
    }

    .mobile-stale {
      display: block;
    }

    .guiding {
      padding-bottom: calc(9rem + env(safe-area-inset-bottom));
    }
    .guiding + .mobile-nav {
      visibility: hidden;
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
      padding-left: max(var(--sp-8), env(safe-area-inset-left));
      padding-right: max(var(--sp-8), env(safe-area-inset-right));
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
