import { t } from "./i18n/core";
export type Grain = "none" | "length" | "width";
export type EdgeId = string | null;
export type NumericField = "length" | "width" | "qty";

export interface Stock {
  id: string;
  length: number;
  width: number;
  qty: number;
  material: string;
  label: string;
  grain: Grain;
  enabled: boolean;
  cellText?: Partial<Record<NumericField, string>>;
}

export interface Panel extends Stock {
  edges: { top: EdgeId; left: EdgeId; bottom: EdgeId; right: EdgeId };
}

export const edgePalette = [
  ["#b94624", "#ff9e78"],
  ["#087568", "#59dfc1"],
  ["#7645aa", "#c8a5ff"],
  ["#926000", "#f4cc59"],
  ["#1768a0", "#75c4ff"],
  ["#a42c69", "#f897c9"],
  ["#4b7219", "#b1db6d"],
  ["#465c72", "#a9c9e9"],
] as const;

export interface EdgeBand {
  id: string;
  name: string;
  thickness: number;
  color?: number;
}

export interface Project {
  v: 1;
  name: string;
  panels: Panel[];
  stock: Stock[];
  edgeBands: EdgeBand[];
  options: {
    kerf: number;
    labels: boolean;
    materials: boolean;
    edging: boolean;
    grain: boolean;
  };
  settings: {
    decimals: 0 | 1 | 2 | 3;
    dimOrder: "LxW" | "WxL";
    priority: "waste" | "stages";
    maxStages: number | null;
    minOffcut: number;
    trim: { top: number; right: number; bottom: number; left: number };
    timeLimitSec: number;
    edgeDeduct: boolean;
    edgeOverhang: number;
    unitsPerMeter: number;
  };
}

export function newId(): string {
  return (
    crypto.randomUUID?.() ??
    Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) =>
      byte.toString(16).padStart(2, "0"),
    ).join("")
  );
}

export function defaultKerf(unitsPerMeter: number) {
  return 0.003 * unitsPerMeter;
}

export function createProject(): Project {
  return {
    v: 1,
    name: t("project.untitled"),
    panels: [],
    stock: [],
    edgeBands: [],
    options: {
      kerf: defaultKerf(100),
      labels: false,
      materials: false,
      edging: false,
      grain: false,
    },
    settings: {
      decimals: 1,
      dimOrder: "LxW",
      priority: "waste",
      maxStages: null,
      minOffcut: 0,
      trim: { top: 0, right: 0, bottom: 0, left: 0 },
      timeLimitSec: 8,
      edgeDeduct: false,
      edgeOverhang: 0,
      unitsPerMeter: 100,
    },
  };
}

export function readNumber(value: unknown): number {
  if (typeof value === "number") return value;
  if (
    typeof value !== "string" ||
    !/^[+-]?(?:\d+(?:[.,]\d*)?|[.,]\d+)(?:e[+-]?\d+)?$/i.test(value.trim())
  ) {
    return NaN;
  }
  return Number(value.replace(",", "."));
}

function record(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

function list(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value)
    ? value.map(record).filter((item) => item !== undefined)
    : [];
}

function nonnegative(value: unknown, fallback = 0): number {
  const number = readNumber(value);
  return Number.isFinite(number) && number >= 0 ? number : fallback;
}

