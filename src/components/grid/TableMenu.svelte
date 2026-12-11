<script lang="ts">
  import { inline, t, tn } from "$lib/i18n/index.svelte";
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
      notify(tn("table.loaded", added));
    } catch {
      notify(t("table.loadFailed"), true);
    } finally {
      busy = false;
    }
  }

  async function pasteClipboard() {
    try {
      const text = await navigator.clipboard.readText();
      if (text) paste(text);
    } catch {
      notify(t("table.pasteHint"), true);
    }
  }

  async function copyClipboard() {
    try {
      await navigator.clipboard.writeText(copy());
      notify(t("table.copied"));
    } catch {
      notify(t("table.copyHint"), true);
    }
  }

  async function exportExcel() {
    try {
      await downloadExcel(matrix(), label, `${filename}.xlsx`);
    } catch {
      notify(t("table.excelFailed"), true);
    }
  }
</script>

<input type="file" hidden bind:this={input} onchange={openFile} />
<Dropdown align="right">
  {#snippet trigger({ open, toggle })}
    <button
      class="grid-button"
      type="button"
      aria-label={t("table.menuFor", { table: inline(label) })}
      title={t("table.menu")}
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
      }}>{t("table.load")}</MenuItem
    >
    <MenuItem
      onclick={() => {
        close();
        downloadCsv(matrix(), `${t("table.file.list")}-${filename}.csv`);
      }}>{t("table.save")}</MenuItem
    >
    <MenuSeparator />
    <MenuItem
      disabled={busy}
      onclick={() => {
        close();
        chooseFile(false);
      }}>{t("table.import")}</MenuItem
    >
    <MenuItem
      onclick={() => {
        close();
        void pasteClipboard();
      }}>{t("table.paste")}</MenuItem
    >
    <MenuItem
      onclick={() => {
        close();
        downloadCsv(template(), `${t("table.file.template")}-${filename}.csv`);
      }}>{t("table.template")}</MenuItem
    >
    <MenuSeparator />
    <MenuItem
      onclick={() => {
        close();
        downloadCsv(matrix(), `${filename}.csv`);
      }}>{t("table.exportCsv")}</MenuItem
    >
    <MenuItem
      onclick={() => {
        close();
        void exportExcel();
      }}>{t("table.exportExcel")}</MenuItem
    >
    <MenuItem
      disabled={!count}
      onclick={() => {
        close();
        void copyClipboard();
      }}>{t("table.copy")}</MenuItem
    >
    <MenuSeparator />
    <MenuItem
      danger
      disabled={!count}
      onclick={() => {
        close();
        if (window.confirm(t("table.clearConfirm", { table: inline(label) })))
          clear();
      }}>{t("table.clear")}</MenuItem
    >
  {/snippet}
</Dropdown>
