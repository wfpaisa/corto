<script lang="ts">
  import Icon from "../Icon.svelte";
  import Dropdown from "../ui/Dropdown.svelte";
  import MenuItem from "../ui/MenuItem.svelte";
  import MenuSeparator from "../ui/MenuSeparator.svelte";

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
      aria-label={`Acciones de la fila ${index + 1}`}
      title="Acciones de fila"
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
      }}>Duplicar</MenuItem
    >
    <MenuItem
      onclick={() => {
        close();
        action("insert");
      }}>Insertar fila</MenuItem
    >
    <MenuItem
      onclick={() => {
        close();
        action("swap");
      }}>Intercambiar anchura y longitud</MenuItem
    >
    <MenuSeparator />
    <MenuItem
      danger
      onclick={() => {
        close();
        action("delete");
      }}>Eliminar</MenuItem
    >
  {/snippet}
</Dropdown>
