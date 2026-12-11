import type { Project } from "../model";
import type {
  CutNode,
  Layout,
  Offcut,
  PlacedPanel,
  SheetLayout,
} from "../solver/adapter";

/**
 * Plano de corte dentro del enlace compacto. Solo viaja el árbol de cortes de
 * cada tablero: las piezas y los sobrantes se reconstruyen recorriéndolo, en el
 * mismo orden en que los produce el solver. Tableros y piezas van por índice
 * en las listas del proyecto, que viajan en el mismo enlace.
 */
type PlanNode =
  | ["s", "H" | "V", number, number, number, number, PlanNode[]]
  | ["p", number, number, number, number, number, 0 | 1]
  | ["o", number, number, number, number, 0 | 1];

export interface Plan {
  s: [number, PlanNode][];
  u: [number, number][];
}

const MAX_DEPTH = 200;
const round = (value: number) => Math.round(value * 1e4) / 1e4;

export function encodePlan(project: Project, layout: Layout): Plan {
  const panelIndex = new Map(project.panels.map(({ id }, i) => [id, i]));
  const stockIndex = new Map(project.stock.map(({ id }, i) => [id, i]));
  const index = (map: Map<string, number>, id: string) => {
    const value = map.get(id);
    if (value === undefined)
      throw new Error("El plano no corresponde al proyecto.");
    return value;
  };

  function node(value: CutNode): PlanNode {
    const rect = [
      round(value.x),
      round(value.y),
      round(value.width),
      round(value.height),
    ] as const;
    if (value.type === "item")
      return [
        "p",
        index(panelIndex, value.panelId),
        ...rect,
        value.rotated ? 1 : 0,
      ];
    if (value.type === "leftover") return ["o", ...rect, value.waste ? 1 : 0];
    return ["s", value.orientation, ...rect, value.children.map(node)];
  }

  return {
    s: layout.sheets.map((sheet) => [
      index(stockIndex, sheet.stockId),
      node(sheet.root),
    ]),
    u: layout.unplaced.map(({ panelId, count }) => [
      index(panelIndex, panelId),
      count,
    ]),
  };
}

/** Devuelve el plano, o `undefined` si no viene o no encaja con el proyecto. */
export function decodePlan(
  project: Project,
  value: unknown,
): Layout | undefined {
  try {
    return readPlan(project, value);
  } catch {
    return undefined;
  }
}

function fail(): never {
  throw new Error("Plano inválido");
}

function finite(value: unknown, min = 0): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value < min)
    fail();
  return value;
}

function at<T>(items: T[], value: unknown): T {
  if (!Number.isInteger(value)) fail();
  return items[value as number] ?? fail();
}

function readPlan(project: Project, value: unknown): Layout {
  if (!value || typeof value !== "object") fail();
  const { s, u } = value as Record<string, unknown>;
  if (!Array.isArray(s) || !Array.isArray(u)) fail();

  const sheets = s.map((entry): SheetLayout => {
    if (!Array.isArray(entry) || entry.length !== 2) fail();
    const stock = at(project.stock, entry[0]);
    const panels: PlacedPanel[] = [];
    const offcuts: Offcut[] = [];

    function node(raw: unknown, depth: number): CutNode {
      if (!Array.isArray(raw) || depth > MAX_DEPTH) fail();
      const [tag] = raw;
      const rect = (from: number) => ({
        x: finite(raw[from]),
        y: finite(raw[from + 1]),
        width: finite(raw[from + 2]),
        height: finite(raw[from + 3]),
      });
      if (tag === "p" && raw.length === 7) {
        const placed = {
          ...rect(2),
          panelId: at(project.panels, raw[1]).id,
          rotated: raw[6] === 1,
        };
        panels.push(placed);
        return { ...placed, type: "item" };
      }
      if (tag === "o" && raw.length === 6) {
        const offcut = { ...rect(1), waste: raw[5] === 1 };
        if (offcut.width > 0 && offcut.height > 0) offcuts.push(offcut);
        return { ...offcut, type: "leftover" };
      }
      if (
        tag === "s" &&
        raw.length === 7 &&
        (raw[1] === "H" || raw[1] === "V") &&
        Array.isArray(raw[6])
      ) {
        return {
          ...rect(2),
          type: "structure",
          orientation: raw[1],
          children: (raw[6] as unknown[]).map((child) =>
            node(child, depth + 1),
          ),
        };
      }
      fail();
    }

    const root = node(entry[1], 0);
    return { stockId: stock.id, panels, offcuts, root };
  });

  const unplaced = u.map((entry) => {
    if (!Array.isArray(entry) || entry.length !== 2) fail();
    return {
      panelId: at(project.panels, entry[0]).id,
      count: finite(entry[1], 1),
    };
  });
  return { sheets, unplaced };
}
