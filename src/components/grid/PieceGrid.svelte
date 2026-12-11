<script lang="ts" generics="T extends Stock">
  import { tick } from "svelte";
  import {
    newId,
    type EdgeBand,
    type Grain,
    type Panel,
    type Stock,
  } from "$lib/model";
  import { store } from "$lib/store.svelte";
  import { parseTsv } from "$lib/grid/delimited";
  import { grainLabels, listMatrix, readList } from "$lib/grid/lists";
  import {
    applyPaste,
    cellError,
    cellValue,
    toTsv,
    writeCell,
    type Column,
  } from "$lib/grid/pieces";
  import {
    clampCell,
    inRange,
    navigate,
    selectCell,
    selectedRange,
    type Cell,
  } from "$lib/grid/selection";
  import FoldSection from "../FoldSection.svelte";
  import { i18n, t } from "$lib/i18n/index.svelte";
  import Icon from "../Icon.svelte";
  import EdgeCatalogModal from "../modals/EdgeCatalogModal.svelte";
  import EdgeModal from "../modals/EdgeModal.svelte";
  import MenuItem from "../ui/MenuItem.svelte";
  import EdgePreview from "../EdgePreview.svelte";
  import { bandColors, edgeSummary, type EdgeSide } from "$lib/edges";
  import RowMenu, { type RowAction } from "./RowMenu.svelte";
  import TableMenu from "./TableMenu.svelte";

  let {
    table,
    title,
    icon,
    rows,
    columns,
    createRow,
    update,
    notify,
    locked = false,
  }: {
    table: "panels" | "stock";
    title: string;
    icon: string;
    rows: T[];
    columns: readonly Column[];
    createRow: () => T;
    update: (rows: T[], bands?: EdgeBand[]) => void;
    locked?: boolean;
    notify: (message: string, error?: boolean) => void;
  } = $props();

  let grid: HTMLTableElement;
  let input = $state<HTMLInputElement>();
  const gridId = $props.id();
  const listId = `${gridId}-materials`;
  let selection = $state(selectCell({ row: 0, col: 0 }));
  let selecting = false;
  let dragged = $state<string>();
  let dropAt = $state<number>();
  let edgeId = $state<string>();
  /** Filas que se cantean juntas; vacío = una sola fila. */
  let edgeGroup = $state<string[]>([]);
  let catalogOpen = $state(false);
  let edgeTrigger: HTMLButtonElement | undefined;
  let editor = $state<{
    at: Cell;
    field: Column;
    id: string | undefined;
    text: string;
  }>();
  const active = $derived(
    clampCell(selection.active, rows.length + 1, columns.length),
  );
  const range = $derived(
    selectedRange({
      active,
      anchor: clampCell(selection.anchor, rows.length + 1, columns.length),
    }),
  );
  const options = $derived(store.project.options);
  const showEdges = $derived(table === "panels" && options.edging);
  const rowButtons = $derived(3 + Number(showEdges) + Number(options.grain));
  const edgeColors = $derived(bandColors(store.project.edgeBands));
  const edgePosition = $derived.by(() => {
    const index = store.project.panels.findIndex(({ id }) => id === edgeId);
    return index < 0
      ? undefined
      : { index, count: store.project.panels.length };
  });
  const edgePanel = $derived(
    edgeId ? store.project.panels.find(({ id }) => id === edgeId) : undefined,
  );
  const materials = $derived(
    [
      ...new Set(
        [...store.project.panels, ...store.project.stock]
          .map(({ material }) => material)
          .filter((material) => material.trim()),
      ),
    ].sort((a, b) => a.localeCompare(b, i18n.locale)),
  );
  const count = $derived(
    rows.reduce((total, row) => total + (row.enabled ? row.qty : 0), 0),
  );
  const nextGrain: Record<Grain, Grain> = {
    none: "length",
    length: "width",
    width: "none",
  };

  $effect(() => {
    if (
      editor &&
      (locked ||
        rows[editor.at.row]?.id !== editor.id ||
        columns[editor.at.col]?.key !== editor.field.key)
    )
      editor = undefined;
  });

  function matches(a: Cell, b: Cell) {
    return a.row === b.row && a.col === b.col;
  }

  function choose(at: Cell, extend = false) {
    selectAll = false;
    selection = selectCell(at, extend ? selection : undefined);
    const id = rows[at.row]?.id;
    store.selection = id
      ? { table, rowId: id, column: columns[at.col].key }
      : null;
  }

  async function focusCell(at: Cell) {
    await tick();
    grid
      .querySelector<HTMLElement>(`[data-cell="${at.row}:${at.col}"]`)
      ?.focus();
  }

  export async function revealRow(id: string) {
    const row = rows.findIndex((item) => item.id === id);
    if (row === -1) return;
    const section = grid.closest("details");
    if (section) section.open = true;
    const at = { row, col: 0 };
    choose(at);
    await focusCell(at);
    grid
      .querySelector(`[data-cell="${row}:0"]`)
      ?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }

  async function startEdit(at: Cell, first?: string) {
    if (locked || (editor && matches(editor.at, at))) return;
    const field = columns[at.col];
    choose(at);
    editor = {
      at,
      field,
      id: rows[at.row]?.id,
      text: first ?? String(cellValue(rows[at.row], field.key)),
    };
    await tick();
    if (!input || !editor || !matches(editor.at, at)) return;
    input.focus();
    input.setSelectionRange(input.value.length, input.value.length);
  }

  function finishEdit(save: boolean) {
    const current = editor;
    editor = undefined;
    if (locked || !save || !current || rows[current.at.row]?.id !== current.id)
      return;
    const previous = rows[current.at.row];
    if (!previous && !current.text.trim()) return;
    const row = writeCell(
      previous ?? createRow(),
      current.field.key,
      current.text,
    );
    const next = [...rows];
    next[current.at.row] = row;
    update(next);
    store.selection = { table, rowId: row.id, column: current.field.key };
  }

  function clearRange() {
    if (locked) return;
    const next = rows.map((row, index) => {
      if (index < selected.top || index > selected.bottom) return row;
      return columns
        .slice(selected.left, selected.right + 1)
        .reduce((item, { key }) => writeCell(item, key, ""), row);
    });
    update(next);
  }

  function paste(text: string) {
    if (locked) return;
    const at = active;
    const numeric = columns
      .slice(at.col)
      .flatMap((column, index) => (column.numeric ? [index] : []));
    try {
      const matrix = parseTsv(text, numeric);
      if (!matrix.length) return;
      update(applyPaste(rows, at, matrix, { fields: columns, createRow }));
      void focusCell(at);
    } catch (error) {
      notify(
        error instanceof Error ? error.message : t("grid.pasteFailed"),
        true,
      );
    }
  }

  function copyCells(event: ClipboardEvent) {
    if (
      editor ||
      !event.clipboardData ||
      !(event.target instanceof HTMLElement) ||
      !event.target.matches("[data-cell]")
    )
      return;
    event.clipboardData.setData("text/plain", toTsv(rows, selected, columns));
    event.preventDefault();
    if (event.type === "cut") clearRange();
  }

  function pasteCells(event: ClipboardEvent) {
    if (locked) return;
    const text = event.clipboardData?.getData("text/plain");
    if (!text) return;
    if (editor) {
      if (!/[\t\r\n]/.test(text)) return;
      finishEdit(false);
    }
    event.preventDefault();
    paste(text);
  }

  function gridKeys(event: KeyboardEvent) {
    if (
      event.isComposing ||
      !(event.target instanceof HTMLElement) ||
      !event.target.matches("[data-cell]")
    )
      return;
    const { key, shiftKey } = event;
    const command = event.ctrlKey || event.metaKey;
    if (command) {
      switch (key.toLowerCase()) {
        case "a":
          selectAll = true;
          break;
        case "z":
          if (locked) break;
          if (shiftKey) store.redo();
          else store.undo();
          void tick().then(() => focusCell(active));
          break;
        case "y":
          if (locked) break;
          store.redo();
          void tick().then(() => focusCell(active));
          break;
        default:
          return;
      }
    } else {
      if (event.altKey) return;
      const target = navigate(
        active,
        key,
        shiftKey,
        rows.length + 1,
        columns.length,
      );
      if (target) {
        choose(target, shiftKey && key.startsWith("Arrow"));
        void focusCell(target);
      } else if (key === "F2") void startEdit(active);
      else if (key === "Delete" || key === "Backspace") clearRange();
      else if (key === "Escape") choose(active);
      else if (key.length === 1) void startEdit(active, key);
      else return;
    }
    event.preventDefault();
  }

  let selectAll = $state(false);
  const selected = $derived(
    selectAll
      ? {
          top: 0,
          left: 0,
          bottom: Math.max(0, rows.length - 1),
          right: columns.length - 1,
        }
      : range,
  );

  function editorKeys(event: KeyboardEvent) {
    if (!editor || event.isComposing) return;
    const { at, id, text } = editor;
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      finishEdit(false);
      void focusCell(at);
      return;
    }
    if (event.key !== "Enter" && event.key !== "Tab") return;
    const willAdd = id === undefined && !!text.trim();
    const target = navigate(
      at,
      event.key,
      event.shiftKey,
      rows.length + 1 + Number(willAdd),
      columns.length,
    );
    if (!target) return;
    event.preventDefault();
    finishEdit(true);
    void tick().then(() => {
      choose(target);
      void focusCell(target);
    });
  }

  function pointerStart(event: PointerEvent, at: Cell) {
    if (
      event.button !== 0 ||
      event.target === input ||
      event.pointerType === "touch"
    )
      return;
    choose(at, event.shiftKey);
    selecting = true;
    event.preventDefault();
    if (event.currentTarget instanceof HTMLElement) event.currentTarget.focus();
  }

  function rowAction(action: RowAction, index: number) {
    const row = rows[index];
    const next = [...rows];
    let target = index;
    if (action === "duplicate")
      next.splice(++target, 0, { ...row, id: newId() });
    if (action === "insert") next.splice(++target, 0, createRow());
    if (action === "delete") next.splice(index, 1);
    if (action === "swap") {
      let swapped = writeCell(row, "length", String(cellValue(row, "width")));
      swapped = writeCell(swapped, "width", String(cellValue(row, "length")));
      if ("edges" in row) {
        const { top, left, bottom, right } = (row as Panel).edges;
        swapped = {
          ...swapped,
          edges: { top: left, left: bottom, bottom: right, right: top },
        };
      }
      if (swapped.grain !== "none")
        swapped.grain = swapped.grain === "length" ? "width" : "length";
      next[index] = swapped;
    }
    update(next);
    const at = { row: target, col: 0 };
    void tick().then(() => {
      choose(at);
      void focusCell(at);
    });
  }

  function dropRow(event: DragEvent, target: number) {
    if (!dragged) return;
    event.preventDefault();
    const from = rows.findIndex(({ id }) => id === dragged);
    resetDrag();
    moveRow(from, target);
  }

  function moveRow(from: number, target: number) {
    if (locked) return;
    if (from < 0 || from === target || target < 0 || target > rows.length)
      return;
    const next = [...rows];
    const [row] = next.splice(from, 1);
    const index = Math.min(target, next.length);
    next.splice(index, 0, row);
    update(next);
    void tick().then(() => {
      const at = { row: index, col: 0 };
      choose(at);
      void focusCell(at);
    });
  }

  function resetDrag() {
    dragged = undefined;
    dropAt = undefined;
  }

  function load(matrix: string[][], replace: boolean) {
    if (locked) throw new Error(t("grid.unlockToLoad"));
    const data = readList(
      matrix,
      columns,
      createRow,
      store.project.edgeBands,
      newId,
    );
    if (!data.rows.length) throw new Error(t("grid.noRows"));
    update(replace ? data.rows : [...rows, ...data.rows], data.bands);
    return data.rows.length;
  }

  /** Ids de las filas seleccionadas en la tabla (rango o todo). */
  function selectedRowIds(): string[] {
    const top = Math.max(0, selected.top);
    const bottom = Math.min(rows.length - 1, selected.bottom);
    return rows.slice(top, bottom + 1).map(({ id }) => id);
  }

  function openEdges(rowId: string, trigger?: HTMLButtonElement) {
    const ids = selectedRowIds();
    edgeTrigger = trigger;
    edgeGroup = ids.length > 1 && ids.includes(rowId) ? ids : [];
    edgeId = edgeGroup[0] ?? rowId;
  }

  function saveCatalog(bands: EdgeBand[]) {
    catalogOpen = false;
    if (locked) return;
    const ids = new Set(bands.map(({ id }) => id));
    const keep = (id: string | null) => (id && ids.has(id) ? id : null);
    store.replaceRows(
      "panels",
      store.project.panels.map((panel) => {
        const { top, left, bottom, right } = panel.edges;
        if ([top, left, bottom, right].every((id) => id === keep(id)))
          return panel;
        return {
          ...panel,
          edges: {
            top: keep(top),
            left: keep(left),
            bottom: keep(bottom),
            right: keep(right),
          },
        };
      }),
      bands,
    );
  }

  function closeEdges() {
    edgeId = undefined;
    edgeGroup = [];
    edgeTrigger?.focus();
    edgeTrigger = undefined;
  }

  function saveEdges(
    edges: Panel["edges"],
    added: EdgeBand[],
    step?: -1 | 1,
    touched: EdgeSide[] = [],
  ) {
    const panel = edgePanel;
    if (!locked && panel && edgeGroup.length) {
      const group = new Set(edgeGroup);
      const patch = Object.fromEntries(
        touched.map((side) => [side, edges[side]]),
      );
      store.replaceRows(
        "panels",
        store.project.panels.map((row) =>
          group.has(row.id)
            ? { ...row, edges: { ...row.edges, ...patch } }
            : row,
        ),
        [...store.project.edgeBands, ...added],
      );
      notify(t("grid.edgesApplied", { n: group.size }));
    } else if (!locked && panel) {
      const changed =
        added.length ||
        (Object.keys(edges) as (keyof Panel["edges"])[]).some(
          (side) => edges[side] !== panel.edges[side],
        );
      if (changed)
        store.replaceRows(
          "panels",
          store.project.panels.map((row) =>
            row.id === panel.id ? { ...row, edges } : row,
          ),
          [...store.project.edgeBands, ...added],
        );
      if (step) {
        const list = store.project.panels;
        const next = list[list.findIndex(({ id }) => id === panel.id) + step];
        if (next) {
          edgeId = next.id;
          return;
        }
      }
    }
    closeEdges();
  }
