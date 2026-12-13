import { convertUnits } from "./units";
import { createProject, newId, normalizeProject, type Project } from "./model";
import type { Layout } from "./solver/adapter";

type RowTable = "panels" | "stock" | "edgeBands";
type Row<Table extends RowTable> = Project[Table][number];
type RowInput<Table extends RowTable> = Omit<Row<Table>, "id">;
type Selection = { table: "panels" | "stock"; rowId: string; column: string };

const HISTORY_LIMIT = 100;
const GROUP_INTERVAL_MS = 500;

export function createProjectStore() {
  let project = $state.raw(createProject());
  let result = $state.raw<{ layout: Layout; project: Project } | null>(null);
  let selection = $state<Selection | null>(null);
  const ui = $state({
    view: "list" as "list" | "drawing" | "results",
    tabletResultsOpen: true,
    sheetIndex: 0,
    sheetRequest: 0,
    highlightedCut: null as number | null,
    guidedStep: 0,
    guiding: false,
    /** Panel bajo el puntero, en la tabla o en el plano, para resaltarlo en el otro lado. */
    hoveredPanel: null as string | null,
  });

  let past = $state.raw<Project[]>([]);
  let future = $state.raw<Project[]>([]);
  let lastEdit: { key: string; time: number } | undefined;

  function apply(next: Project, clearSelection = false) {
    project = next;
    ui.guiding = false;
    if (
      clearSelection ||
      (selection &&
        !next[selection.table].some(({ id }) => id === selection?.rowId))
    ) {
      selection = null;
    }
  }

  function commit(next: Project, key?: string, clearSelection = false) {
    if (JSON.stringify(next) === JSON.stringify(project)) return;
    const time = performance.now();
    if (
      !key ||
      lastEdit?.key !== key ||
      time - lastEdit.time >= GROUP_INTERVAL_MS
    ) {
      past = [...past.slice(1 - HISTORY_LIMIT), project];
    }
    future = [];
    lastEdit = key ? { key, time } : undefined;
    apply(next, clearSelection);
  }

  return {
    get project() {
      return project;
    },
    get result() {
      return result;
    },
    get stale() {
      return result !== null && result.project !== project;
    },
    setLayout(layout: Layout | null, input = project) {
      result = layout ? { layout, project: input } : null;
      ui.sheetIndex = 0;
      ui.highlightedCut = null;
      ui.guidedStep = 0;
      ui.guiding = false;
    },
    selectSheet(index: number) {
      ui.sheetIndex = index;
      ui.sheetRequest++;
    },
    get selection() {
      return selection;
    },
    set selection(value: Selection | null) {
      selection = value;
    },
    ui,
    get canUndo() {
      return past.length > 0;
    },
    get canRedo() {
      return future.length > 0;
    },

    initialize(next: Project) {
      past = [];
      future = [];
      lastEdit = undefined;
      result = null;
      apply(next, true);
    },
    replaceProject(next: Project) {
      commit(normalizeProject(next), undefined, true);
    },
    replaceRows<Table extends "panels" | "stock">(
      table: Table,
      rows: Row<Table>[],
      edgeBands = project.edgeBands,
    ) {
      commit({ ...project, [table]: rows, edgeBands });
    },
    undo() {
      const previous = past.at(-1);
      if (!previous) return;
      future = [...future, project];
      past = past.slice(0, -1);
      lastEdit = undefined;
      apply(previous, true);
    },
    redo() {
      const next = future.at(-1);
      if (!next) return;
      past = [...past, project];
      future = future.slice(0, -1);
      lastEdit = undefined;
      apply(next, true);
    },
    endEdit() {
      lastEdit = undefined;
    },
    setName(name: string) {
      commit({ ...project, name }, "name");
    },
    updateOptions(patch: Partial<Project["options"]>) {
      const keys = Object.keys(patch);
      commit(
        { ...project, options: { ...project.options, ...patch } },
        keys.length === 1 ? `options.${keys[0]}` : undefined,
      );
    },
    updateSettings(
      patch: Partial<Omit<Project["settings"], "trim">> & {
        trim?: Partial<Project["settings"]["trim"]>;
      },
      rows = true,
    ) {
      const { trim, ...rest } = patch;
      const settings = {
        ...project.settings,
        ...rest,
        trim: { ...project.settings.trim, ...trim },
      };
      if (settings.unitsPerMeter !== project.settings.unitsPerMeter) {
        const factor = settings.unitsPerMeter / project.settings.unitsPerMeter;
        const converted = convertUnits({ ...project, settings }, factor, {
          rows,
        });
        commit(converted);
        return;
      }
      const keys = [
        ...Object.keys(rest),
        ...Object.keys(trim ?? {}).map((side) => `trim.${side}`),
      ];
      commit(
        { ...project, settings },
        keys.length === 1 ? `settings.${keys[0]}` : undefined,
      );
    },
    addRow<Table extends RowTable>(
      table: Table,
      input: RowInput<Table>,
    ): string {
      const id = newId();
      commit({ ...project, [table]: [...project[table], { ...input, id }] });
      return id;
    },
    updateRow<Table extends RowTable>(
      table: Table,
      id: string,
      patch: Partial<RowInput<Table>>,
    ) {
      const fields = Object.keys(patch);
      const key =
        fields.length === 1
          ? JSON.stringify([table, id, fields[0]])
          : undefined;
      const rows = project[table].map((row) =>
        row.id === id ? { ...row, ...patch, id } : row,
      );
      commit({ ...project, [table]: rows }, key);
    },
    /** Cambia el material en piezas y tableros; con `to` vacío lo quita. Devuelve las filas tocadas. */
    renameMaterial(from: string, to: string): number {
      let changed = 0;
      const rename = <Row extends { material: string }>(row: Row): Row => {
        if (row.material !== from) return row;
        changed += 1;
        return { ...row, material: to };
      };
      const panels = project.panels.map(rename);
      const stock = project.stock.map(rename);
      if (changed) commit({ ...project, panels, stock });
      return changed;
    },
    removeRow(table: RowTable, id: string) {
      const next = {
        ...project,
        [table]: project[table].filter((row) => row.id !== id),
      };
      if (table === "edgeBands") {
        next.panels = project.panels.map((panel) => {
          const { top, left, bottom, right } = panel.edges;
          if (![top, left, bottom, right].includes(id)) return panel;
          return {
            ...panel,
            edges: {
              top: top === id ? null : top,
              left: left === id ? null : left,
              bottom: bottom === id ? null : bottom,
              right: right === id ? null : right,
            },
          };
        });
      }
      commit(next);
    },
  };
}

export const store = createProjectStore();
