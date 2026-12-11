import { cuttingDimensions, edgeThickness, meetsCuttingPrecision } from "../edges";
import type { Panel, Project, Stock } from "../model";

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PlacedPanel extends Rect {
  panelId: string;
  rotated: boolean;
}

export interface Offcut extends Rect {
  waste: boolean;
}

export type CutNode =
  | (Rect & { type: "structure"; orientation: "H" | "V"; children: CutNode[] })
  | (PlacedPanel & { type: "item" })
  | (Offcut & { type: "leftover" });

export interface SheetLayout {
  stockId: string;
  panels: PlacedPanel[];
  offcuts: Offcut[];
  root: CutNode;
}

export interface Layout {
  sheets: SheetLayout[];
  unplaced: { panelId: string; count: number }[];
}

interface JsonPart {
  Length: number;
  Height: number;
  Demand: number;
  Value: number;
  Rotation?: "Fixed";
  RotationByObject?: ("Fixed" | "Rotated" | null)[];
}

interface JsonObject {
  Length: number;
  Height: number;
  Stock: number;
  Cost: number;
}

type JsonNode = { Length: number; Height: number } & (
  | { Type: "Structure"; Orientation: "H" | "V"; Children: JsonNode[] }
  | { Type: "Item"; Item: number; Children: [] }
  | { Type: "Leftover"; Children: [] }
);

interface JsonSolution {
  CuttingPatterns: { Object: number; Root: JsonNode }[];
}

interface Geometry {
  factor: number;
  kerf: number;
  trim: Project["settings"]["trim"];
  scale: (value: number) => number;
}

export interface SolverGroup {
  geometry: Geometry;
  panels: Panel[];
  panelSizes: [number, number][];
  stock: Stock[];
  swappedStock: boolean[];
  minOffcut: number;
  instance: { Name: string; Items: JsonPart[]; Objects: JsonObject[] };
  config: {
    maxStages: number | null;
    randomSeed?: number;
    prioritizeCuts: boolean;
  };
}

export function geometryFor(project: Project): Geometry {
  const factor = 10 ** project.settings.decimals;
  const scale = (value: number) => {
    const scaled = Math.round(value * factor);
    if (!Number.isFinite(value) || !Number.isSafeInteger(scaled) || value < 0) {
      throw new Error(
        "Las dimensiones, el grosor del disco y el saneado deben ser números válidos.",
      );
    }
    return scaled;
  };
  const { top, right, bottom, left } = project.settings.trim;
  return {
    factor,
    scale,
    kerf: scale(project.options.kerf),
    trim: {
      top: scale(top),
      right: scale(right),
      bottom: scale(bottom),
      left: scale(left),
    },
  };
}

export function activeRows<T extends Stock>(rows: T[]): T[] {
  return rows.filter(
    (row) => row.enabled && (row.length !== 0 || row.width !== 0),
  );
}

export function grainRotation(
  panel: Panel,
  stock: Stock,
  enabled: boolean,
): boolean | null {
  if (!enabled || panel.grain === "none" || stock.grain === "none") return null;
  return panel.grain !== stock.grain;
}

export function toSolverGroups(
  project: Project,
  randomSeed?: number,
): SolverGroup[] {
  const geometry = geometryFor(project);
  const { scale, kerf, trim } = geometry;
  const { materials, grain } = project.options;
  const maxStages =
    project.settings.maxStages ??
    (project.settings.priority === "stages" ? 3 : null);
  if (
    maxStages !== null &&
    (!Number.isInteger(maxStages) || maxStages < 1 || maxStages > 255)
  ) {
    throw new Error("El máximo de etapas debe ser un entero entre 1 y 255.");
  }
  if (
    randomSeed !== undefined &&
    (!Number.isSafeInteger(randomSeed) || randomSeed < 0)
  ) {
    throw new Error("La semilla debe ser un entero no negativo.");
  }

  const groups = new Map<string, SolverGroup>();
  for (const panel of activeRows(project.panels)) {
    const material = materials ? panel.material : "";
    let group = groups.get(material);
    if (!group) {
      group = {
        geometry,
        panels: [],
        panelSizes: [],
        stock: [],
        swappedStock: [],
        minOffcut: project.settings.minOffcut,
        instance: { Name: project.name, Items: [], Objects: [] },
        config: {
          maxStages,
          randomSeed,
          prioritizeCuts: project.settings.priority === "stages",
        },
      };
      groups.set(material, group);
    }
    group.panels.push(panel);
  }

  function dimensions(row: Stock): [number, number] {
    const length = scale(row.length);
    const width = scale(row.width);
    if (
      !Number.isInteger(row.qty) ||
      row.qty < 1 ||
      row.qty > 0xffffffff ||
      length < 1 ||
      width < 1
    ) {
      throw new Error(
        "Cada pieza y tablero debe tener dimensiones positivas y una cantidad entera válida.",
      );
    }
    return [length, width];
  }

  function inflate(dimension: number): number {
    const inflated = dimension + kerf;
    if (!Number.isSafeInteger(inflated)) {
      throw new Error(
        "La dimensión con el grosor del disco excede la precisión del solver.",
      );
    }
    return inflated;
  }

  for (const stock of activeRows(project.stock)) {
    const group = groups.get(materials ? stock.material : "");
    if (!group) continue;
    const [length, width] = dimensions(stock);
    const usableLength = length - trim.left - trim.right;
    const usableWidth = width - trim.top - trim.bottom;
    if (usableLength <= 0 || usableWidth <= 0) continue;
    const swapped = grain && stock.grain === "width";
    group.stock.push(stock);
    group.swappedStock.push(swapped);
    group.instance.Objects.push({
      Length: inflate(swapped ? usableWidth : usableLength),
      Height: inflate(swapped ? usableLength : usableWidth),
      Stock: stock.qty,
      Cost: 1,
    });
  }

  const thickness = edgeThickness(project);
  for (const group of groups.values()) {
    group.instance.Items = group.panels.map((panel) => {
      const size = cuttingDimensions(panel, project.settings.edgeDeduct, thickness);
      if (project.settings.edgeDeduct && !meetsCuttingPrecision(size.length, size.width, geometry.factor)) {
        const name = panel.label || `fila ${project.panels.indexOf(panel) + 1}`;
        throw new Error(`El panel «${name}» queda sin longitud o anchura de corte al restar los cantos. Revisa los grosores y los decimales.`);
      }
      const [length, width] = dimensions({ ...panel, ...size });
      group.panelSizes.push([length, width]);
      const rotations = group.stock.map((stock) =>
        grainRotation(panel, stock, grain) === null
          ? null
          : panel.grain === "width",
      );
      const first = rotations[0];
      const fixed =
        first != null && rotations.every((rotation) => rotation === first);
      const part = {
        Length: inflate(fixed && first ? width : length),
        Height: inflate(fixed && first ? length : width),
        Demand: panel.qty,
        Value: 1,
      };
      if (fixed) return { ...part, Rotation: "Fixed" };
      if (rotations.every((rotation) => rotation === null)) return part;
      // Los tableros comparten la misma demanda, incluso cuando tienen distintas vetas.
      return {
        ...part,
        RotationByObject: rotations.map((rotate) =>
          rotate === null ? null : rotate ? "Rotated" : "Fixed",
        ),
      };
    });
  }

  return [...groups.values()];
}

