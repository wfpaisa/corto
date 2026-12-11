<script lang="ts">
  import type { Project } from "$lib/model";
  import Button from "../ui/Button.svelte";
  import Modal from "../ui/Modal.svelte";

  let {
    project,
    firstVisit,
    calculate,
    close,
  }: {
    project: Project;
    firstVisit: boolean;
    calculate: () => void;
    close: () => void;
  } = $props();

  const count = (items: { qty: number; enabled: boolean }[]) =>
    items.reduce((total, item) => total + (item.enabled ? item.qty : 0), 0);
  const pieces = $derived(count(project.panels));
  const boards = $derived(count(project.stock));
  const plural = (n: number, one: string, many: string) =>
    `${n} ${n === 1 ? one : many}`;
</script>

<Modal
  open
  onClose={close}
  title="Proyecto abierto desde un enlace"
  icon="scissor"
>
  <p class="name">{project.name}</p>
  <p class="counts">
    {plural(pieces, "pieza", "piezas")} · {plural(
      boards,
      "tablero",
      "tableros",
    )}
    en stock
  </p>
  <p>¿Quieres calcular los cortes ahora?</p>
  {#if firstVisit}
    <p class="hint">
      En Corto el enlace lleva todo el proyecto: piezas, tableros y ajustes. Si
      cambias algo, la dirección se actualiza y puedes volver a compartirla.
    </p>
  {:else}
    <p class="hint">
      Tu proyecto anterior no se perdió: puedes volver a él con
      <em>Deshacer</em> en el aviso.
    </p>
  {/if}
  {#snippet footer()}
    <Button variant="ghost" onclick={close}>Solo revisar</Button>
    <Button
      variant="secondary"
      onclick={() => {
        close();
        calculate();
      }}>Calcular cortes</Button
    >
  {/snippet}
</Modal>

<style>
  p {
    margin: 0 0 var(--sp-12);
  }
  .name {
    margin-bottom: var(--sp-4);
    font-weight: 600;
  }
  .counts,
  .hint {
    color: var(--text-muted);
  }
  .hint {
    font-size: var(--text-sm);
  }
  .hint:last-child {
    margin-bottom: 0;
  }
</style>
