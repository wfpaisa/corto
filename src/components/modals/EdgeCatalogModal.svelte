<script lang="ts">
  import { untrack } from "svelte";
  import { bandColor, createBand } from "$lib/edges";
  import {
    edgePalette,
    readNumber,
    type EdgeBand,
    type Panel,
  } from "$lib/model";
  import Icon from "../Icon.svelte";
  import Button from "../ui/Button.svelte";
  import Input from "../ui/Input.svelte";
  import Modal from "../ui/Modal.svelte";
  import { t, tn } from "$lib/i18n/index.svelte";

  let {
    bands,
    panels,
    close,
    save,
  }: {
    bands: EdgeBand[];
    panels: Panel[];
    close: () => void;
    /** Cantos finales; los ids que ya no estén se quitan de las piezas. */
    save: (bands: EdgeBand[]) => void;
  } = $props();

  const colorNames = $derived([
    t("edge.color.orange"),
    t("edge.color.teal"),
    t("edge.color.violet"),
    t("edge.color.ochre"),
    t("edge.color.blue"),
    t("edge.color.pink"),
    t("edge.color.olive"),
    t("edge.color.slate"),
  ]);

  type Draft = { id: string; name: string; thickness: string; color: number };
  const id = $props.id();
  let drafts = $state<Draft[]>(
    untrack(() =>
      bands.map((band, index) => ({
        id: band.id,
        name: band.name,
        thickness: String(band.thickness).replace(".", ","),
        color: band.color ?? index % edgePalette.length,
      })),
    ),
  );
  let confirming = $state<string>();

  /** Filas que usan cada canto. */
  const usage = $derived.by(() => {
    const counts: Record<string, number> = {};
    for (const panel of panels) {
      for (const band of new Set(Object.values(panel.edges))) {
        if (band) counts[band] = (counts[band] ?? 0) + 1;
      }
    }
    return counts;
  });
  const invalid = (draft: Draft) => {
    const value = readNumber(draft.thickness);
    return !draft.name.trim() || !Number.isFinite(value) || value < 0;
  };
  const canSave = $derived(!drafts.some(invalid));

  function add() {
    const band = createBand(
      drafts.map(({ id, name, color }) => ({ id, name, thickness: 0, color })),
      "",
      0,
    );
    drafts.push({
      id: band.id,
      name: "",
      thickness: "1",
      color: band.color ?? 0,
    });
    const index = drafts.length - 1;
    requestAnimationFrame(() =>
      document.getElementById(`${id}-name-${index}`)?.focus(),
    );
  }

  function remove(draft: Draft) {
    if ((usage[draft.id] ?? 0) > 0 && confirming !== draft.id) {
      confirming = draft.id;
      return;
    }
    confirming = undefined;
    drafts = drafts.filter((item) => item.id !== draft.id);
  }

  function submit() {
    if (!canSave) return;
    save(
      drafts.map((draft) => ({
        id: draft.id,
        name: draft.name.trim(),
        thickness: readNumber(draft.thickness),
        color: draft.color,
      })),
    );
  }

  const rows = (count: number) => tn("edge.rows", count);
</script>

<Modal
  open
  onClose={close}
  title={t("edge.catalog.title")}
  icon="border-full"
  description={t("edge.catalog.description")}
>
  {#if drafts.length}
    <ul class="list">
      {#each drafts as draft, index (draft.id)}
        {@const used = usage[draft.id] ?? 0}
        <li class:warn={confirming === draft.id}>
          <span
            class="swatch"
            style:background={bandColor({ ...draft, thickness: 0 })}
          ></span>
          <Input
            id={`${id}-name-${index}`}
            aria-label={t("edge.name.label")}
            placeholder={t("edge.name")}
            aria-invalid={!draft.name.trim()}
            bind:value={draft.name}
          />
          <Input
            class="thickness"
            aria-label={t("edge.thickness.label", {
              name: draft.name || t("edge.theBand"),
            })}
            placeholder={t("edge.thickness")}
            inputmode="decimal"
            aria-invalid={!Number.isFinite(readNumber(draft.thickness)) ||
              readNumber(draft.thickness) < 0}
            bind:value={draft.thickness}
          />
          <div
            class="colors"
            role="radiogroup"
            aria-label={t("edge.color.label", {
              name: draft.name || t("edge.theBand"),
            })}
          >
            {#each edgePalette.keys() as color (color)}
              <button
                type="button"
                role="radio"
                aria-checked={draft.color === color}
                aria-label={colorNames[color]}
                title={colorNames[color]}
                style:--swatch={bandColor({ ...draft, thickness: 0, color })}
                onclick={() => (draft.color = color)}
              ></button>
            {/each}
          </div>
          <span class="used">{used ? rows(used) : t("edge.unused")}</span>
          {#if confirming === draft.id}
            <span class="confirm">
              <span>{t("edge.confirmRemove", { rows: rows(used) })}</span>
              <Button variant="danger" onclick={() => remove(draft)}
                >{t("library.delete")}</Button
              >
              <Button onclick={() => (confirming = undefined)}
                >{t("common.no")}</Button
              >
            </span>
          {:else}
            <Button
              variant="ghost"
              class="btn-icon"
              tip={t("edge.delete")}
              aria-label={t("edge.delete.label", {
                name: draft.name || t("edge.band"),
              })}
              onclick={() => remove(draft)}
              ><Icon name="cancel-01" size={16} /></Button
            >
          {/if}
        </li>
      {/each}
    </ul>
  {:else}
    <p class="empty">{t("edge.catalog.empty")}</p>
  {/if}
  <Button onclick={add}>+ {t("edge.add")}</Button>

  {#snippet footer()}
    <Button onclick={close}>{t("common.cancel")}</Button>
    <Button variant="secondary" disabled={!canSave} onclick={submit}
      >{t("top.save")}</Button
    >
  {/snippet}
</Modal>

<style>
  .list {
    display: grid;
    gap: var(--sp-8);
    margin: 0 0 var(--sp-12);
    padding: 0;
    list-style: none;
  }
  li {
    display: grid;
    grid-template-columns: auto minmax(6rem, 1fr) 4.5rem auto 3.5rem 2rem;
    align-items: center;
    gap: var(--sp-8);
    padding: var(--sp-4);
    border-radius: var(--radius-sm);
  }
  li.warn {
    background: var(--bg-hover);
  }
  li :global(input) {
    min-width: 0;
  }
  .swatch {
    width: 0.75rem;
    height: 1.6rem;
    border-radius: 2px;
  }
  .colors {
    display: flex;
    gap: 3px;
  }
  .colors button {
    width: 1rem;
    height: 1rem;
    padding: 0;
    border: 2px solid transparent;
    border-radius: 3px;
    background: var(--swatch) content-box;
    cursor: pointer;
  }
  .colors button[aria-checked="true"] {
    border-color: var(--text);
  }
  .colors button:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 1px;
  }
  .used,
  .empty {
    color: var(--text-muted);
    font-size: var(--text-xs);
    white-space: nowrap;
  }
  .confirm {
    display: flex;
    align-items: center;
    gap: var(--sp-4);
    grid-column: 2 / -1;
    justify-content: end;
    font-size: var(--text-xs);
  }
  @media (width < 620px) {
    li {
      grid-template-columns: auto minmax(0, 1fr) 4.5rem auto;
    }
    .colors {
      grid-column: 2 / 4;
    }
    .used {
      grid-column: 4;
    }
  }
</style>
