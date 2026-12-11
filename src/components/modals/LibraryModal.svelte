<script lang="ts">
  import { exportLibrary, libraryBytes, mergeBackup } from "$lib/library";
  import { library } from "$lib/library.svelte";
  import type { SavedProject } from "$lib/library";
  import { createProject, type Project } from "$lib/model";
  import { downloadProject } from "$lib/persist";
  import { store } from "$lib/store.svelte";
  import Icon from "../Icon.svelte";
  import Button from "../ui/Button.svelte";
  import Modal from "../ui/Modal.svelte";

  let {
    close,
    notify,
    request,
  }: {
    close: () => void;
    notify: (message: string, error?: boolean) => void;
    /** Corte (o "new") que se pidió abrir desde el selector y espera confirmación. */
    request?: string;
  } = $props();

  const dateFormat = new Intl.DateTimeFormat("es", {
    dateStyle: "medium",
    timeStyle: "short",
  });

  /** Corte (o "new") que espera confirmar porque el abierto tiene cambios. */
  // svelte-ignore state_referenced_locally (solo es el valor inicial)
  let pendingOpen = $state<string | undefined>(request);
  let pendingDelete = $state<string>();
  let status = $state("");
  let error = $state("");
  let backupInput = $state<HTMLInputElement>();

  const current = $derived(library.current);
  const unsaved = $derived(library.unsaved(store.project));
  /** Si ya se guardó, la confirmación pendiente sobra. */
  const confirmNeeded = $derived(library.needsConfirm(store.project));
  /** El corte abierto va primero; el resto, del más reciente al más antiguo. */
  const ordered = $derived(
    current
      ? [current, ...library.entries.filter((entry) => entry !== current)]
      : library.entries,
  );
  const kilobytes = $derived(
    Math.max(1, Math.round(libraryBytes(library.entries) / 1024)),
  );

  function report(action: () => string) {
    status = "";
    error = "";
    try {
      status = action();
    } catch (problem) {
      error =
        problem instanceof Error ? problem.message : "No se pudo completar.";
    }
  }

  function save(asNew: boolean) {
    pendingOpen = undefined;
    pendingDelete = undefined;
    report(() => {
      const entry = library.save(store.project, asNew);
      return `«${entry.project.name}» guardado en este navegador.`;
    });
  }

  function load(project: Project, entry?: SavedProject) {
    library.load(project, entry);
    notify(entry ? `Abierto «${project.name}»` : "Proyecto nuevo");
    close();
  }

  function requestOpen(target: SavedProject | "new", saveFirst?: boolean) {
    const key = target === "new" ? "new" : target.id;
    if (saveFirst === undefined && library.needsConfirm(store.project)) {
      pendingOpen = key;
      pendingDelete = undefined;
      return;
    }
    if (saveFirst) {
      try {
        library.save(store.project);
      } catch (problem) {
        error =
          problem instanceof Error ? problem.message : "No se pudo guardar.";
        return;
      }
    }
    if (target === "new") load(createProject());
    else load(target.project, target);
  }

  function confirmed(saveFirst: boolean) {
    const key = pendingOpen;
    pendingOpen = undefined;
    const entry = library.entries.find(({ id }) => id === key);
    if (key === "new") requestOpen("new", saveFirst);
    else if (entry) requestOpen(entry, saveFirst);
  }

  function remove(entry: SavedProject) {
    pendingDelete = undefined;
    report(() => {
      library.remove(entry.id);
      return `«${entry.project.name}» borrado.`;
    });
  }

  function downloadBackup() {
    const file = new Blob([exportLibrary(library.entries)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(file);
    const link = document.createElement("a");
    link.download = `corto-respaldo-${new Date().toISOString().slice(0, 10)}.json`;
    link.href = url;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1_000);
  }

  async function restore(input: HTMLInputElement) {
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    const text = await file.text();
    report(() => {
      const merged = mergeBackup(library.entries, text);
      library.replaceAll(merged.entries);
      const parts = [
        merged.added &&
          `${merged.added} ${merged.added === 1 ? "corte nuevo" : "cortes nuevos"}`,
        merged.updated &&
          `${merged.updated} ${merged.updated === 1 ? "actualizado" : "actualizados"}`,
      ].filter(Boolean);
      return parts.length
        ? `Respaldo restaurado: ${parts.join(", ")}.`
        : "El respaldo no tenía nada más nuevo que lo guardado.";
    });
  }

  function pieces(project: Project) {
    const count = project.panels.reduce(
      (total, panel) => total + (panel.enabled ? panel.qty : 0),
      0,
    );
    return `${count} ${count === 1 ? "pieza" : "piezas"}`;
  }

  function sheets(project: Project) {
    const count = project.stock.length;
    return `${count} ${count === 1 ? "tablero" : "tableros"}`;
  }
</script>

<svelte:window onstorage={() => library.reload()} />

<input
  type="file"
  accept=".json,application/json"
  aria-label="Restaurar respaldo"
  bind:this={backupInput}
  onchange={(event) => void restore(event.currentTarget)}
  hidden
/>

{#snippet confirmOpen(target: string)}
  {@const reload = target === current?.id}
  <div class="confirm" role="alert">
    <span>
      {reload
        ? "Se perderán los cambios que no guardaste."
        : `«${store.project.name || "Proyecto sin título"}» tiene cambios sin guardar.`}
    </span>
    <span class="row-actions">
      {#if !reload}
        <Button size="sm" variant="secondary" onclick={() => confirmed(true)}
          >Guardar y abrir</Button
        >
      {/if}
      <Button size="sm" onclick={() => confirmed(false)}
        >{reload ? "Descartar cambios" : "Abrir sin guardar"}</Button
      >
      <Button
        size="sm"
        variant="ghost"
        onclick={() => (pendingOpen = undefined)}>Cancelar</Button
      >
    </span>
  </div>
{/snippet}

{#snippet confirmDelete(entry: SavedProject)}
  <div class="confirm" role="alert">
    <span
      >¿Borrar «{entry.project.name}» de este navegador? No se puede deshacer.</span
    >
    <span class="row-actions">
      <Button size="sm" variant="danger" onclick={() => remove(entry)}
        >Borrar</Button
      >
      <Button
        size="sm"
        variant="ghost"
        onclick={() => (pendingDelete = undefined)}>Cancelar</Button
      >
    </span>
  </div>
{/snippet}

<Modal
  open
  onClose={close}
  title="Mis cortes"
  icon="layers-01"
  width="modal-panel-width-lg"
>
  <div class="local-note" role="note">
    <Icon name="alert-02" size={16} />
    <p>
      <strong>Solo en este navegador.</strong> Si borras sus datos o cambias de equipo,
      los cortes se pierden.
    </p>
    <span class="row-actions">
      <Button
        size="sm"
        disabled={!library.entries.length}
        onclick={downloadBackup}>Descargar respaldo</Button
      >
      <Button size="sm" onclick={() => backupInput?.click()}>Restaurar</Button>
    </span>
  </div>

  <div class="toolbar">
    <span class="label">Cortes guardados</span>
    <span class="row-actions">
      {#if current}
        <Button size="sm" variant="ghost" onclick={() => save(true)}
          >Guardar una copia</Button
        >
      {/if}
      <Button size="sm" variant="ghost" onclick={() => requestOpen("new")}
        >Nuevo proyecto</Button
      >
    </span>
  </div>
  {#if pendingOpen === "new" && confirmNeeded}{@render confirmOpen("new")}{/if}

  {#if status}<p class="status" role="status">{status}</p>{/if}
  {#if error}<p class="error" role="alert">{error}</p>{/if}

  <ul class="list">
    {#if !current}
      <li class="current">
        <div class="entry-copy">
          <strong>
            {store.project.name || "Proyecto sin título"}
            <span class="badge">Abierto</span>
          </strong>
          <span class="meta warn">Todavía no está guardado en la lista</span>
        </div>
        <span class="row-actions">
          <Button size="sm" variant="secondary" onclick={() => save(true)}
            >Guardar</Button
          >
        </span>
      </li>
    {/if}
    {#each ordered as entry (entry.id)}
      {@const isCurrent = entry.id === current?.id}
      <li class:current={isCurrent}>
        <div class="entry-copy">
          <strong>
            {entry.project.name || "Proyecto sin título"}
            {#if isCurrent}<span class="badge">Abierto</span>{/if}
          </strong>
          <span class="meta">
            {#if isCurrent && unsaved}
              <span class="warn">Cambios sin guardar</span> ·
            {/if}
            {dateFormat.format(entry.savedAt)} · {pieces(entry.project)} · {sheets(
              entry.project,
            )}{entry.plan ? " · con plano" : ""}
          </span>
        </div>
        <span class="row-actions">
          {#if isCurrent}
            {#if unsaved}
              <Button size="sm" variant="secondary" onclick={() => save(false)}
                >Guardar</Button
              >
              <Button
                size="sm"
                variant="ghost"
                tip="Volver a la versión guardada"
                onclick={() => requestOpen(entry)}>Descartar</Button
              >
            {/if}
          {:else}
            <Button size="sm" onclick={() => requestOpen(entry)}>Abrir</Button>
          {/if}
          <Button
            size="sm"
            variant="ghost"
            tip="Descargar este corte como archivo"
            onclick={() => downloadProject(entry.project)}>Descargar</Button
          >
          <Button
            size="sm"
            variant="ghost"
            class="btn-icon"
            tip="Borrar de este navegador"
            aria-label={`Borrar «${entry.project.name}»`}
            onclick={() => {
              pendingDelete = entry.id;
              pendingOpen = undefined;
            }}
          >
            <Icon name="cancel-01" size={15} />
          </Button>
        </span>
        {#if pendingOpen === entry.id && confirmNeeded}{@render confirmOpen(
            entry.id,
          )}{/if}
        {#if pendingDelete === entry.id}{@render confirmDelete(entry)}{/if}
      </li>
    {/each}
  </ul>
  {#if !library.entries.length}
    <p class="empty">
      Guarda el proyecto abierto para tenerlo en la lista y volver a él cuando
      quieras.
    </p>
  {/if}

  {#snippet footer()}
    <span class="usage">
      {library.entries.length}
      {library.entries.length === 1 ? "corte" : "cortes"} · {kilobytes} KB en este
      navegador
    </span>
    <Button onclick={close}>Cerrar</Button>
  {/snippet}
</Modal>

<style>
  .local-note {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--sp-8) var(--sp-12);
    margin-bottom: var(--sp-16);
    padding: var(--sp-8) var(--sp-12);
    border-radius: var(--radius-sm);
    background: var(--warning-bg);
    color: var(--warning);
    font-size: var(--text-sm);
  }
  .local-note > :global(.icon) {
    flex: none;
  }
  .local-note p {
    flex: 1 1 16rem;
    margin: 0;
  }
  .row-actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--sp-4);
  }
  .toolbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--sp-8);
  }
  .entry-copy {
    display: grid;
    flex: 1 1 14rem;
    min-width: 0;
  }
  .entry-copy strong {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .label {
    color: var(--text-muted);
    font-size: var(--text-xs);
    text-transform: uppercase;
    letter-spacing: 0.06em;
  }
  .meta,
  .usage,
  .empty {
    color: var(--text-muted);
    font-size: var(--text-xs);
  }
  .warn {
    color: var(--warning);
    font-weight: 500;
  }
  .status,
  .error {
    margin: var(--sp-8) 0 0;
    font-size: var(--text-xs);
  }
  .error {
    color: var(--danger);
  }
  .list {
    display: grid;
    gap: var(--sp-4);
    margin: var(--sp-8) 0 0;
    padding: 0;
    list-style: none;
  }
  li {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--sp-4) var(--sp-12);
    padding: var(--sp-8);
    border-radius: var(--radius-sm);
  }
  li:hover,
  li.current {
    background: var(--bg-hover);
  }
  li.current {
    box-shadow: inset 3px 0 var(--accent);
  }
  .badge {
    margin-left: var(--sp-6);
    padding: 1px var(--sp-6);
    border-radius: var(--radius-full);
    background: var(--accent-soft);
    color: var(--accent-soft-text);
    font-size: var(--text-xs);
    font-weight: 500;
  }
  .confirm {
    display: flex;
    flex: 1 0 100%;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--sp-8);
    margin-top: var(--sp-4);
    padding: var(--sp-8);
    border-radius: var(--radius-sm);
    background: var(--warning-bg);
    color: var(--warning);
    font-size: var(--text-xs);
  }
  .empty {
    margin: var(--sp-12) 0 0;
  }
  .usage {
    margin-right: auto;
  }
</style>
