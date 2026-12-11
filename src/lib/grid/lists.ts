import { readNumber, type EdgeBand, type Panel, type Stock } from "../model";
import { omitHeader } from "./delimited";
import { applyPaste, cellValue, pieceColumns, type Column } from "./pieces";

export const edgeSides = [
  { key: "top", label: "Canto superior", dimension: "width" },
  { key: "left", label: "Canto izquierdo", dimension: "length" },
  { key: "bottom", label: "Canto inferior", dimension: "width" },
  { key: "right", label: "Canto derecho", dimension: "length" },
] as const;

export const grainLabels = {
  none: "Sin veta",
  length: "Veta a lo largo",
  width: "Veta a lo ancho",
} as const;
const metadata = ["Habilitada", "Veta"];
const edgeHeaders = edgeSides.flatMap(({ label }) => [
  label,
  `Grosor · ${label.toLowerCase()}`,
]);

export function listMatrix(
  rows: readonly Stock[],
  bands: EdgeBand[],
  panels: boolean,
) {
  const header = [...pieceColumns.map(({ label }) => label), ...metadata];
  if (panels) header.push(...edgeHeaders);
  return [
    header,
    ...rows.map((row) => {
      const fields = pieceColumns.map(({ key }) => cellValue(row, key));
      fields.push(row.enabled ? "Sí" : "No", grainLabels[row.grain]);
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
    pieceColumns.map((column) => [column.label.toLowerCase(), column]),
  );
  const named = header.includes("longitud") && header.includes("anchura");
  const fields = named ? header.map((label) => columns.get(label)) : visible;
  const body = named ? matrix.slice(1) : omitHeader(matrix, [0, 1, 2]);
  const nextBands = [...bands];

  const rows = body.flatMap((line) => {
    const [pasted] = applyPaste([], { row: 0, col: 0 }, [line], {
      fields,
      createRow,
    });
    const field = (name: string) =>
      line[header.indexOf(name.toLowerCase())] ?? "";
    const enabled = field("Habilitada");
    const row =
      pasted ??
      (named && (enabled === "Sí" || enabled === "No")
        ? createRow()
        : undefined);
    if (!row) return [];
    if (!named) return [row];
    row.enabled = enabled !== "No";
    const grain = field("Veta");
    row.grain =
      grain === grainLabels.length
        ? "length"
        : grain === grainLabels.width
          ? "width"
          : "none";
    if ("edges" in row) {
      const edges = (row as Panel).edges;
      for (const [index, { key, label }] of edgeSides.entries()) {
        const name = field(label);
        if (!name) continue;
        const parsed = readNumber(field(edgeHeaders[index * 2 + 1]));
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
