<script lang="ts">
  import { store } from "$lib/store.svelte";
  import { library } from "$lib/library.svelte";
  import { createProject } from "$lib/model";
  import { downloadProject, importProjectFile } from "$lib/persist";
  import { toCompact } from "$lib/url/compact";
  import { projectBase } from "$lib/url/share";
  import { createTheme } from "$lib/theme.svelte";
  import { i18n, t } from "$lib/i18n/index.svelte";
  import Icon from "./Icon.svelte";
  import Button from "./ui/Button.svelte";
  import Dropdown from "./ui/Dropdown.svelte";
  import Input from "./ui/Input.svelte";
  import MenuItem from "./ui/MenuItem.svelte";
  import MenuSeparator from "./ui/MenuSeparator.svelte";

  const REPO_URL = "https://github.com/wfpaisa/corto";
  const repoTip = $derived(t("top.repo", { version: __APP_VERSION__ }));

  const theme = createTheme();
  const themes = [
    { value: "light", label: "top.theme.light", icon: "sun-03" },
    { value: "dark", label: "top.theme.dark", icon: "moon-02" },
    { value: "system", label: "top.theme.system", icon: "computer" },
  ] as const;

  const themeIndex = $derived(
    themes.findIndex(({ value }) => value === theme.preference),
  );
  const currentTheme = $derived(themes[themeIndex]);
  const nextTheme = $derived(themes[(themeIndex + 1) % themes.length]);
  let {
    notify,
    calculate,
    stop,
    running,
    stopping,
    openSettings,
    openAi,
    openLibrary,
    print,
    canPrint,
  }: {
    notify: (message: string, error?: boolean) => void;
    calculate: () => void;
    stop: () => void;
    running: boolean;
    stopping: boolean;
    openSettings: () => void;
    openAi: () => void;
    /** `request`: corte (o "new") que el selector quiere abrir y necesita confirmar. */
    openLibrary: (request?: string) => void;
    print: () => void;
    canPrint: boolean;
  } = $props();
  let fileInput = $state<HTMLInputElement>();

  async function importFile(input: HTMLInputElement) {
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    try {
      library.load(await importProjectFile(file));
      notify(t("top.imported"));
    } catch (error) {
      notify(
        error instanceof Error ? error.message : t("top.importFailed"),
        true,
      );
    }
  }

  function quickSave() {
    try {
      const entry = library.save(store.project);
      notify(t("top.saved", { name: entry.project.name }));
    } catch (error) {
      notify(
        error instanceof Error ? error.message : t("top.saveFailed"),
        true,
      );
    }
  }

  const dateFormat = $derived(
    new Intl.DateTimeFormat(i18n.locale, {
      dateStyle: "medium",
      timeStyle: "short",
    }),
  );
  const saved = $derived(!library.unsaved(store.project));
  const localTip = $derived(t("top.localTip"));

  function switchTo(id: string) {
    if (library.needsConfirm(store.project)) {
      openLibrary(id);
      return;
    }
    const entry = library.entries.find((item) => item.id === id);
    if (id === "new") {
      library.load(createProject());
      notify(t("top.newProject"));
    } else if (entry) {
      library.load(entry.project, entry);
      notify(t("top.opened", { name: entry.project.name }));
    }
  }

  /** Ctrl+Z fuera de los campos de texto, que conservan su propio deshacer. */
  function historyShortcut(event: KeyboardEvent) {
    if (
      event.defaultPrevented ||
      !(event.ctrlKey || event.metaKey) ||
      event.altKey
    )
      return;
    const target = event.target;
    if (
      target instanceof HTMLElement &&
      target.closest("input, textarea, select, [contenteditable]")
    )
      return;
    const key = event.key.toLowerCase();
    const redo = (key === "z" && event.shiftKey) || key === "y";
    if (key !== "z" && key !== "y") return;
    event.preventDefault();
    if (redo) store.redo();
    else store.undo();
  }

  function shortcuts(event: KeyboardEvent) {
    saveShortcut(event);
    historyShortcut(event);
  }

  function saveShortcut(event: KeyboardEvent) {
    if (
      (event.ctrlKey || event.metaKey) &&
      !event.altKey &&
      !event.shiftKey &&
      event.key.toLowerCase() === "s"
    ) {
      event.preventDefault();
      quickSave();
    }
  }

  const shareHint = $derived(
    store.result && !store.stale
      ? t("top.shareHint.plan")
      : t("top.shareHint.noPlan"),
  );

  /** El botón confirma la copia unos segundos, además del aviso. */
  let copied = $state(false);
  let copiedTimer: ReturnType<typeof setTimeout> | undefined;

  /** Copia el proyecto tal como está; con el plano si está calculado y al día. */
  async function copyLink() {
    try {
      // ClipboardItem conserva el gesto durante la compresión.
      const base = projectBase();
      const layout =
        store.result && !store.stale ? store.result.layout : undefined;
      const text = toCompact(store.project, layout).then(
        (hash) => new Blob([base + hash], { type: "text/plain" }),
      );
      await navigator.clipboard.write([
        new ClipboardItem({ "text/plain": text }),
      ]);
      notify(layout ? t("top.copied.plan") : t("top.copied.noPlan"));
      copied = true;
      clearTimeout(copiedTimer);
      copiedTimer = setTimeout(() => (copied = false), 2000);
    } catch {
      notify(t("top.copyFailed"), true);
    }
  }
