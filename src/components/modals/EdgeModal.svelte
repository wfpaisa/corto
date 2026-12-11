<script lang="ts">
  import { tick, untrack } from "svelte";
  import {
    bandColors,
    createBand,
    edgePresets,
    edgeSides,
    type EdgeSide,
  } from "$lib/edges";
  import { cellValue } from "$lib/grid/pieces";
  import { readNumber, type EdgeBand, type Panel } from "$lib/model";
  import EdgePreview from "../EdgePreview.svelte";
  import Button from "../ui/Button.svelte";
  import Input from "../ui/Input.svelte";
  import Modal from "../ui/Modal.svelte";
  import Select from "../ui/Select.svelte";
  import { formatNumber, inline, t } from "$lib/i18n/index.svelte";

  let {
    panel,
    bands,
    position,
    group,
    close,
    save,
  }: {
    panel: Panel;
    bands: EdgeBand[];
    /** Posición de la fila y total de filas, para Anterior / Siguiente. */
    position?: { index: number; count: number };
    /** Cantidad de filas a las que se aplica (canteado en grupo). */
    group?: number;
    close: () => void;
    /** `touched`: lados que el usuario cambió; en grupo solo esos se aplican. */
    save: (
      edges: Panel["edges"],
      added: EdgeBand[],
      step?: -1 | 1,
      touched?: EdgeSide[],
    ) => void;
  } = $props();

  const id = $props.id();
  let edges = $state(untrack(() => ({ ...panel.edges })));
  let added = $state<EdgeBand[]>([]);
  let adding = $state<EdgeSide>();
  let name = $state("");
  let thickness = $state("");
  let preset = $state(untrack(() => bands[0]?.id ?? ""));
  let focused = $state<EdgeSide>();
  let touched = $state<EdgeSide[]>([]);
  const touch = (side: EdgeSide) => {
    if (!touched.includes(side)) touched.push(side);
  };
  const parsedThickness = $derived(readNumber(thickness));
  const all = $derived([...bands, ...added]);
  const colors = $derived(bandColors(all));
  const canCreate = $derived(
    !!name.trim() && Number.isFinite(parsedThickness) && parsedThickness >= 0,
  );
  const dimensionName = {
    length: "column.length",
    width: "column.width",
  } as const;

  async function focusSide(side: EdgeSide) {
    focused = side;
    await tick();
    document.getElementById(`${id}-${side}`)?.focus();
  }

  async function startAdding(side: EdgeSide) {
    adding = side;
    name = "";
    thickness = "";
    await tick();
    document.getElementById(`${id}-${side}-name`)?.focus();
  }

  function cancelAdding() {
    const side = adding;
    adding = undefined;
    if (side) void focusSide(side);
  }

  function confirmAdding() {
    if (!adding || !canCreate) return;
    const trimmed = name.trim();
    const band =
      all.find(
        (band) => band.name === trimmed && band.thickness === parsedThickness,
      ) ?? createBand(all, trimmed, parsedThickness);
    if (!all.some(({ id }) => id === band.id)) added = [...added, band];
    edges[adding] = band.id;
    touch(adding);
    if (!preset) preset = band.id;
    cancelAdding();
  }

  function apply(sides: readonly EdgeSide[] | "none") {
    if (sides === "none") {
      for (const { key } of edgeSides) {
        edges[key] = null;
        touch(key);
      }
      return;
    }
    if (!preset) return;
    for (const side of sides) {
      edges[side] = preset;
      touch(side);
    }
  }

  function inlineKeys(event: KeyboardEvent) {
    if (event.key === "Enter") {
      event.preventDefault();
      confirmAdding();
    } else if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      cancelAdding();
    }
  }

  function previewKeys(event: KeyboardEvent) {
    const order: EdgeSide[] = ["top", "right", "bottom", "left"];
    const next = {
      ArrowUp: "top",
      ArrowRight: "right",
      ArrowDown: "bottom",
      ArrowLeft: "left",
    }[event.key] as EdgeSide | undefined;
    if (next) {
      event.preventDefault();
      focused = next;
    } else if (event.key === "Enter" && focused) {
      event.preventDefault();
      void focusSide(focused);
    } else if (event.key === "Tab" && !focused) {
      focused = order[0];
    }
  }

  const snapshot = (step?: -1 | 1) =>
    save(
      $state.snapshot(edges),
      $state.snapshot(added),
      step,
      $state.snapshot(touched),
    );
</script>

<Modal
  open
  onClose={close}
  title={group
    ? t("edgeModal.groupTitle", { n: group })
    : t("app.option.edging")}
  icon="border-full"
  description={group ? t("edgeModal.groupDescription") : undefined}