function string(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function boolean(value: unknown, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback;
}

function ids(rows: Record<string, unknown>[]) {
  const reserved = new Set(
    rows.map(({ id }) => string(id)).filter((id) => id.trim()),
  );
  const used = new Set<string>();
  return (value: unknown) => {
    let id = string(value);
    if (!id.trim() || used.has(id)) {
      do id = newId();
      while (reserved.has(id) || used.has(id));
    }
    used.add(id);
    return id;
  };
}

function normalizeRows<T extends Stock>(
  value: unknown,
  extend: (row: Stock, source: Record<string, unknown>) => T,
): T[] {
  const rows = list(value);
  const idFor = ids(rows);
  return rows.flatMap((source) => {
    const length = nonnegative(source.length);
    const width = nonnegative(source.width);
    const inputText = record(source.cellText);
    function invalidText(key: NumericField, number: number) {
      const value = inputText?.[key];
      return number === 0 && typeof value === "string" ? value : undefined;
    }
    if (
      (!length && invalidText("length", length) === undefined) ||
      (!width && invalidText("width", width) === undefined)
    )
      return [];
    const qtyText = invalidText("qty", readNumber(source.qty));
    const cellText = {
      length: invalidText("length", length),
      width: invalidText("width", width),
      qty: qtyText,
    };
    const qty = Math.min(
      0xffffffff,
      Math.max(1, Math.trunc(nonnegative(source.qty, 1))),
    );
    const { grain } = source;
    return [
      extend(
        {
          id: idFor(source.id),
          length,
          width,
          qty: qtyText === undefined ? qty : 0,
          ...(Object.values(cellText).some((value) => value !== undefined)
            ? { cellText }
            : {}),
          material: string(source.material),
          label: string(source.label),
          grain: grain === "length" || grain === "width" ? grain : "none",
          enabled: boolean(source.enabled, true),
        },
        source,
      ),
    ];
  });
}

export function normalizeProject(value: unknown): Project {
  const source = record(value);
  if (!source) throw new Error(t("model.notProject"));
  if (source.v !== undefined) {
    const version = readNumber(source.v);
    if (version > 1) throw new Error(t("model.newerVersion", { version }));
    if (version !== 1) throw new Error(t("model.badVersion"));
  }

  const project = createProject();
  project.name = string(source.name, project.name);

  const bands = list(source.edgeBands);
  const bandId = ids(bands);
  project.edgeBands = bands.map((band, index) => ({
    id: bandId(band.id),
    name: string(band.name),
    thickness: nonnegative(band.thickness),
    color:
      Number.isInteger(band.color) &&
      Number(band.color) >= 0 &&
      Number(band.color) < edgePalette.length
        ? Number(band.color)
        : index % edgePalette.length,
  }));
  const bandIds = new Set(project.edgeBands.map(({ id }) => id));
  const edgeId = (id: unknown) =>
    typeof id === "string" && bandIds.has(id) ? id : null;
  project.stock = normalizeRows(source.stock, (row) => row);
  project.panels = normalizeRows(source.panels, (row, input) => {
    const edges = record(input.edges);
    return {
      ...row,
      edges: {
        top: edgeId(edges?.top),
        left: edgeId(edges?.left),
        bottom: edgeId(edges?.bottom),
        right: edgeId(edges?.right),
      },
    };
  });

  const settings = record(source.settings);
  const unitsPerMeter =
    nonnegative(settings?.unitsPerMeter) || project.settings.unitsPerMeter;
  const options = record(source.options);
  project.options = {
    kerf: nonnegative(options?.kerf, defaultKerf(unitsPerMeter)),
    labels: boolean(options?.labels, project.options.labels),
    materials: boolean(options?.materials, project.options.materials),
    edging: boolean(options?.edging, project.options.edging),
    grain: boolean(options?.grain, project.options.grain),
  };

  const decimals = readNumber(settings?.decimals);
  const maxStages = readNumber(settings?.maxStages);
  const timeLimitSec = nonnegative(settings?.timeLimitSec);
  const trim = record(settings?.trim);
  project.settings = {
    decimals:
      decimals === 0 || decimals === 1 || decimals === 2 || decimals === 3
        ? decimals
        : project.settings.decimals,
    dimOrder: settings?.dimOrder === "WxL" ? "WxL" : "LxW",
    priority: settings?.priority === "stages" ? "stages" : "waste",
    maxStages:
      Number.isInteger(maxStages) && maxStages >= 1 && maxStages <= 255
        ? maxStages
        : null,
    minOffcut: nonnegative(settings?.minOffcut),
    trim: {
      top: nonnegative(trim?.top),
      right: nonnegative(trim?.right),
      bottom: nonnegative(trim?.bottom),
      left: nonnegative(trim?.left),
    },
    timeLimitSec: timeLimitSec || project.settings.timeLimitSec,
    edgeDeduct: boolean(settings?.edgeDeduct, false),
    edgeOverhang: nonnegative(settings?.edgeOverhang),
    unitsPerMeter,
  };
  return project;
}
