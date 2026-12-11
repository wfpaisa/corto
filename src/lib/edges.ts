import {
  edgePalette,
  newId,
  type EdgeBand,
  type Panel,
  type Project,
} from "./model";
import type { Layout } from "./solver/adapter";
import { t } from "./i18n/index.svelte";

export type EdgeSide = keyof Panel["edges"];

/**
 * Convención (igual que la vista previa del modal): la pieza se dibuja con la
 * longitud en vertical. Superior e inferior recorren la anchura; izquierdo y
 * derecho recorren la longitud.
 */
export const edgeSides = [
  {
    key: "top",
    label: "settings.side.top",
    short: "edge.short.top",
    dimension: "width",
  },
  {
    key: "left",
    label: "settings.side.left",
    short: "edge.short.left",
    dimension: "length",
  },
  {
    key: "bottom",
    label: "settings.side.bottom",
    short: "edge.short.bottom",
    dimension: "width",
  },
  {
    key: "right",
    label: "settings.side.right",
    short: "edge.short.right",
    dimension: "length",
  },
] as const;

export const edgePresets = [
  {
    key: "all",
    label: "edge.preset.all",
    sides: ["top", "left", "bottom", "right"],
  },
  { key: "long", label: "edge.preset.long", sides: ["left", "right"] },
  { key: "short", label: "edge.preset.short", sides: ["top", "bottom"] },
] as const satisfies readonly {
  key: string;
  label: `edge.preset.${string}`;
  sides: readonly EdgeSide[];
}[];

export function bandColor(band: EdgeBand | undefined, fallback = 0): string {
  const index = band?.color ?? fallback;
  const [light, dark] =
    edgePalette[
      ((index % edgePalette.length) + edgePalette.length) % edgePalette.length
    ];
  return `light-dark(${light}, ${dark})`;
}

/** Color de cada canto por id, listo para CSS. */
export function bandColors(bands: readonly EdgeBand[]): Map<string, string> {
  return new Map(bands.map((band, index) => [band.id, bandColor(band, index)]));
}

/** Crea un canto con el color menos usado de la paleta. */
export function createBand(
  bands: readonly EdgeBand[],
  name: string,
  thickness: number,
  id = newId(),
): EdgeBand {
  const counts = edgePalette.map(
    (_, index) =>
      bands.filter(
        (band, position) =>
          (band.color ?? position % edgePalette.length) === index,
      ).length,
  );
  return { id, name, thickness, color: counts.indexOf(Math.min(...counts)) };
}

export function edgeSummary(panel: Panel, bands: readonly EdgeBand[]): string {
  return edgeSides
    .map(
      ({ key, short }) =>
        `${t(short)}: ${bands.find(({ id }) => id === panel.edges[key])?.name || "—"}`,
    )
    .join(" · ");
}

export function edgeThickness(project: Project): Map<string, number> {
  return new Map(project.edgeBands.map(({ id, thickness }) => [id, thickness]));
}

/** Medida de corte: la final menos el grosor de los cantos si se pide restar. */
export function cuttingDimensions(
  panel: Panel,
  deduct: boolean,
  thickness: ReadonlyMap<string, number>,
): { length: number; width: number } {
  const { length, width, edges } = panel;
  if (!deduct) return { length, width };
  const band = (side: EdgeSide) => thickness.get(edges[side] ?? "") ?? 0;
  return {
    length: length - band("top") - band("bottom"),
    width: width - band("left") - band("right"),
  };
}

export function meetsCuttingPrecision(
  length: number,
  width: number,
  factor: number,
): boolean {
  return Math.round(length * factor) > 0 && Math.round(width * factor) > 0;
}

type ViewSide = "top" | "right" | "bottom" | "left";

/**
 * Lado del rectángulo dibujado que corresponde a cada lado lógico.
 * `lengthHorizontal`: la longitud de la pieza se ve en horizontal en el plano.
 */
export function viewSides(
  lengthHorizontal: boolean,
): Record<EdgeSide, ViewSide> {
  return lengthHorizontal
    ? { top: "left", left: "bottom", bottom: "right", right: "top" }
    : { top: "top", left: "left", bottom: "bottom", right: "right" };
}

export interface EdgeUsage {
  id: string;
  name: string;
  color: string;
  /** Longitud de canto sin sobrante, en unidades del proyecto. */
  length: number;
  /** Número de tramos (lados canteados). */
  pieces: number;
  /** Longitud con el sobrante por extremo (2 por tramo). */
  total: number;
}

/** Canto necesario por tipo para las piezas colocadas en el esquema. */
export function edgeUsage(project: Project, layout: Layout): EdgeUsage[] {
  if (!project.options.edging) return [];
  const panels = new Map(project.panels.map((panel) => [panel.id, panel]));
  const overhang = project.settings.edgeOverhang;
  const usage = new Map<string, { length: number; pieces: number }>();
  for (const sheet of layout.sheets)
    for (const piece of sheet.panels) {
      const panel = panels.get(piece.panelId);
      if (!panel) continue;
      for (const { key, dimension } of edgeSides) {
        const id = panel.edges[key];
        if (!id) continue;
        const entry = usage.get(id) ?? { length: 0, pieces: 0 };
        entry.length += panel[dimension];
        entry.pieces++;
        usage.set(id, entry);
      }
    }
  const colors = bandColors(project.edgeBands);
  return project.edgeBands.flatMap((band) => {
    const entry = usage.get(band.id);
    if (!entry) return [];
    return [
      {
        id: band.id,
        name: band.name || t("edge.unnamed"),
        color: colors.get(band.id)!,
        length: entry.length,
        pieces: entry.pieces,
        total: entry.length + entry.pieces * 2 * overhang,
      },
    ];
  });
}
