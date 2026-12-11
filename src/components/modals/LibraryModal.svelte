<script lang="ts">
  import { exportLibrary, libraryBytes, mergeBackup } from "$lib/library";
  import { library } from "$lib/library.svelte";
  import type { SavedProject } from "$lib/library";
  import { createProject, type Project } from "$lib/model";
  import { downloadProject } from "$lib/persist";
  import { store } from "$lib/store.svelte";
  import { i18n, t, tn } from "$lib/i18n/index.svelte";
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

  const dateFormat = $derived(
    new Intl.DateTimeFormat(i18n.locale, {
      dateStyle: "medium",
      timeStyle: "short",
    }),
  );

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
      error = problem instanceof Error ? problem.message : t("library.failed");
    }
  }

  function save(asNew: boolean) {
    pendingOpen = undefined;
    pendingDelete = undefined;
    report(() => {
      const entry = library.save(store.project, asNew);
      return t("top.saved", { name: entry.project.name });
    });
  }

  function load(project: Project, entry?: SavedProject) {
    library.load(project, entry);
    notify(
      entry ? t("top.opened", { name: project.name }) : t("top.newProject"),
    );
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
          problem instanceof Error ? problem.message : t("top.saveFailed");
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
      return t("library.deleted", { name: entry.project.name });
    });
  }

  function downloadBackup() {
    const file = new Blob([exportLibrary(library.entries)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(file);
    const link = document.createElement("a");
    link.download = `${t("library.backupFile")}-${new Date().toISOString().slice(0, 10)}.json`;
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
        merged.added && tn("library.restore.added", merged.added),
        merged.updated && tn("library.restore.updated", merged.updated),
      ].filter(Boolean);
      return parts.length
        ? t("library.restore.done", { parts: parts.join(", ") })
        : t("library.restore.nothing");
    });
  }

  function pieces(project: Project) {
    const count = project.panels.reduce(
      (total, panel) => total + (panel.enabled ? panel.qty : 0),
      0,
    );
    return tn("library.pieces", count);
  }

  function sheets(project: Project) {
    const count = project.stock.length;
    return tn("library.sheets", count);
  }
</script>

<svelte:window onstorage={() => library.reload()} />

<input
  type="file"
  accept=".json,application/json"
  aria-label={t("library.restoreLabel")}
  bind:this={backupInput}
  onchange={(event) => void restore(event.currentTarget)}
  hidden
/>

{#snippet confirmOpen(target: string)}
  {@const reload = target === current?.id}
  <div class="confirm" role="alert">
    <span>
      {reload
        ? t("library.confirm.discard")
        : t("library.confirm.unsaved", {
            name: store.project.name || t("project.untitled"),
          })}
    </span>
    <span class="row-actions">
      {#if !reload}
        <Button size="sm" variant="secondary" onclick={() => confirmed(true)}
          >{t("library.saveAndOpen")}</Button
        >
      {/if}
      <Button size="sm" onclick={() => confirmed(false)}
        >{reload
          ? t("library.discardChanges")
          : t("library.openWithoutSaving")}</Button
      >
      <Button
        size="sm"
        variant="ghost"
        onclick={() => (pendingOpen = undefined)}>{t("common.cancel")}</Button
      >
    </span>
  </div>
{/snippet}

{#snippet confirmDelete(entry: SavedProject)}
  <div class="confirm" role="alert">
    <span>{t("library.confirm.delete", { name: entry.project.name })}</span>
    <span class="row-actions">
      <Button size="sm" variant="danger" onclick={() => remove(entry)}
        >{t("library.delete")}</Button
      >
      <Button
        size="sm"
        variant="ghost"
        onclick={() => (pendingDelete = undefined)}>{t("common.cancel")}</Button
      >
    </span>
  </div>
{/snippet}

<Modal
  open
  onClose={close}
  title={t("top.library")}
  icon="layers-01"
  width="modal-panel-width-lg"
>
  <div class="local-note" role="note">
    <Icon name="alert-02" size={16} />
    <p>
      <strong>{t("library.note.title")}</strong>
      {t("library.note.text")}
    </p>
    <span class="row-actions">
      <Button
        size="sm"
        disabled={!library.entries.length}
        onclick={downloadBackup}>{t("library.downloadBackup")}</Button
      >
      <Button size="sm" onclick={() => backupInput?.click()}
        >{t("library.restore")}</Button
      >
    </span>
  </div>

  <div class="toolbar">
    <span class="label">{t("library.saved")}</span>
    <span class="row-actions">
      {#if current}
        <Button size="sm" variant="ghost" onclick={() => save(true)}
          >{t("library.saveCopy")}</Button
        >
      {/if}
      <Button size="sm" variant="ghost" onclick={() => requestOpen("new")}
        >{t("top.newProjectAction")}</Button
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
            {store.project.name || t("project.untitled")}
            <span class="badge">{t("library.open.badge")}</span>
          </strong>
          <span class="meta warn">{t("library.notSaved")}</span>
        </div>
        <span class="row-actions">
          <Button size="sm" variant="secondary" onclick={() => save(true)}
            >{t("top.save")}</Button
          >
        </span>
      </li>
    {/if}
    {#each ordered as entry (entry.id)}
      {@const isCurrent = entry.id === current?.id}
      <li class:current={isCurrent}>
        <div class="entry-copy">
          <strong>
            {entry.project.name || t("project.untitled")}
            {#if isCurrent}<span class="badge">{t("library.open.badge")}</span
              >{/if}
          </strong>
          <span class="meta">
            {#if isCurrent && unsaved}
              <span class="warn">{t("library.unsavedChanges")}</span> ·
            {/if}
            {dateFormat.format(entry.savedAt)} · {pieces(entry.project)} · {sheets(
              entry.project,
            )}{entry.plan ? ` · ${t("library.withPlan")}` : ""}
          </span>
        </div>
        <span class="row-actions">
          {#if isCurrent}
            {#if unsaved}
              <Button size="sm" variant="secondary" onclick={() => save(false)}
                >{t("top.save")}</Button
              >
              <Button
                size="sm"
                variant="ghost"
                tip={t("library.discard.tip")}
                onclick={() => requestOpen(entry)}
                >{t("library.discard")}</Button
              >
            {/if}
          {:else}
            <Button size="sm" onclick={() => requestOpen(entry)}
              >{t("library.open")}</Button
            >
          {/if}
          <Button
            size="sm"
            variant="ghost"
            tip={t("library.download.tip")}
            onclick={() => downloadProject(entry.project)}
            >{t("library.download")}</Button
          >
          <Button
            size="sm"
            variant="ghost"
            class="btn-icon"
            tip={t("library.delete.tip")}
            aria-label={t("library.delete.label", { name: entry.project.name })}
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
      {t("library.empty")}
    </p>
  {/if}

  {#snippet footer()}
    <span class="usage">
      {tn("library.usage", library.entries.length, { kb: kilobytes })}
    </span>
    <Button onclick={close}>{t("common.close")}</Button>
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
