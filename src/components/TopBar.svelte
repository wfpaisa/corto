<script lang="ts">
  import { store } from "$lib/store.svelte";
  import { library } from "$lib/library.svelte";
  import { createProject } from "$lib/model";
  import { downloadProject, importProjectFile } from "$lib/persist";
  import { toCompact } from "$lib/url/compact";
  import { projectBase, readableLink } from "$lib/url/share";
  import { createTheme } from "$lib/theme.svelte";
  import Icon from "./Icon.svelte";
  import Button from "./ui/Button.svelte";
  import Dropdown from "./ui/Dropdown.svelte";
  import Input from "./ui/Input.svelte";
  import MenuItem from "./ui/MenuItem.svelte";
  import MenuSeparator from "./ui/MenuSeparator.svelte";

  const theme = createTheme();
  const themes = [
    { value: "light", label: "Claro", icon: "sun-03" },
    { value: "dark", label: "Oscuro", icon: "moon-02" },
    { value: "system", label: "Sistema", icon: "computer" },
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
      notify("Proyecto importado");
    } catch (error) {
      notify(
        error instanceof Error
          ? error.message
          : "No se pudo importar el proyecto.",
        true,
      );
    }
  }

  function quickSave() {
    try {
      const entry = library.save(store.project);
      notify(`«${entry.project.name}» guardado en este navegador`);
    } catch (error) {
      notify(
        error instanceof Error ? error.message : "No se pudo guardar.",
        true,
      );
    }
  }

  const dateFormat = new Intl.DateTimeFormat("es", {
    dateStyle: "medium",
    timeStyle: "short",
  });
  const saved = $derived(!library.unsaved(store.project));
  const localTip =
    "Los cortes se guardan solo en este navegador y se pierden si borras sus datos. Descarga un respaldo desde Mis cortes.";

  function switchTo(id: string) {
    if (library.needsConfirm(store.project)) {
      openLibrary(id);
      return;
    }
    const entry = library.entries.find((item) => item.id === id);
    if (id === "new") {
      library.load(createProject());
      notify("Proyecto nuevo");
    } else if (entry) {
      library.load(entry.project, entry);
      notify(`Abierto «${entry.project.name}»`);
    }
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

  async function copyLink(readable: boolean) {
    let link: string | undefined;
    if (readable) {
      try {
        link = readableLink(store.project);
      } catch (error) {
        notify(
          error instanceof Error
            ? error.message
            : "El proyecto contiene medidas inválidas.",
          true,
        );
        return;
      }
    }
    try {
      if (link) {
        await navigator.clipboard.writeText(link);
      } else {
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
      }
      notify("Enlace copiado");
    } catch {
      notify("No se pudo copiar el enlace.", true);
    }
  }
</script>

{#snippet switcherItems(close: () => void)}
  <p class="menu-heading">Cortes guardados en este navegador</p>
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
      {entry.project.name || "Proyecto sin título"}
    </MenuItem>
  {:else}
    <p class="menu-empty">Todavía no hay cortes guardados.</p>
  {/each}
  <MenuSeparator />
  <MenuItem
    onclick={() => {
      close();
      switchTo("new");
    }}>Nuevo proyecto</MenuItem
  >
  <MenuItem
    onclick={() => {
      close();
      openLibrary();
    }}>Gestionar cortes y respaldo…</MenuItem
  >
{/snippet}

{#snippet fileItems(close: () => void)}
  <MenuItem
    onclick={() => {
      close();
      downloadProject(store.project);
    }}>Descargar archivo</MenuItem
  >
  <MenuItem
    onclick={() => {
      close();
      fileInput?.click();
    }}>Importar archivo</MenuItem
  >
  <MenuSeparator />
  <MenuItem
    disabled={!canPrint}
    onclick={() => {
      close();
      print();
    }}>Imprimir / PDF</MenuItem
  >
{/snippet}

{#snippet shareItems(close: () => void)}
  <MenuItem
    description={store.result && !store.stale
      ? "Comprimido, con el plano calculado"
      : "Comprimido, sin plano calculado"}
    onclick={() => {
      close();
      void copyLink(false);
    }}>Copiar link</MenuItem
  >
  <MenuItem
    description="Medidas visibles, sin el plano"
    onclick={() => {
      close();
      void copyLink(true);
    }}>Copiar link legible</MenuItem
  >
{/snippet}

<svelte:window onkeydown={saveShortcut} />

<input
  type="file"
  accept=".json,application/json"
  aria-label="Importar archivo del proyecto"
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
        aria-label="Nombre del proyecto"
        placeholder="Proyecto sin título"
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
            tip="Cambiar de corte"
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
      <span class="state-text">{saved ? "Guardado" : "Sin guardar"}</span>
      <span class="local">
        <Icon name="alert-02" size={14} />
        <span class="local-text">solo en este navegador</span>
      </span>
    </button>
  </div>
  <div class="actions">
    <Button
      variant="secondary"
      class="calculate"
      disabled={stopping}
      tip={running
        ? "Detener el cálculo y conservar el mejor esquema"
        : undefined}
      onclick={running ? stop : calculate}
    >
      <Icon name={running ? "stop" : "play"} size={16} />
      {running ? "Calculando…" : "Calcular"}
    </Button>
    <div class="desktop-actions">
      <Button
        tip={`${library.current ? "Guardar cambios" : "Guardar en este navegador"} (Ctrl+S)`}
        disabled={saved}
        onclick={quickSave}>Guardar</Button
      >
      <span class="action-divider"></span>
      <Dropdown align="right">
        {#snippet trigger({ open, toggle })}
          <Button variant="ghost" aria-expanded={open} onclick={toggle}>
            Archivo
            <Icon name="arrow-down-01" size={14} />
          </Button>
        {/snippet}
        {#snippet children(close)}
          {@render fileItems(close)}
        {/snippet}
      </Dropdown>
      <Dropdown align="right">
        {#snippet trigger({ open, toggle })}
          <Button variant="ghost" aria-expanded={open} onclick={toggle}>
            Compartir
            <Icon name="arrow-down-01" size={14} />
          </Button>
        {/snippet}
        {#snippet children(close)}
          {@render shareItems(close)}
        {/snippet}
      </Dropdown>
      <Button variant="ghost" onclick={openAi}>IA</Button>
      <Button
        variant="ghost"
        class="btn-icon"
        tip={`Tema: ${currentTheme.label}. Cambiar a ${nextTheme.label.toLowerCase()}`}
        onclick={() => theme.set(nextTheme.value)}
      >
        <Icon name={currentTheme.icon} size={19} />
      </Button>
      <Button
        variant="ghost"
        class="btn-icon"
        tip="Ajustes"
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
            tip="Opciones del proyecto"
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
            }}>Guardar</MenuItem
          >
          <MenuItem
            onclick={() => {
              close();
              openLibrary();
            }}>Mis cortes</MenuItem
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
            }}>IA</MenuItem
          >
          <MenuItem
            onclick={() => {
              close();
              openSettings();
            }}>Ajustes</MenuItem
          >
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
            Tema: {currentTheme.label}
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

    .project {
      gap: var(--sp-8);
    }

    .actions {
      gap: var(--sp-4);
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
</style>
