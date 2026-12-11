import { inline, t, variants, type MessageKey } from "../i18n/index.svelte";
import { readNumber, type EdgeBand, type Panel, type Stock } from "../model";
import { omitHeader } from "./delimited";
import { applyPaste, cellValue, pieceColumns, type Column } from "./pieces";

export const edgeSides = [
  { key: "top", label: "list.edge.top", dimension: "width" },
  { key: "left", label: "list.edge.left", dimension: "length" },
  { key: "bottom", label: "list.edge.bottom", dimension: "width" },
  { key: "right", label: "list.edge.right", dimension: "length" },
] as const;

/** Clave del texto de cada veta; se traduce con `t`. */
export const grainLabels = {
  none: "grain.none",
  length: "grain.length",
  width: "grain.width",
} as const satisfies Record<Stock["grain"], MessageKey>;

function edgeHeaders() {
  return edgeSides.flatMap(({ label }) => [
    t(label),
    t("list.edgeThickness", { edge: inline(t(label)) }),
  ]);
}

/** Encabezados en todos los idiomas, en minúsculas, para leer archivos. */
const known = (
  key: Parameters<typeof variants>[0],
  params?: Record<string, string>,
) => variants(key, params).map((label) => label.toLowerCase());

export function listMatrix(
  rows: readonly Stock[],
  bands: EdgeBand[],
  panels: boolean,
) {
  const header = [
    ...pieceColumns.map(({ label }) => t(label)),
    t("list.enabled"),
    t("list.grain"),
  ];
  if (panels) header.push(...edgeHeaders());
  return [
    header,
    ...rows.map((row) => {
      const fields = pieceColumns.map(({ key }) => cellValue(row, key));
      fields.push(
        row.enabled ? t("common.yes") : t("common.no"),
        t(grainLabels[row.grain]),
      );
      if ("edges" in row) {
        const edges = (row as Panel).edges;
        for (const { key } of edgeSides) {
          const band = bands.find(({ id }) => id === edges[key]);
          fields.push(band?.name ?? "", band?.thickness ?? "");
        }
      }
      return fields;
    }),
  ];
}

export function readList<T extends Stock>(
  matrix: string[][],
  visible: readonly Column[],
  createRow: () => T,
  bands: EdgeBand[],
  createId: () => string,
) {
  const header = matrix[0]?.map((label) => label.trim().toLowerCase()) ?? [];
  const columns = new Map(
    pieceColumns.flatMap((column) =>
      known(column.label).map((label) => [label, column] as const),
    ),
  );
  const named =
    header.some((label) => known("column.length").includes(label)) &&
    header.some((label) => known("column.width").includes(label));
  const fields = named ? header.map((label) => columns.get(label)) : visible;
  const body = named ? matrix.slice(1) : omitHeader(matrix, [0, 1, 2]);
  const nextBands = [...bands];
  /** Celda de la primera columna cuyo encabezado coincide en algún idioma. */
  const field = (line: string[], names: string[]) => {
    const index = header.findIndex((label) => names.includes(label));
    return index < 0 ? "" : (line[index] ?? "");
  };
  const yes = known("common.yes");
  const no = known("common.no");
  const grainLength = known(grainLabels.length);
  const grainWidth = known(grainLabels.width);
  const edgeNames = edgeSides.map(({ label }) => ({
    name: known(label),
    thickness: variants(label).flatMap((edge) => [
      ...known("list.edgeThickness", { edge }),
      ...known("list.edgeThickness", { edge: edge.toLowerCase() }),
    ]),
  }));

  const rows = body.flatMap((line) => {
    const [pasted] = applyPaste([], { row: 0, col: 0 }, [line], {
      fields,
      createRow,
    });
    const enabled = field(line, known("list.enabled")).trim().toLowerCase();
    const row =
      pasted ??
      (named && (yes.includes(enabled) || no.includes(enabled))
        ? createRow()
        : undefined);
    if (!row) return [];
    if (!named) return [row];
    row.enabled = !no.includes(enabled);
    const grain = field(line, known("list.grain")).trim().toLowerCase();
    row.grain = grainLength.includes(grain)
      ? "length"
      : grainWidth.includes(grain)
        ? "width"
        : "none";
    if ("edges" in row) {
      const edges = (row as Panel).edges;
      for (const [index, { key }] of edgeSides.entries()) {
        const name = field(line, edgeNames[index].name);
        if (!name) continue;
        const parsed = readNumber(field(line, edgeNames[index].thickness));
        const thickness = Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
        let band = nextBands.find(
          (band) => band.name === name && band.thickness === thickness,
        );
        if (!band) {
          band = { id: createId(), name, thickness };
          nextBands.push(band);
        }
        edges[key] = band.id;
      }
    }
    return [row];
  });
  return { rows, bands: nextBands };
}
