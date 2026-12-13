<script lang="ts" generics="T extends Stock">
  import { withUnit } from "$lib/dimensions";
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
  import { i18n, t, tn } from "$lib/i18n/index.svelte";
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
    loadExample,
    locked = false,
  }: {
    table: "panels" | "stock";
    title: string;
    icon: string;
    rows: T[];
    columns: readonly Column[];
    createRow: () => T;
    update: (rows: T[], bands?: EdgeBand[]) => void;
    loadExample?: () => void;
    locked?: boolean;
    notify: (message: string, error?: boolean, undoable?: boolean) => void;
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
  /** Desplegable de materiales: `typed` filtra por lo escrito; `pick` es la opción resaltada. */
  let typed = $state(false);
  let pick = $state(-1);
  const picking = $derived(editor?.field.key === "material");
  const materialEntries = $derived.by(() => {
    if (!editor || !picking) return [];
    const text = editor.text.trim();
    const query = text.toLocaleLowerCase(i18n.locale);
    const shown = typed
      ? materials.filter((material) =>
          material.toLocaleLowerCase(i18n.locale).includes(query),
        )
      : materials;
    const exists = materials.some(
      (material) => material.toLocaleLowerCase(i18n.locale) === query,
    );
    return [
      ...shown.map((value) => ({ value, add: false })),
      ...(text && !exists ? [{ value: text, add: true }] : []),
    ];
  });

  function popover(node: HTMLElement) {
    node.showPopover();
    return { destroy: () => node.hidePopover() };
  }

  function pickMaterial(value: string) {
    if (!editor) return;
    const { at } = editor;
    editor.text = value;
    finishEdit(true);
    void focusCell(at);
  }

  function removeMaterial(value: string) {
    if (locked) return;
    const changed = store.renameMaterial(value, "");
    if (editor?.text === value) editor.text = "";
    pick = -1;
    notify(tn("grid.materialRemoved", changed, { name: value }), false, true);
  }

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

  async function addRow() {
    if (locked) return;
    const at = { row: rows.length, col: 0 };
    update([...rows, createRow()]);
    await tick();
    await startEdit(at);
  }
  const showExample = $derived(!rows.length && !!loadExample);
  async function startEdit(at: Cell, first?: string) {
    if (locked || (editor && matches(editor.at, at))) return;
    const field = columns[at.col];
    choose(at);
    const text = first ?? String(cellValue(rows[at.row], field.key));
    editor = { at, field, id: rows[at.row]?.id, text };
    typed = first !== undefined;
    pick = typed ? -1 : materials.indexOf(text);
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
    if (
      picking &&
      (event.key === "ArrowDown" || event.key === "ArrowUp") &&
      materialEntries.length
    ) {
      event.preventDefault();
      const last = materialEntries.length - 1;
      pick =
        event.key === "ArrowDown"
          ? pick >= last
            ? 0
            : pick + 1
          : pick <= 0
            ? last
            : pick - 1;
      return;
    }
    if (picking && event.key === "Enter" && materialEntries[pick])
      editor.text = materialEntries[pick].value;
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

  /** Gira la pieza: cambia longitud por anchura y lleva con ella cantos y veta. */
  function swapRow(row: T): T {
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
    return swapped;
  }

  function rowAction(action: RowAction, index: number) {
    const row = rows[index];
    const next = [...rows];
    let target = index;
    if (action === "duplicate")
      next.splice(++target, 0, { ...row, id: newId() });
    if (action === "insert") next.splice(++target, 0, createRow());
    if (action === "delete") next.splice(index, 1);
    if (action === "swap") next[index] = swapRow(row);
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
          <MenuItem
            disabled={!rows.length}
            onclick={() => {
              close();
              update(rows.map(swapRow));
              notify(tn("grid.swappedAll", rows.length), false, true);
            }}>{t("grid.swapAll")}</MenuItem
          >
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
      aria-rowcount={rows.length + 2 + Number(showExample)}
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
              class:numeric={column.numeric}
              >{column.key === "length" || column.key === "width"
                ? withUnit(
                    t(column.key === "length" ? "grid.length" : "grid.width"),
                    store.project.settings.unitsPerMeter,
                  )
                : t(column.label)}</th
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
        {#if showExample}
          <tr aria-rowindex={2}
            ><td class="example" colspan={columns.length + 1}
              >{t("grid.empty")}
              <button disabled={locked} onclick={loadExample}
                >{t("grid.example")}</button
              ></td
            ></tr
          >
        {/if}
        {#each [...rows, undefined] as row, index (row?.id ?? null)}
          <tr
            aria-rowindex={index + 2 + Number(showExample)}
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
                  if (!row && !editing) {
                    void addRow();
                    return;
                  }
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
                    aria-label={t(column.label)}
                    autocomplete="off"
                    role={picking ? "combobox" : undefined}
                    aria-expanded={picking ? true : undefined}
                    aria-controls={picking ? listId : undefined}
                    aria-activedescendant={picking && pick >= 0
                      ? `${listId}-${pick}`
                      : undefined}
                    style:anchor-name={picking ? `--${listId}` : undefined}
                    oninput={() => {
                      typed = true;
                      pick = -1;
                    }}
                    onkeydown={editorKeys}
                    onblur={() => finishEdit(true)}
                  />
                  {#if picking}
                    <div
                      class="material-menu"
                      role="presentation"
                      popover="manual"
                      use:popover
                      onpointerdown={(event) => {
                        // Sin esto la celda toma el foco y cierra el editor antes del clic.
                        event.preventDefault();
                        event.stopPropagation();
                      }}
                      style:position-anchor={`--${listId}`}
                    >
                      <ul
                        id={listId}
                        role="listbox"
                        aria-label={t(column.label)}
                      >
                        {#each materialEntries as entry, i (`${entry.add}:${entry.value}`)}
                          <!-- El teclado lo maneja el campo del combobox. -->
                          <!-- svelte-ignore a11y_click_events_have_key_events -->
                          <li
                            id={`${listId}-${i}`}
                            role="option"
                            aria-selected={i === pick}
                            class:current={!entry.add &&
                              entry.value === String(value)}
                            onclick={() => pickMaterial(entry.value)}
                          >
                            <span class="material-name">
                              {entry.add
                                ? t("grid.addMaterial", { name: entry.value })
                                : entry.value}
                            </span>
                            {#if !entry.add}
                              <button
                                type="button"
                                class="material-remove"
                                tabindex="-1"
                                title={t("grid.removeMaterial", {
                                  name: entry.value,
                                })}
                                aria-label={t("grid.removeMaterial", {
                                  name: entry.value,
                                })}
                                onclick={(event) => {
                                  event.stopPropagation();
                                  removeMaterial(entry.value);
                                }}
                              >
                                <Icon name="cancel-01" size={14} />
                              </button>
                            {/if}
                          </li>
                        {:else}
                          <li class="material-empty">
                            {t("grid.noMaterials")}
                          </li>
                        {/each}
                      </ul>
                    </div>
                  {/if}
                {:else}
                  <span class="value">{!row && col === 0 ? "+" : value}</span>
                  {#if row && column.key === "material" && !locked}
                    <button
                      type="button"
                      class="cell-picker"
                      tabindex="-1"
                      aria-label={t("grid.chooseMaterial")}
                      title={t("grid.chooseMaterial")}
                      onpointerdown={(event) => event.stopPropagation()}
                      onclick={() => void startEdit(at)}
                    >
                      <Icon name="arrow-down-01" size={14} />
                    </button>
                  {/if}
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
                        size={16}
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
  td.example {
    cursor: default;
    white-space: normal;
    color: var(--text-muted);
    padding: var(--sp-8);
  }
  .example button {
    background: none;
    border: none;
    color: var(--accent);
    text-decoration: underline;
    cursor: pointer;
    font: inherit;
  }
  .grid-scroll {
    overflow-x: auto;
    /* La tarjeta tiene esquinas redondeadas; sin esto las celdas las tapan. */
    border-end-start-radius: calc(var(--radius-md) - 1px);
    border-end-end-radius: calc(var(--radius-md) - 1px);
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
    box-shadow: inset 4px 0 var(--select);
  }
  .pointed td {
    background: var(--bg-hover);
  }
  .pointed td:first-child {
    box-shadow: inset 3px 0 var(--accent);
  }
  td[aria-selected="true"] {
    background: var(--accent-soft);
  }
  .linked td {
    background: color-mix(in oklch, var(--select) 16%, transparent);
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
  .cell-picker {
    position: absolute;
    inset-block: 0;
    inset-inline-end: 0;
    display: grid;
    place-items: center;
    width: 1.5rem;
    padding: 0;
    border: 0;
    background: transparent;
    color: var(--text-muted);
    cursor: pointer;
  }
  .cell-picker:hover {
    color: var(--text-primary);
  }
  td:has(.cell-picker) .value {
    padding-inline-end: 1rem;
  }
  .material-menu {
    position-area: bottom span-right;
    position-try-fallbacks: flip-block;
    min-width: anchor-size(width);
    max-height: 16rem;
    margin: var(--sp-4) 0;
    padding: var(--sp-4);
    overflow-y: auto;
    border: 1px solid var(--border);
    border-radius: var(--radius-md);
    background: var(--bg-level2);
    color: var(--text-primary);
    box-shadow: 0 8px 24px rgb(0 0 0 / 0.18);
  }
  .material-menu ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .material-menu li {
    display: flex;
    align-items: center;
    gap: var(--sp-8);
    min-height: 2rem;
    padding: 0 var(--sp-4) 0 var(--sp-8);
    border-radius: var(--radius-sm);
    cursor: pointer;
    white-space: nowrap;
  }
  .material-menu li:hover,
  .material-menu li[aria-selected="true"] {
    background: var(--bg-hover);
  }
  .material-menu li.current {
    font-weight: 650;
    box-shadow: inset 3px 0 var(--accent);
  }
  .material-name {
    flex: 1;
  }
  .material-menu .material-empty {
    color: var(--text-muted);
    cursor: default;
  }
  .material-remove {
    display: grid;
    place-items: center;
    width: 1.5rem;
    height: 1.5rem;
    padding: 0;
    border: 0;
    border-radius: var(--radius-sm);
    background: transparent;
    color: var(--text-muted);
    cursor: pointer;
  }
  .material-remove:hover {
    background: color-mix(in oklch, var(--danger) 14%, transparent);
    color: var(--danger);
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
    /* Sin columna anclada, la primera no necesita holgura extra: así la tabla de
       piezas con cantos cabe sin scroll horizontal en 375 px. */
    td.numeric,
    td:first-child {
      min-width: 2.5rem;
    }
    tr:not(:last-child) td::after {
      position: absolute;
      inset: auto 0 0;
      border-block-end: 1px solid var(--border);
      content: "";
      pointer-events: none;
    }
    .editing input {
      font-size: 16px;
    }
  }
</style>
