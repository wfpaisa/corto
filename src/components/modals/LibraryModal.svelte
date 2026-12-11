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

{#snippet confirmOpen()}
  <div class="confirm" role="alert">
    <span>El proyecto abierto tiene cambios sin guardar.</span>
    <span class="confirm-actions">
      {#if pendingOpen !== current?.id}
        <Button size="sm" variant="secondary" onclick={() => confirmed(true)}
          >Guardar y abrir</Button
        >
      {/if}
      <Button size="sm" onclick={() => confirmed(false)}
        >{pendingOpen === current?.id
          ? "Descartar cambios"
          : "Abrir sin guardar"}</Button
      >
      <Button
        size="sm"
        variant="ghost"
        onclick={() => (pendingOpen = undefined)}>Cancelar</Button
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
    <Icon name="alert-02" size={18} />
    <div>
      <p>
        <strong>Todo se guarda solo en este navegador.</strong> Si borras los datos
        de navegación, usas una ventana privada o cambias de equipo, los cortes se
        pierden. Descarga un respaldo de vez en cuando.
      </p>
      <span class="note-actions">
        <Button
          size="sm"
          disabled={!library.entries.length}
          onclick={downloadBackup}>Descargar respaldo</Button
        >
        <Button size="sm" variant="ghost" onclick={() => backupInput?.click()}
          >Restaurar respaldo</Button
        >
      </span>
    </div>
  </div>

  <section class="open-project" aria-label="Proyecto abierto">
    <div class="open-copy">
      <span class="label">Proyecto abierto</span>
      <strong>{store.project.name || "Proyecto sin título"}</strong>
      <span class="meta">
        {#if !current}
          No está en la lista
        {:else if unsaved}
          Cambios sin guardar en «{current.project.name}»
        {:else}
          Guardado {dateFormat.format(current.savedAt)}
        {/if}
      </span>
    </div>
    <span class="open-actions">
      {#if current}
        <Button
          variant="secondary"
          disabled={!unsaved}
          onclick={() => save(false)}>Guardar cambios</Button
        >
        <Button onclick={() => save(true)}>Guardar como nuevo</Button>
      {:else}
        <Button variant="secondary" onclick={() => save(true)}
          >Guardar en la lista</Button
        >
      {/if}
      <Button variant="ghost" onclick={() => requestOpen("new")}
        >Nuevo proyecto</Button
      >
    </span>
    {#if pendingOpen === "new"}{@render confirmOpen()}{/if}
  </section>

  {#if status}<p class="status" role="status">{status}</p>{/if}
  {#if error}<p class="error" role="alert">{error}</p>{/if}

  {#if library.entries.length}
    <ul class="list">
      {#each library.entries as entry (entry.id)}
        {@const isCurrent = entry.id === current?.id}
        <li class:current={isCurrent}>
          <div class="entry-copy">
            <strong>
              {entry.project.name || "Proyecto sin título"}
              {#if isCurrent}<span class="badge">Abierto</span>{/if}
            </strong>
            <span class="meta">
              {dateFormat.format(entry.savedAt)} · {pieces(entry.project)} · {sheets(
                entry.project,
              )}
            </span>
          </div>
          <span class="entry-actions">
            <Button
              size="sm"
              disabled={isCurrent && !unsaved}
              tip={isCurrent && unsaved
                ? "Volver a la versión guardada"
                : undefined}
              onclick={() => requestOpen(entry)}
              >{isCurrent ? "Recargar" : "Abrir"}</Button
            >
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
          {#if pendingOpen === entry.id}{@render confirmOpen()}{/if}
          {#if pendingDelete === entry.id}
            <div class="confirm" role="alert">
              <span
                >¿Borrar «{entry.project.name}» de este navegador? No se puede
                deshacer.</span
              >
              <span class="confirm-actions">
                <Button size="sm" variant="danger" onclick={() => remove(entry)}
                  >Borrar</Button
                >
                <Button
                  size="sm"
                  variant="ghost"
                  onclick={() => (pendingDelete = undefined)}>No</Button
                >
              </span>
            </div>
          {/if}
        </li>
      {/each}
    </ul>
  {:else}
    <p class="empty">
      Todavía no hay cortes guardados. Usa «Guardar en la lista» para guardar el
      proyecto abierto y volver a él después.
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
    gap: var(--sp-8);
    margin-bottom: var(--sp-16);
    padding: var(--sp-12);
    border-radius: var(--radius-sm);
    background: var(--warning-bg);
    color: var(--warning);
  }
  .local-note > :global(.icon) {
    flex: none;
    margin-top: 2px;
  }
  .local-note p {
    margin: 0 0 var(--sp-8);
  }
  .note-actions,
  .open-actions,
  .entry-actions,
  .confirm-actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--sp-6);
  }
  .open-project {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--sp-12);
    padding-bottom: var(--sp-16);
    border-bottom: 1px solid var(--border);
  }
  .open-copy,
  .entry-copy {
    display: grid;
    min-width: 0;
  }
  .open-copy strong,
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
  .status,
  .error {
    margin: var(--sp-12) 0 0;
    font-size: var(--text-xs);
  }
  .error {
    color: var(--danger);
  }
  .list {
    display: grid;
    gap: var(--sp-4);
    margin: var(--sp-12) 0 0;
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
  .entry-copy {
    flex: 1 1 14rem;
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
    justify-content: end;
    gap: var(--sp-8);
    font-size: var(--text-xs);
  }
  .empty {
    margin: var(--sp-16) 0 0;
  }
  .usage {
    margin-right: auto;
  }
</style>