>
  <div class="head">
    <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions (Vista previa navegable con flechas para elegir lado.) -->
    <div
      class="preview"
      role="group"
      tabindex="0"
      aria-label={t("edgeModal.preview")}
      onkeydown={previewKeys}
    >
      <EdgePreview
        length={panel.length}
        width={panel.width}
        {edges}
        {colors}
        size={112}
        active={focused}
        pick={(side) => void focusSide(side)}
      />
    </div>
    <div class="meta">
      <strong
        >{cellValue(panel, "length") || "—"} × {cellValue(panel, "width") ||
          "—"}</strong
      >
      {#if panel.label}<span>{panel.label}</span>{/if}
      {#if group}
        <span class="muted">{t("edgeModal.firstRow")}</span>
      {:else if position}
        <span class="muted"
          >{t("edgeModal.position", {
            index: position.index + 1,
            count: position.count,
          })}</span
        >
      {/if}
    </div>
  </div>

  <div class="presets" role="group" aria-label={t("edgeModal.quick")}>
    <Select
      id={`${id}-preset`}
      aria-label={t("edgeModal.quickBand")}
      value={preset}
      onchange={(event) => (preset = event.currentTarget.value)}
    >
      {#each all as band (band.id)}
        <option value={band.id}>{band.name}</option>
      {:else}
        <option value="">{t("edgeModal.noBands")}</option>
      {/each}
    </Select>
    {#each edgePresets as { key, label, sides } (key)}
      <Button disabled={!preset} onclick={() => apply(sides)}>{t(label)}</Button
      >
    {/each}
    <Button onclick={() => apply("none")}>{t("edgeModal.none")}</Button>
  </div>

  <div class="sides">
    {#each edgeSides as { key, label, dimension } (key)}
      <div class="side" class:focused={focused === key}>
        <label for={`${id}-${key}`}>
          <span
            class="dot"
            style:background={edges[key] ? colors.get(edges[key]) : undefined}
          ></span>
          {t(label)}
          <small
            >{cellValue(panel, dimension) || "—"} ({inline(
              t(dimensionName[dimension]),
            )})</small
          >
        </label>
        {#if adding === key}
          <div class="inline">
            <Input
              id={`${id}-${key}-name`}
              placeholder={t("edge.name")}
              aria-label={t("edgeModal.newName")}
              bind:value={name}
              onkeydown={inlineKeys}
            />
            <Input
              placeholder={t("edge.thickness")}
              aria-label={t("edgeModal.newThickness")}
              inputmode="decimal"
              bind:value={thickness}
              onkeydown={inlineKeys}
            />
            <Button
              class="btn-icon"
              variant="secondary"
              tip={t("edgeModal.create")}
              disabled={!canCreate}
              onclick={confirmAdding}>✓</Button
            >
            <Button
              class="btn-icon"
              tip={t("common.cancel")}
              onclick={cancelAdding}>✕</Button
            >
          </div>
        {:else}
          <div class="inline">
            <Select
              id={`${id}-${key}`}
              value={edges[key] ?? ""}
              onfocus={() => (focused = key)}
              onchange={(event) => {
                edges[key] = event.currentTarget.value || null;
                touch(key);
              }}
            >
              <option value="">{t("edgeModal.none")}</option>
              {#each all as band (band.id)}
                <option value={band.id}
                  >{band.name} · {formatNumber(band.thickness)}</option
                >
              {/each}
            </Select>
            <Button
              tip={t("edgeModal.createFor", { side: inline(t(label)) })}
              class="btn-icon"
              onclick={() => void startAdding(key)}>+</Button
            >
          </div>
        {/if}
      </div>
    {/each}
  </div>

  {#snippet footer()}
    {#if !group && position && position.count > 1}
      <Button
        disabled={!!adding || position.index === 0}
        onclick={() => snapshot(-1)}>{t("common.previous")}</Button
      >
      <Button
        disabled={!!adding || position.index >= position.count - 1}
        onclick={() => snapshot(1)}>{t("common.next")}</Button
      >
      <span class="spacer"></span>
    {/if}
    <Button onclick={close}>{t("common.cancel")}</Button>
    <Button
      variant="secondary"
      disabled={!!adding || (!!group && !touched.length && !added.length)}
      onclick={() => snapshot()}
      >{group ? t("edgeModal.applyGroup", { n: group }) : t("top.save")}</Button
    >
  {/snippet}
</Modal>

<style>
  .head {
    display: flex;
    align-items: center;
    gap: var(--sp-16, 16px);
    margin-bottom: var(--sp-12);
  }
  .preview {
    padding: var(--sp-4);
    border-radius: var(--radius-sm);
  }
  .preview:focus-visible {
    outline: 2px solid var(--accent);
  }
  .meta {
    display: grid;
    gap: var(--sp-4);
  }
  .muted,
  small {
    color: var(--text-muted);
  }
  .presets {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--sp-8);
    padding: var(--sp-8) 0 var(--sp-12);
    margin-bottom: var(--sp-12);
    border-bottom: 1px solid var(--border);
  }
  .presets :global(select) {
    max-width: 12rem;
  }
  .sides {
    display: grid;
    gap: var(--sp-12);
  }
  .side {
    display: grid;
    grid-template-columns: minmax(7rem, 1fr) minmax(0, 1.6fr);
    align-items: center;
    gap: var(--sp-8);
  }
  .side.focused label {
    color: var(--accent-soft-text, var(--accent));
  }
  label {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 0 var(--sp-6, 6px);
  }
  small {
    flex-basis: 100%;
    padding-left: 1rem;
  }
  .dot {
    display: inline-block;
    width: 0.6rem;
    height: 0.6rem;
    border: 1px dashed var(--text-muted);
    border-radius: 2px;
  }
  .dot[style] {
    border: 0;
  }
  .inline {
    display: flex;
    gap: var(--sp-4);
    min-width: 0;
  }
  .inline :global(select),
  .inline :global(input) {
    min-width: 0;
    flex: 1;
  }
  .spacer {
    flex: 1;
  }
  @media (width < 520px) {
    .side {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
