<script lang="ts">
  import FoldSection from "./components/FoldSection.svelte";
  import Icon from "./components/Icon.svelte";
  import Toast from "./components/Toast.svelte";
  import { store } from "./lib/store.svelte";
  import { projectSync, syncProject } from "./lib/url/sync.svelte";
  import { readNumber, type Stock } from "./lib/model";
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

  function updateKerf(input: HTMLInputElement) {
    const kerf = readNumber(input.value);
    if (Number.isFinite(kerf) && kerf >= 0) store.updateOptions({ kerf });
    input.value = String(store.project.options.kerf);
  }
</script>

<TopBar {notify} />

<div class="toast-layer">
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
</div>

{#snippet rowTable(label: string, message: string, rows: Stock[])}
  <table aria-label={label}>
    <thead>
      <tr>
        <th scope="col">Longitud</th>
        <th scope="col">Anchura</th>
        <th scope="col">Cant.</th>
      </tr>
    </thead>
    <tbody>
      {#each rows as row (row.id)}
        <tr>
          <td>{row.length}</td>
          <td>{row.width}</td>
          <td>{row.qty}</td>
        </tr>
      {:else}
        <tr><td colspan="3" class="empty-row">{message}</td></tr>
      {/each}
    </tbody>
  </table>
{/snippet}

<main class="workspace" data-view={store.ui.view}>
  <aside class="list" id="list" aria-label="Lista del proyecto">
    <FoldSection
      title="Paneles"
      icon="border-full"
      count={store.project.panels.length}
    >
      {@render rowTable("Paneles", "Sin paneles", store.project.panels)}
    </FoldSection>
    <FoldSection
      title="Tableros en stock"
      icon="layers-01"
      count={store.project.stock.length}
    >
      {@render rowTable(
        "Tableros en stock",
        "Sin tableros",
        store.project.stock,
      )}
    </FoldSection>
    <FoldSection title="Opciones" icon="settings-02">
      <div class="options">
        <label class="option">
          <span>Grosor del disco</span>
          <Input
            class="kerf"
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
    <div class="drawing-area">
      <div class="drawing-empty">
        <div class="board-outline" aria-hidden="true">
          <div class="board-dimensions"></div>
        </div>
        <h3>Sin plano de corte</h3>
        <p>Agrega paneles y tableros en stock. Luego pulsa Calcular.</p>
      </div>
    </div>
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
  .toast-layer {
    position: fixed;
    inset: var(--sp-12) var(--sp-12) auto;
    z-index: 40;
    display: grid;
    justify-items: end;
    gap: var(--sp-8);
    pointer-events: none;
  }

  tbody td:not(.empty-row) {
    padding: var(--sp-8) var(--sp-12);
    border-bottom: 1px solid var(--border);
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

  .drawing-area {
    display: grid;
    flex: 1;
    min-height: 23rem;
    padding: var(--sp-24);
    place-items: center;
    text-align: center;
    background-color: var(--bg-drawing);
    background-image:
      linear-gradient(var(--drawing-grid) 1px, transparent 1px),
      linear-gradient(90deg, var(--drawing-grid) 1px, transparent 1px);
    background-size: 24px 24px;
  }

  .drawing-empty h3 {
    font-size: clamp(1.25rem, 2vw, 1.625rem);
    letter-spacing: -0.025em;
  }

  .drawing-empty p {
    max-width: 34ch;
    margin: var(--sp-8) auto 0;
    color: var(--text-secondary);
    text-wrap: balance;
  }

  .board-outline {
    position: relative;
    width: 6.5rem;
    height: 4.25rem;
    margin: 0 auto var(--sp-24);
    border: 1px solid var(--accent);
    background: color-mix(in oklch, var(--accent-soft) 70%, var(--bg-drawing));
  }

  .board-outline::before,
  .board-outline::after {
    position: absolute;
    content: "";
  }

  .board-outline::before {
    inset: 0 33% 0 auto;
    border-right: 1px dashed var(--accent);
  }

  .board-outline::after {
    inset: 53% 0 auto;
    border-top: 1px dashed var(--accent);
  }

  .board-dimensions {
    position: absolute;
    inset: -0.4375rem 0 0 -0.4375rem;
    border-top: 1px solid var(--accent);
    border-left: 1px solid var(--accent);
    opacity: 0.55;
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

  @media (width < 768px) {
    .workspace {
      grid-template-columns: minmax(0, 1fr);
      min-height: calc(100dvh - 3.75rem);
      padding-bottom: calc(4.5rem + env(safe-area-inset-bottom));
    }

    .workspace:not([data-view="list"]) .list,
    .workspace:not([data-view="drawing"]) .drawing,
    .workspace:not([data-view="results"]) .results {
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
