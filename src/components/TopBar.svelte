<script lang="ts">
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
  let projectName = $state("Proyecto sin título");
</script>

<header class="top-bar">
  <div class="project">
    <h1>Corto</h1>
    <span class="project-divider"></span>
    <Input
      aria-label="Nombre del proyecto"
      placeholder="Proyecto sin título"
      class="project-name"
      bind:value={projectName}
    />
  </div>
  <div class="actions">
    <Button variant="secondary" class="calculate" disabled>
      <Icon name="play" size={16} />
      Calcular
    </Button>
    <div class="desktop-actions">
      <Button disabled>
        Guardar
        <Icon name="arrow-down-01" size={14} />
      </Button>
      <Button variant="ghost" disabled>IA</Button>
      <Button
        variant="ghost"
        class="btn-icon"
        tip={`Tema: ${currentTheme.label}. Cambiar a ${nextTheme.label.toLowerCase()}`}
        onclick={() => theme.set(nextTheme.value)}
      >
        <Icon name={currentTheme.icon} size={19} />
      </Button>
      <Button variant="ghost" class="btn-icon" tip="Ajustes" disabled>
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
          <MenuItem disabled>Guardar</MenuItem>
          <MenuItem disabled>IA</MenuItem>
          <MenuItem disabled>Ajustes</MenuItem>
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

  @media (width < 768px) {
    .top-bar {
      min-height: 3.75rem;
      padding-block: var(--sp-6);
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
