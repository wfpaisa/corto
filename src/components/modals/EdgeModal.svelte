<script lang="ts">
  import { untrack } from "svelte";
  import { edgeSides } from "$lib/grid/lists";
  import { cellValue } from "$lib/grid/pieces";
  import { newId, readNumber, type EdgeBand, type Panel } from "$lib/model";
  import Button from "../ui/Button.svelte";
  import Input from "../ui/Input.svelte";
  import Modal from "../ui/Modal.svelte";
  import Select from "../ui/Select.svelte";

  let {
    panel,
    bands,
    close,
    save,
  }: {
    panel: Panel;
    bands: EdgeBand[];
    close: () => void;
    save: (edges: Panel["edges"], added: EdgeBand[]) => void;
  } = $props();

  let edges = $state(untrack(() => ({ ...panel.edges })));
  let added = $state<EdgeBand[]>([]);
  let adding = $state<keyof Panel["edges"]>();
  let name = $state("");
  let thickness = $state("");
  const parsedThickness = $derived(readNumber(thickness));

  function createBand() {
    if (
      !adding ||
      !name.trim() ||
      !Number.isFinite(parsedThickness) ||
      parsedThickness < 0
    )
      return;
    const band = [...bands, ...added].find(
      (band) => band.name === name.trim() && band.thickness === parsedThickness,
    ) ?? { id: newId(), name: name.trim(), thickness: parsedThickness };
    if (![...bands, ...added].some(({ id }) => id === band.id))
      added = [...added, band];
    edges[adding] = band.id;
    adding = undefined;
  }
</script>

<Modal open onClose={close} title="Canteado" icon="border-full">
  <div class="sides">
    {#each edgeSides as { key, label, dimension } (key)}
      <div class="side">
        <label for={`edge-${key}`}
          >{label}<small>{cellValue(panel, dimension) || "—"}</small></label
        >
        <Select
          id={`edge-${key}`}
          value={edges[key] ?? ""}
          onchange={(event) => (edges[key] = event.currentTarget.value || null)}
        >
          <option value="">Ninguno</option>
          {#each [...bands, ...added] as band (band.id)}
            <option value={band.id}
              >{band.name} · {band.thickness.toLocaleString("es")}</option
            >
          {/each}
        </Select>
        <Button
          tip={`Crear canto para el lado ${{ top: "superior", left: "izquierdo", bottom: "inferior", right: "derecho" }[key]}`}
          class="btn-icon"
          onclick={() => {
            adding = key;
            name = "";
            thickness = "";
          }}>+</Button
        >
      </div>
    {/each}
  </div>

  {#if adding}
    <form
      class="new-band"
      onsubmit={(event) => {
        event.preventDefault();
        createBand();
      }}
    >
      <label>Nombre<Input bind:value={name} required /></label>
      <label
        >Grosor<Input
          bind:value={thickness}
          inputmode="decimal"
          required
        /></label
      >
      <Button
        type="submit"
        disabled={!name.trim() ||
          !Number.isFinite(parsedThickness) ||
          parsedThickness < 0}>Crear canto</Button
      >
    </form>
  {/if}

  {#snippet footer()}
    <Button onclick={close}>Cancelar</Button>
    <Button
      variant="secondary"
      disabled={!!adding}
      onclick={() => save($state.snapshot(edges), $state.snapshot(added))}
      >Guardar</Button
    >
  {/snippet}
</Modal>

<style>
  .sides {
    display: grid;
    gap: var(--sp-12);
  }
  .side {
    display: grid;
    grid-template-columns: minmax(6rem, 1fr) minmax(0, 1.35fr) auto;
    align-items: center;
    gap: var(--sp-8);
  }
  small {
    display: block;
    color: var(--text-muted);
  }
  .new-band {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(4rem, 0.5fr);
    align-items: end;
    gap: var(--sp-8);
    padding-top: var(--sp-12);
    margin-top: var(--sp-12);
    border-top: 1px solid var(--border);
  }
  .new-band :global(button) {
    justify-self: start;
  }
</style>