</script>

{#snippet switcherItems(close: () => void)}
  <p class="menu-heading">{t("top.switcher.heading")}</p>
  {#each library.entries.slice(0, 8) as entry (entry.id)}
    {@const isCurrent = entry.id === library.current?.id}
    <MenuItem
      class={isCurrent ? "current-entry" : undefined}
      description={dateFormat.format(entry.savedAt)}
      onclick={() => {
        close();
        if (!isCurrent) switchTo(entry.id);
      }}
    >
      {#snippet icon()}<span class="entry-mark" aria-hidden="true"
          >{#if isCurrent}<Icon
              name="checkmark-square-02"
              size={16}
            />{/if}</span
        >{/snippet}
      {entry.project.name || t("project.untitled")}
    </MenuItem>
  {:else}
    <p class="menu-empty">{t("top.switcher.empty")}</p>
  {/each}
  <MenuSeparator />
  <MenuItem
    onclick={() => {
      close();
      switchTo("new");
    }}>{t("top.newProjectAction")}</MenuItem
  >
  <MenuItem
    onclick={() => {
      close();
      openLibrary();
    }}>{t("top.switcher.manage")}</MenuItem
  >
{/snippet}

{#snippet fileItems(close: () => void)}
  <MenuItem
    onclick={() => {
      close();
      downloadProject(store.project);
    }}>{t("top.file.download")}</MenuItem
  >
  <MenuItem
    onclick={() => {
      close();
      fileInput?.click();
    }}>{t("top.file.import")}</MenuItem
  >
  <MenuSeparator />
  <MenuItem
    disabled={!canPrint}
    onclick={() => {
      close();
      print();
    }}>{t("top.file.print")}</MenuItem
  >
{/snippet}

{#snippet shareItems(close: () => void)}
  <MenuItem
    description={shareHint}
    onclick={() => {
      close();
      void copyLink();
    }}>{t("top.copyLink")}</MenuItem
  >
{/snippet}

<svelte:window onkeydown={shortcuts} />

<input
  type="file"
  accept=".json,application/json"
  aria-label={t("top.file.importLabel")}
  bind:this={fileInput}
  onchange={(event) => void importFile(event.currentTarget)}
  hidden
/>

<header class="top-bar">
  <div class="project">
    <h1>Corto</h1>
    <span class="project-divider"></span>
    <div class="switcher">
      <Input
        aria-label={t("top.projectName")}
        placeholder={t("project.untitled")}
        class="project-name"
        value={store.project.name}
        oninput={(event) => store.setName(event.currentTarget.value)}
        onblur={() => store.endEdit()}
      />
      <Dropdown class="switcher-menu">
        {#snippet trigger({ open, toggle })}
          <Button
            variant="ghost"
            class="btn-icon switcher-toggle"
            tip={t("top.switcher.tip")}
            aria-expanded={open}
            onclick={toggle}
          >
            <Icon name="arrow-down-01" size={16} />
          </Button>
        {/snippet}
        {#snippet children(close)}
          {@render switcherItems(close)}
        {/snippet}
      </Dropdown>
    </div>
    <button
      type="button"
      class="save-state"
      class:saved
      title={localTip}
      onclick={() => openLibrary()}
    >
      <span class="state-text"
        >{saved ? t("top.state.saved") : t("top.state.unsaved")}</span
      >
      <span class="local">
        <Icon name="alert-02" size={14} />
        <span class="local-text">{t("top.state.local")}</span>
      </span>
    </button>
  </div>
  <div class="actions">
    <div class="history">
      <Button
        variant="ghost"
        class="btn-icon"
        tip={`${t("top.undo")} (Ctrl+Z)`}
        aria-label={t("top.undo")}
        disabled={!store.canUndo}
        onclick={() => store.undo()}
      >
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
          <path d="M9 14 4 9l5-5" />
          <path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />
        </svg>
      </Button>
      <Button
        variant="ghost"
        class="btn-icon"
        tip={`${t("top.redo")} (Ctrl+Shift+Z)`}
        aria-label={t("top.redo")}
        disabled={!store.canRedo}
        onclick={() => store.redo()}
      >
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
          <path d="m15 14 5-5-5-5" />
          <path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13" />
        </svg>
      </Button>
    </div>
    <Button
      variant="secondary"
      class="calculate"
      disabled={stopping}
      tip={running ? t("top.stopTip") : undefined}
      onclick={running ? stop : calculate}
    >
      <Icon name={running ? "stop" : "play"} size={16} />
      {running ? t("top.calculating") : t("top.calculate")}
    </Button>
    <div class="desktop-actions">
      <Button
        tip={`${library.current ? t("top.saveChanges") : t("top.saveHere")} (Ctrl+S)`}
        disabled={saved}
        onclick={quickSave}>{t("top.save")}</Button
      >
      <span class="action-divider"></span>
      <Dropdown align="right">
        {#snippet trigger({ open, toggle })}
          <Button variant="ghost" aria-expanded={open} onclick={toggle}>
            {t("top.file")}
            <Icon name="arrow-down-01" size={14} />
          </Button>
        {/snippet}
        {#snippet children(close)}
          {@render fileItems(close)}
        {/snippet}
      </Dropdown>
      <Button
        variant="ghost"
        class={copied ? "copied" : undefined}
        tip={shareHint}
        onclick={() => void copyLink()}
      >
        {#if copied}
          <Icon name="checkmark-square-02" size={16} />
          {t("top.copiedButton")}
        {:else}
          {t("top.copyLink")}
        {/if}
      </Button>
      <Button variant="ghost" onclick={openAi}>{t("top.ai")}</Button>
      <a
        class="btn btn-ghost btn-icon repo-link"
        href={REPO_URL}
        target="_blank"
        rel="noopener noreferrer"
        title={repoTip}
        aria-label={repoTip}
      >
        <svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true">
          <path
            d="M12 2C6.48 2 2 6.58 2 12.25c0 4.53 2.87 8.37 6.84 9.73.5.1.68-.22.68-.49 0-.24-.01-.89-.01-1.74-2.78.62-3.37-1.37-3.37-1.37-.45-1.19-1.11-1.5-1.11-1.5-.91-.64.07-.62.07-.62 1 .07 1.53 1.06 1.53 1.06.89 1.57 2.34 1.12 2.91.86.09-.67.35-1.12.63-1.38-2.22-.26-4.56-1.14-4.56-5.06 0-1.12.39-2.03 1.03-2.75-.1-.26-.45-1.3.1-2.71 0 0 .84-.28 2.75 1.05A9.3 9.3 0 0 1 12 6.84c.85 0 1.7.12 2.5.35 1.91-1.33 2.75-1.05 2.75-1.05.55 1.41.2 2.45.1 2.71.64.72 1.03 1.63 1.03 2.75 0 3.93-2.34 4.8-4.57 5.06.36.32.68.94.68 1.9 0 1.37-.01 2.47-.01 2.81 0 .27.18.59.69.49A10.03 10.03 0 0 0 22 12.25C22 6.58 17.52 2 12 2Z"
          />
        </svg>
      </a>
      <Button
        variant="ghost"
        class="btn-icon"
        tip={t("top.theme.tip", {
          current: t(currentTheme.label),
          next: t(nextTheme.label),
        })}
        onclick={() => theme.set(nextTheme.value)}
      >
        <Icon name={currentTheme.icon} size={19} />
      </Button>
      <Button
        variant="ghost"
        class="btn-icon"
        tip={t("top.settings")}
        onclick={openSettings}
      >
        <Icon name="settings-02" size={19} />
      </Button>
    </div>
    <div class="mobile-actions">
      <Dropdown align="right">
        {#snippet trigger({ open, toggle })}
          <Button
            class="btn-icon"
            variant="ghost"
            aria-expanded={open}
            tip={t("top.projectOptions")}
            onclick={toggle}
          >
            <Icon name="more-vertical" size={22} />
          </Button>
        {/snippet}
        {#snippet children(close)}
          <MenuItem
            disabled={saved}
            onclick={() => {
              close();
              quickSave();
            }}>{t("top.save")}</MenuItem
          >
          <MenuItem
            onclick={() => {
              close();
              openLibrary();
            }}>{t("top.library")}</MenuItem
          >
          <MenuSeparator />
          {@render fileItems(close)}
          <MenuSeparator />
          {@render shareItems(close)}
          <MenuSeparator />
          <MenuItem
            onclick={() => {
              close();
              openAi();
            }}>{t("top.ai")}</MenuItem
          >
          <MenuItem
            onclick={() => {
              close();
              openSettings();
            }}>{t("top.settings")}</MenuItem
          >
          <MenuItem
            onclick={() => {
              close();
              window.open(REPO_URL, "_blank", "noopener,noreferrer");
            }}
          >
            {#snippet icon()}<svg
                class="repo-icon"
                viewBox="0 0 24 24"
                width="17"
                height="17"
                aria-hidden="true"
                ><path
                  d="M12 2C6.48 2 2 6.58 2 12.25c0 4.53 2.87 8.37 6.84 9.73.5.1.68-.22.68-.49 0-.24-.01-.89-.01-1.74-2.78.62-3.37-1.37-3.37-1.37-.45-1.19-1.11-1.5-1.11-1.5-.91-.64.07-.62.07-.62 1 .07 1.53 1.06 1.53 1.06.89 1.57 2.34 1.12 2.91.86.09-.67.35-1.12.63-1.38-2.22-.26-4.56-1.14-4.56-5.06 0-1.12.39-2.03 1.03-2.75-.1-.26-.45-1.3.1-2.71 0 0 .84-.28 2.75 1.05A9.3 9.3 0 0 1 12 6.84c.85 0 1.7.12 2.5.35 1.91-1.33 2.75-1.05 2.75-1.05.55 1.41.2 2.45.1 2.71.64.72 1.03 1.63 1.03 2.75 0 3.93-2.34 4.8-4.57 5.06.36.32.68.94.68 1.9 0 1.37-.01 2.47-.01 2.81 0 .27.18.59.69.49A10.03 10.03 0 0 0 22 12.25C22 6.58 17.52 2 12 2Z"
                /></svg
              >{/snippet}
            {repoTip}
          </MenuItem>
          <MenuSeparator />
          <MenuItem
            onclick={() => {
              theme.set(nextTheme.value);
              close();
            }}
          >
            {#snippet icon()}<Icon
                name={currentTheme.icon}
                size={17}
              />{/snippet}
            {t("top.theme.current", { current: t(currentTheme.label) })}
          </MenuItem>
        {/snippet}
      </Dropdown>
    </div>
  </div>
</header>

<style>
  .top-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--sp-12);
    min-height: 4rem;
    padding: var(--sp-8) clamp(0.75rem, 2vw, 1.5rem);
    border-bottom: 1px solid var(--border);
    background: var(--bg-level2);
  }

  .project,
  .actions,
  .desktop-actions {
    display: flex;
    align-items: center;
    gap: var(--sp-8);
  }

  .project {
    flex: 1;
    min-width: 0;
    gap: var(--sp-12);
  }

  h1 {
    color: var(--accent-soft-text);
    font-size: 1.75rem;
    font-weight: 850;
    line-height: 1;
    letter-spacing: -0.075em;
  }

  .project-divider {
    flex: none;
    height: 1.5rem;
    border-left: 1px solid var(--border);
  }

  .project :global(.project-name) {
    min-width: 0;
    width: min(15rem, 100%);
    padding-inline: var(--sp-8);
    border-color: transparent;
    background: transparent;
    text-overflow: ellipsis;
    font-weight: 550;
  }

  .project :global(.project-name:hover),
  .project :global(.project-name:focus) {
    border-color: var(--border-strong);
    background: var(--bg-field);
  }

  .history {
    display: flex;
    align-items: center;
  }
  .repo-link {
    text-decoration: none;
  }
  .repo-link svg,
  .repo-icon {
    fill: currentColor;
  }
  .history svg {
    fill: none;
    stroke: currentColor;
    stroke-width: 1.5;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
  .actions :global(.btn:disabled:not(.calculate)) {
    color: var(--text-muted);
  }

  .actions :global(.calculate:disabled) {
    border-color: var(--accent-soft);
    background: var(--accent-soft);
    color: var(--accent-soft-text);
  }

  .mobile-actions {
    display: none;
  }

  .switcher {
    display: flex;
    align-items: center;
    min-width: 0;
    border: 1px solid transparent;
    border-radius: var(--radius-sm);
  }

  .switcher:hover,
  .switcher:focus-within {
    border-color: var(--border-strong);
    background: var(--bg-field);
  }

  .switcher :global(.project-name),
  .switcher :global(.project-name:hover),
  .switcher :global(.project-name:focus) {
    border-color: transparent;
    background: transparent;
  }

  .switcher :global(.switcher-toggle) {
    flex: none;
    border-radius: 0 var(--radius-sm) var(--radius-sm) 0;
  }

  :global(.switcher-menu) {
    min-width: 17rem;
  }

  .menu-heading,
  .menu-empty {
    margin: 0;
    padding: var(--sp-6) var(--sp-8);
    color: var(--text-muted);
    font-size: var(--text-xs);
  }

  .menu-heading {
    font-weight: 600;
  }

  .entry-mark {
    display: inline-flex;
    flex: none;
    width: 16px;
    color: var(--accent);
  }

  .save-state {
    display: inline-flex;
    flex: none;
    align-items: center;
    gap: var(--sp-6);
    padding: var(--sp-4) var(--sp-8);
    border: 0;
    border-radius: var(--radius-full);
    background: var(--warning-bg);
    color: var(--warning);
    font: inherit;
    font-size: var(--text-xs);
    white-space: nowrap;
    cursor: pointer;
  }

  .save-state.saved {
    background: var(--bg-hover);
    color: var(--text-muted);
  }

  .save-state:hover {
    filter: brightness(0.97);
  }

  .save-state:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }

  .state-text {
    font-weight: 600;
  }

  .local {
    display: inline-flex;
    align-items: center;
    gap: var(--sp-4);
    padding-left: var(--sp-6);
    border-left: 1px solid currentColor;
  }

  .action-divider {
    height: 1.5rem;
    margin-inline: var(--sp-4);
    border-left: 1px solid var(--border);
  }

  @media screen and (width < 1180px) {
    .local-text {
      display: none;
    }
  }

  /* Tablet: queda Guardar a la vista y el resto pasa al menú de tres puntos. */
  @media screen and (width < 1000px) and (width >= 768px) {
    .desktop-actions > :global(:not(:first-child)) {
      display: none;
    }

    .mobile-actions {
      display: flex;
    }
  }

  @media screen and (width < 940px) and (width >= 768px) {
    .save-state .state-text {
      display: none;
    }

    .local {
      padding-left: 0;
      border-left: 0;
    }
  }

  @media screen and (width < 768px) {
    .top-bar {
      min-height: 3.75rem;
      padding-block: calc(var(--sp-6) + env(safe-area-inset-top)) var(--sp-6);
      padding-left: max(0.75rem, env(safe-area-inset-left));
      padding-right: max(0.75rem, env(safe-area-inset-right));
      gap: var(--sp-4);
    }

    .top-bar :global(.btn),
    .project :global(.project-name) {
      min-height: 44px;
    }

    .mobile-actions :global(.btn-icon) {
      width: 44px;
    }

    .mobile-actions :global(.menu button) {
      min-height: 44px;
    }

    /* Dos filas si no cabe: marca y acciones arriba, nombre del proyecto debajo. */
    .top-bar {
      flex-wrap: wrap;
    }

    .project {
      display: contents;
    }

    .project-divider {
      display: none;
    }

    .actions {
      order: 1;
      margin-inline-start: auto;
      gap: var(--sp-4);
    }

    .switcher {
      order: 2;
      flex: 1 1 10rem;
    }

    .save-state {
      order: 2;
    }

    h1 {
      font-size: 1.5rem;
    }

    .desktop-actions {
      display: none;
    }

    .mobile-actions {
      display: flex;
    }

    .switcher :global(.switcher-toggle) {
      width: 36px;
    }

    .save-state {
      min-height: 32px;
    }

    .save-state .state-text {
      display: none;
    }

    .local {
      padding-left: 0;
      border-left: 0;
    }
  }
  .desktop-actions :global(.copied) {
    color: var(--success, var(--accent));
  }
</style>