</script>

<svelte:window
  onpointerup={() => (selecting = false)}
  onpointercancel={() => (selecting = false)}
/>

<FoldSection
  {title}
  name={table === "panels" ? "Paneles" : "Tableros en stock"}
  {icon}
  {count}
>
  {#snippet actions()}
    {#if !locked}<TableMenu
        label={title}
        count={rows.length}
        {notify}
        {paste}
        {load}
        matrix={() =>
          listMatrix(rows, store.project.edgeBands, table === "panels")}
        template={() => [columns.map(({ label }) => t(label))]}
        copy={() =>
          toTsv(
            rows,
            {
              top: 0,
              left: 0,
              bottom: rows.length - 1,
              right: columns.length - 1,
            },
            columns,
          )}
        clear={() => {
          update([]);
          choose({ row: 0, col: 0 });
        }}
      >
        {#snippet extra(close)}
          {#if showEdges}
            {@const count = selectedRowIds().length}
            <MenuItem
              disabled={!count}
              onclick={() => {
                close();
                const [first] = selectedRowIds();
                if (first) openEdges(first);
              }}
              >{count > 1
                ? t("grid.edgeRows", { n: count })
                : t("grid.edgeRow")}</MenuItem
            >
            <MenuItem
              onclick={() => {
                close();
                catalogOpen = true;
              }}>{t("grid.edgeCatalog")}</MenuItem
            >
          {/if}
        {/snippet}
      </TableMenu>{/if}
  {/snippet}

  <div class="grid-scroll">
    <table
      bind:this={grid}
      role="grid"
      aria-label={title}
      aria-multiselectable="true"
      aria-readonly={locked}
      aria-rowcount={rows.length + 2}
      aria-colcount={columns.length + 1}
      style:--row-buttons={rowButtons}
      onkeydown={gridKeys}
      oncopy={copyCells}
      oncut={copyCells}
      onpaste={pasteCells}
    >
      <thead>
        <tr aria-rowindex={1}>
          {#each columns as column, col (column.key)}
            <th
              role="columnheader"
              scope="col"
              aria-colindex={col + 1}
              class:numeric={column.numeric}>{t(column.label)}</th
            >
          {/each}
          <th
            role="columnheader"
            scope="col"
            aria-colindex={columns.length + 1}
            class="actions-heading"
          >
            <span class="visually-hidden">{t("grid.rowActions")}</span>
          </th>
        </tr>
      </thead>
      <tbody>
        {#each [...rows, undefined] as row, index (row?.id ?? null)}
          <tr
            aria-rowindex={index + 2}
            class:linked={row &&
              store.selection?.table === table &&
              store.selection.rowId === row.id}
            class:ghost={!row}
            class:pointed={row &&
              table === "panels" &&
              store.ui.hoveredPanel === row.id}
            onpointerenter={() => {
              if (row && table === "panels") store.ui.hoveredPanel = row.id;
            }}
            onpointerleave={() => {
              if (row && store.ui.hoveredPanel === row.id)
                store.ui.hoveredPanel = null;
            }}
            class:disabled={row && !row.enabled}
            class:drop-target={dropAt === index && dragged}
            ondragover={(event) => {
              if (dragged) {
                event.preventDefault();
                dropAt = index;
              }
            }}
            ondrop={(event) => dropRow(event, index)}
          >
            {#each columns as column, col (column.key)}
              {@const at = { row: index, col }}
              {@const value = cellValue(row, column.key)}
              {@const error = row ? cellError(value, column.key) : undefined}
              {@const editing =
                editor &&
                matches(editor.at, at) &&
                editor.field.key === column.key &&
                row?.id === editor.id}
              <td
                role="gridcell"
                data-cell={`${index}:${col}`}
                aria-colindex={col + 1}
                aria-selected={inRange(selected, at)}
                aria-invalid={error ? true : undefined}
                tabindex={matches(active, at) ? 0 : -1}
                title={error ?? (row ? String(value) : t("grid.addRow"))}
                class:numeric={column.numeric}
                class:invalid={error}
                class:editing
                onfocus={() => {
                  if (!matches(active, at)) choose(at);
                }}
                onpointerdown={(event) => pointerStart(event, at)}
                onpointerenter={() => {
                  if (selecting && !matches(active, at)) {
                    choose(at, true);
                    void focusCell(at);
                  }
                }}
                onclick={(event) => {
                  if (
                    event instanceof PointerEvent &&
                    event.pointerType === "touch"
                  )
                    void startEdit(at);
                }}
                ondblclick={() => void startEdit(at)}
              >
                {#if editing && editor}
                  <input
                    bind:this={input}
                    bind:value={editor.text}
                    inputmode={column.numeric ? "decimal" : "text"}
                    list={column.key === "material" ? listId : undefined}
                    aria-label={t(column.label)}
                    autocomplete="off"
                    onkeydown={editorKeys}
                    onblur={() => finishEdit(true)}
                  />
                {:else}
                  <span class="value">{!row && col === 0 ? "+" : value}</span>
                {/if}
              </td>
            {/each}
            <td
              role="gridcell"
              aria-colindex={columns.length + 1}
              class="actions-cell"
            >
              {#if row}
                <div class="row-actions" inert={locked}>
                  {#if showEdges && "edges" in row}
                    {@const edges = (row as Panel).edges}
                    <button
                      type="button"
                      class="grid-button"
                      title={`${t("app.option.edging")} · ${edgeSummary(row as Panel, store.project.edgeBands)}`}
                      aria-label={`${t("grid.editEdges", { n: index + 1 })} ${edgeSummary(row as Panel, store.project.edgeBands)}`}
                      onclick={(event) =>
                        openEdges(row.id, event.currentTarget)}
                    >
                      <EdgePreview
                        length={row.length}
                        width={row.width}
                        {edges}
                        colors={edgeColors}
                        size={14}
                      />
                    </button>
                  {/if}
                  {#if options.grain}
                    <button
                      type="button"
                      class="grid-button"
                      title={t(grainLabels[row.grain])}
                      aria-label={`${t(grainLabels[row.grain])}. ${t("grid.changeGrain", { n: index + 1 })}`}
                      onclick={() =>
                        update(
                          rows.map((item) =>
                            item === row
                              ? { ...item, grain: nextGrain[row.grain] }
                              : item,
                          ),
                        )}
                    >
                      <span class="grain-mark" data-grain={row.grain}></span>
                    </button>
                  {/if}
                  <button
                    type="button"
                    class="grid-button"
                    title={row.enabled ? t("list.enabled") : t("grid.disabled")}
                    aria-label={t("grid.enableRow", { n: index + 1 })}
                    aria-pressed={row.enabled}
                    onclick={() =>
                      update(
                        rows.map((item) =>
                          item === row
                            ? { ...item, enabled: !row.enabled }
                            : item,
                        ),
                      )}
                  >
                    <Icon
                      name={row.enabled ? "checkmark-square-02" : "border-full"}
                      size={16}
                    />
                  </button>
                  <RowMenu
                    {index}
                    action={(action) => rowAction(action, index)}
                  />
                  <button
                    type="button"
                    class="grid-button handle"
                    draggable="true"
                    aria-label={t("grid.reorderRow", { n: index + 1 })}
                    aria-keyshortcuts="ArrowUp ArrowDown"
                    title={t("grid.reorderTip")}
                    onkeydown={(event) => {
                      if (event.key !== "ArrowUp" && event.key !== "ArrowDown")
                        return;
                      event.preventDefault();
                      moveRow(
                        index,
                        index + (event.key === "ArrowUp" ? -1 : 1),
                      );
                    }}
                    ondragstart={(event) => {
                      dragged = row.id;
                      if (event.dataTransfer) {
                        event.dataTransfer.effectAllowed = "move";
                        event.dataTransfer.setData("text/plain", row.id);
                      }
                    }}
                    ondragend={resetDrag}>⠿</button
                  >
                </div>
              {/if}
            </td>
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
</FoldSection>

<datalist id={listId}>
  {#each materials as material (material)}
    <option value={material}></option>
  {/each}
</datalist>

{#if catalogOpen && !locked}
  <EdgeCatalogModal
    bands={store.project.edgeBands}
    panels={store.project.panels}
    close={() => (catalogOpen = false)}
    save={saveCatalog}
  />
{/if}

{#if edgePanel && !locked}
  {#key edgePanel.id}
    <EdgeModal
      panel={edgePanel}
      bands={store.project.edgeBands}
      position={edgePosition}
      group={edgeGroup.length || undefined}
      close={closeEdges}
      save={saveEdges}
    />
  {/key}
{/if}

<style>
  .grid-scroll {
    overflow-x: auto;
  }
  table {
    width: 100%;
    border-collapse: separate;
    border-spacing: 0;
    text-align: start;
    user-select: none;
    font-size: var(--text-xs);
  }
  th,
  td {
    border-inline-end: 1px solid var(--border);
    border-block-end: 1px solid var(--border);
  }
  th:last-child,
  td:last-child {
    border-inline-end: 0;
  }
  tr:last-child td {
    border-block-end: 0;
  }
  th {
    padding: var(--sp-6) var(--sp-8);
    background: var(--bg-field);
    color: var(--text-secondary);
    font-weight: 650;
    text-align: start;
  }
  td {
    position: relative;
    min-width: 5.5rem;
    max-width: 8rem;
    height: 2rem;
    padding: 0 var(--sp-8);
    background: var(--bg-level2);
    cursor: cell;
    scroll-margin-inline-start: 5.5rem;
  }
  td.numeric {
    min-width: 3rem;
    font-family: var(--font-mono);
    text-align: right;
  }
  td:first-child {
    min-width: 4.65rem;
  }
  .value {
    display: block;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }
  .ghost .value {
    color: var(--text-muted);
  }
  .ghost td:first-child .value {
    text-align: start;
  }
  .disabled .value {
    color: var(--text-muted);
  }
  .linked td:first-child {
    box-shadow: inset 3px 0 var(--accent);
  }
  .pointed td {
    background: var(--bg-hover);
  }
  .pointed td:first-child {
    box-shadow: inset 3px 0 var(--accent);
  }
  .linked td,
  td[aria-selected="true"] {
    background: var(--accent-soft);
  }
  td:focus-visible {
    outline-offset: -2px;
  }
  .invalid {
    box-shadow: inset 0 0 0 1px var(--danger);
  }
  .editing {
    padding: 0;
  }
  .editing input {
    position: absolute;
    inset: 0;
    width: 100%;
    padding: 0 var(--sp-8);
    border: 0;
    background: var(--bg-level2);
    color: var(--text-primary);
    font: inherit;
    text-align: inherit;
    user-select: text;
    outline: 2px solid var(--accent);
    outline-offset: -2px;
  }
  .actions-cell,
  .actions-heading {
    min-width: calc(var(--row-buttons) * var(--grid-button-width));
    max-width: none;
    width: 1%;
    padding: 0;
    cursor: default;
  }
  .row-actions {
    display: flex;
    width: max-content;
    align-items: center;
  }
  .handle {
    padding-inline: var(--sp-4);
    color: var(--text-muted);
    cursor: grab;
    font-size: 1rem;
  }
  .drop-target td {
    box-shadow: inset 0 2px var(--accent);
  }
  .grain-mark {
    display: block;
    width: 14px;
    height: 14px;
    border: 1px solid currentColor;
    border-radius: 2px;
  }
  .grain-mark[data-grain="length"] {
    background: linear-gradient(
      90deg,
      transparent 30%,
      currentColor 30% 40%,
      transparent 40% 60%,
      currentColor 60% 70%,
      transparent 70%
    );
  }
  .grain-mark[data-grain="width"] {
    background: linear-gradient(
      0deg,
      transparent 30%,
      currentColor 30% 40%,
      transparent 40% 60%,
      currentColor 60% 70%,
      transparent 70%
    );
  }
  .visually-hidden {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
  @media (width < 768px) {
    td {
      height: 44px;
      border-block-end: 0;
    }
    tr:not(:last-child) td::after {
      position: absolute;
      inset: auto 0 0;
      border-block-end: 1px solid var(--border);
      content: "";
      pointer-events: none;
    }
    td:first-child,
    th:first-child {
      position: sticky;
      inset-inline-start: 0;
      z-index: 1;
      scroll-margin-inline-start: 0;
    }
    .editing input {
      font-size: 16px;
    }
  }
</style>