export function fromSolverSolution(group: SolverGroup, json?: string): Layout {
  const solution =
    json === undefined ? undefined : (JSON.parse(json) as JsonSolution);
  const remaining = group.panels.map((panel) => panel.qty);
  const { factor, kerf, trim } = group.geometry;
  const sheets = (solution?.CuttingPatterns ?? []).map(
    ({ Object: object, Root: root }) => {
      const stock = group.stock[object];
      const swapped = group.swappedStock[object];
      const usableLength = group.instance.Objects[object].Height - kerf;
      const panels: PlacedPanel[] = [];
      const offcuts: Offcut[] = [];

      function visit(node: JsonNode, x: number, y: number): CutNode {
        const width = Math.max(0, node.Length - kerf);
        const height = Math.max(0, node.Height - kerf);
        // El cuarto de vuelta devuelve el árbol al sistema de coordenadas del tablero.
        const rect = {
          x: (trim.left + (swapped ? usableLength - y - height : x)) / factor,
          y: (trim.top + (swapped ? x : y)) / factor,
          width: (swapped ? height : width) / factor,
          height: (swapped ? width : height) / factor,
        };
        if (node.Type === "Item") {
          const panel = group.panels[node.Item];
          const part = group.instance.Items[node.Item];
          const [length, heightBeforeRotation] = group.panelSizes[node.Item];
          const required =
            part.Rotation === "Fixed" ||
            part.RotationByObject?.[object] != null;
          const rotated =
            length === heightBeforeRotation
              ? required && panel.grain !== stock.grain
              : rect.width !== length / factor;
          remaining[node.Item]--;
          const placed = { ...rect, panelId: panel.id, rotated };
          panels.push(placed);
          return { ...placed, type: "item" };
        }
        if (node.Type === "Leftover") {
          const offcut = {
            ...rect,
            waste: Math.min(rect.width, rect.height) < group.minOffcut,
          };
          if (rect.width > 0 && rect.height > 0) offcuts.push(offcut);
          return { ...offcut, type: "leftover" };
        }

        let childX = x;
        let childY = y;
        const children = node.Children.map((child) => {
          const result = visit(child, childX, childY);
          if (node.Orientation === "V") childX += child.Length;
          else childY += child.Height;
          return result;
        });
        return {
          ...rect,
          type: "structure",
          orientation: swapped
            ? node.Orientation === "H"
              ? "V"
              : "H"
            : node.Orientation,
          children:
            swapped && node.Orientation === "H" ? children.reverse() : children,
        };
      }

      return {
        stockId: stock.id,
        panels,
        offcuts,
        root: visit(root, 0, 0),
      };
    },
  );

  const unplaced = group.panels.flatMap((panel, index) =>
    remaining[index] > 0
      ? [{ panelId: panel.id, count: remaining[index] }]
      : [],
  );
  return { sheets, unplaced };
}

export function cutLength(layout: Layout): number {
  function measure(node: CutNode): number {
    if (node.type !== "structure") return 0;
    const length = node.orientation === "H" ? node.width : node.height;
    return node.children.reduce(
      (sum, child) => sum + measure(child),
      (node.children.length - 1) * length,
    );
  }

  return layout.sheets.reduce((sum, sheet) => sum + measure(sheet.root), 0);
}
