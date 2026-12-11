<script lang="ts">
  import { store } from "$lib/store.svelte";
  import { library } from "$lib/library.svelte";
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
    openLibrary: () => void;
    print: () => void;
    canPrint: boolean;
  } = $props();
  let fileInput = $state<HTMLInputElement>();

  async function importFile(input: HTMLInputElement) {
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    try {
      store.replaceProject(await importProjectFile(file));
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
        const text = toCompact(store.project).then(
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

{#snippet saveItems(close: () => void)}
  <p class="local-hint">
    <Icon name="alert-02" size={14} />
    Se guarda solo en este navegador. Descarga un respaldo para no perderlo.
  </p>
  <MenuItem
    onclick={() => {
      close();
      quickSave();
    }}
    >{library.current ? "Guardar cambios" : "Guardar en el navegador"}
    <kbd>Ctrl S</kbd></MenuItem
  >
  <MenuItem
    onclick={() => {
      close();
      openLibrary();
    }}>Mis cortes…</MenuItem
  >
  <MenuSeparator />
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
  <MenuItem
    onclick={() => {
      close();
      void copyLink(false);
    }}>Copiar link</MenuItem
  >
  <MenuItem
    onclick={() => {
      close();
      void copyLink(true);
    }}>Copiar link legible</MenuItem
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
    <Input
      aria-label="Nombre del proyecto"
      placeholder="Proyecto sin título"
      class="project-name"
      value={store.project.name}
      oninput={(event) => store.setName(event.currentTarget.value)}
      onblur={() => store.endEdit()}
    />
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
      <Dropdown align="right">
        {#snippet trigger({ open, toggle })}
          <Button aria-expanded={open} onclick={toggle}>
            Guardar
            <Icon name="arrow-down-01" size={14} />
          </Button>
        {/snippet}
        {#snippet children(close)}
          {@render saveItems(close)}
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
          {@render saveItems(close)}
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

  .local-hint {
    display: flex;
    gap: var(--sp-6);
    max-width: 16rem;
    margin: 0 0 var(--sp-4);
    padding: var(--sp-6) var(--sp-8);
    border-radius: var(--radius-sm);
    background: var(--warning-bg);
    color: var(--warning);
    font-size: var(--text-xs);
    line-height: 1.35;
  }

  .local-hint :global(.icon) {
    flex: none;
    margin-top: 1px;
  }

  kbd {
    margin-left: auto;
    padding-left: var(--sp-12);
    color: var(--text-muted);
    font: inherit;
    font-size: var(--text-xs);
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
  }
</style>
