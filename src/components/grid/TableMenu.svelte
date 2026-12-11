<script lang="ts">
  import { downloadCsv, downloadExcel, readTableFile } from "$lib/excel";
  import type { Snippet } from "svelte";
  import Icon from "../Icon.svelte";
  import Dropdown from "../ui/Dropdown.svelte";
  import MenuItem from "../ui/MenuItem.svelte";
  import MenuSeparator from "../ui/MenuSeparator.svelte";

  let {
    label,
    count,
    matrix,
    template,
    load,
    paste,
    copy,
    clear,
    notify,
    extra,
  }: {
    label: string;
    count: number;
    matrix: () => (string | number)[][];
    template: () => string[][];
    load: (rows: string[][], replace: boolean) => number;
    paste: (text: string) => void;
    copy: () => string;
    clear: () => void;
    notify: (message: string, error?: boolean) => void;
    /** Acciones propias de la tabla, arriba del menú. Recibe `close`. */
    extra?: Snippet<[() => void]>;
  } = $props();

  let input: HTMLInputElement;
  let replacing = false;
  let busy = $state(false);
  const filename = $derived(label.toLowerCase().replaceAll(" ", "-"));

  function chooseFile(replace: boolean) {
    replacing = replace;
    input.accept = replace ? ".csv,text/csv" : ".csv,.tsv,.xlsx,text/csv";
    input.click();
  }

  async function openFile() {
    const file = input.files?.[0];
    const replace = replacing;
    input.value = "";
    if (!file || busy) return;
    busy = true;
    try {
      const rows = await readTableFile(file);
      const added = load(rows, replace);
      notify(added === 1 ? "Se cargó 1 fila." : `Se cargaron ${added} filas.`);
    } catch {
      notify(
        "No se pudo cargar la lista. Revisa las columnas y el formato del archivo.",
        true,
      );
    } finally {
      busy = false;
    }
  }

  async function pasteClipboard() {
    try {
      const text = await navigator.clipboard.readText();
      if (text) paste(text);
    } catch {
      notify("Selecciona una celda y pega con Ctrl+V o ⌘V.", true);
    }
  }

  async function copyClipboard() {
    try {
      await navigator.clipboard.writeText(copy());
      notify("Lista copiada al portapapeles.");
    } catch {
      notify("Selecciona las celdas y copia con Ctrl+C o ⌘C.", true);
    }
  }

  async function exportExcel() {
    try {
      await downloadExcel(matrix(), label, `${filename}.xlsx`);
    } catch {
      notify("No se pudo exportar la lista a Excel.", true);
    }
  }
</script>

<input type="file" hidden bind:this={input} onchange={openFile} />
<Dropdown align="right">
  {#snippet trigger({ open, toggle })}
    <button
      class="grid-button"
      type="button"
      aria-label={`Menú de ${label.toLowerCase()}`}
      title="Menú de la tabla"
      aria-expanded={open}
      onclick={toggle}
    >
      <Icon name="menu-01" size={18} />
    </button>
  {/snippet}
  {#snippet children(close)}
    {#if extra}
      {@render extra(close)}
      <MenuSeparator />
    {/if}
    <MenuItem
      disabled={busy}
      onclick={() => {
        close();
        chooseFile(true);
      }}>Cargar lista</MenuItem
    >
    <MenuItem
      onclick={() => {
        close();
        downloadCsv(matrix(), `lista-${filename}.csv`);
      }}>Guardar lista</MenuItem
    >
    <MenuSeparator />
    <MenuItem
      disabled={busy}
      onclick={() => {
        close();
        chooseFile(false);
      }}>Importar desde CSV o Excel</MenuItem
    >
    <MenuItem
      onclick={() => {
        close();
        void pasteClipboard();
      }}>Pegar del portapapeles</MenuItem
    >
    <MenuItem
      onclick={() => {
        close();
        downloadCsv(template(), `plantilla-${filename}.csv`);
      }}>Descargar plantilla CSV</MenuItem
    >
    <MenuSeparator />
    <MenuItem
      onclick={() => {
        close();
        downloadCsv(matrix(), `${filename}.csv`);
      }}>Exportar a CSV</MenuItem
    >
    <MenuItem
      onclick={() => {
        close();
        void exportExcel();
      }}>Exportar a Excel</MenuItem
    >
    <MenuItem
      disabled={!count}
      onclick={() => {
        close();
        void copyClipboard();
      }}>Copiar al portapapeles</MenuItem
    >
    <MenuSeparator />
    <MenuItem
      danger
      disabled={!count}
      onclick={() => {
        close();
        if (
          window.confirm(
            `¿Borrar todas las filas de ${label.toLowerCase()}? Puedes deshacer el cambio.`,
          )
        )
          clear();
      }}>Borrar todo</MenuItem
    >
  {/snippet}
</Dropdown>
