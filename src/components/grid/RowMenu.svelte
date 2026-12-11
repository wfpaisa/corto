<script lang="ts">
  import Icon from "../Icon.svelte";
  import Dropdown from "../ui/Dropdown.svelte";
  import MenuItem from "../ui/MenuItem.svelte";
  import MenuSeparator from "../ui/MenuSeparator.svelte";
  import { t } from "$lib/i18n/index.svelte";

  export type RowAction = "duplicate" | "insert" | "swap" | "delete";
  let {
    index,
    action,
  }: { index: number; action: (action: RowAction) => void } = $props();
</script>

<Dropdown align="right">
  {#snippet trigger({ open, toggle })}
    <button
      type="button"
      class="grid-button"
      aria-label={t("grid.rowActionsFor", { n: index + 1 })}
      title={t("grid.rowActions")}
      aria-expanded={open}
      onclick={toggle}
    >
      <Icon name="more-vertical" size={16} />
    </button>
  {/snippet}
  {#snippet children(close)}
    <MenuItem
      onclick={() => {
        close();
        action("duplicate");
      }}>{t("row.duplicate")}</MenuItem
    >
    <MenuItem
      onclick={() => {
        close();
        action("insert");
      }}>{t("row.insert")}</MenuItem
    >
    <MenuItem
      onclick={() => {
        close();
        action("swap");
      }}>{t("row.swap")}</MenuItem
    >
    <MenuSeparator />
    <MenuItem
      danger
      onclick={() => {
        close();
        action("delete");
      }}>{t("row.delete")}</MenuItem
    >
  {/snippet}
</Dropdown>
