import {
  readNumber,
  type NumericField,
  type Panel,
  type Stock,
} from "../model";
import { t, type MessageKey } from "../i18n/index.svelte";
import { stringifyDelimited } from "./delimited";
import type { Cell, Range } from "./selection";

export type PieceField = NumericField | "material" | "label";

export interface Column {
  key: PieceField;
  /** Clave del encabezado; se traduce con `t`. */
  label: MessageKey & `column.${string}`;
  numeric?: boolean;
}

export const pieceColumns: readonly Column[] = [
  { key: "length", label: "column.length", numeric: true },
  { key: "width", label: "column.width", numeric: true },
  { key: "qty", label: "column.qty", numeric: true },
  { key: "material", label: "column.material" },
  { key: "label", label: "column.label" },
];

export interface GridColumns<T extends Stock> {
  fields: readonly (Column | undefined)[];
  createRow: () => T;
}

export function blankStock(id: string): Stock {
  return {
    id,
    length: 0,
    width: 0,
    qty: 0,
    material: "",
    label: "",
    grain: "none",
    enabled: true,
    cellText: { length: "", width: "", qty: "" },
  };
}

export function blankPanel(id: string): Panel {
  return {
    ...blankStock(id),
    edges: { top: null, left: null, bottom: null, right: null },
  };
}

export function cellValue(
  row: Stock | undefined,
  key: PieceField,
): string | number {
  if (!row) return "";
  if (key === "material" || key === "label") return row[key];
  return row.cellText?.[key] ?? row[key];
}

export function cellError(
  value: string | number,
  key: PieceField,
): string | undefined {
  if (key === "material" || key === "label") return;
  const number = readNumber(value);
  if (String(value).trim() === "") return t("cell.empty");
  if (!Number.isFinite(number) || number <= 0) return t("cell.positive");
  if (key === "qty" && (!Number.isInteger(number) || number > 0xffffffff)) {
    return t("cell.integer");
  }
}

export function writeCell<T extends Stock>(
  row: T,
  key: PieceField,
  value: string,
): T {
  if (key === "material" || key === "label") return { ...row, [key]: value };
  const cellText = { ...row.cellText };
  const invalid = cellError(value, key);
  if (invalid) cellText[key] = value;
  else delete cellText[key];
  const updated = { ...row, [key]: invalid ? 0 : readNumber(value) };
  if (Object.keys(cellText).length) updated.cellText = cellText;
  else delete updated.cellText;
  return updated;
}

export function applyPaste<T extends Stock>(
  rows: readonly T[],
  at: Cell,
  matrix: readonly (readonly string[])[],
  { fields, createRow }: GridColumns<T>,
): T[] {
  const next = [...rows];
  matrix.forEach((line, offset) => {
    const index = at.row + offset;
    const cells = line.flatMap((value, col) => {
      const field = fields[at.col + col];
      return field ? [{ field, value }] : [];
    });
    if (
      !cells.length ||
      (!next[index] && cells.every(({ value }) => !value.trim()))
    )
      return;
    while (next.length <= index) next.push(createRow());
    next[index] = cells.reduce(
      (row, { field, value }) => writeCell(row, field.key, value),
      next[index],
    );
  });
  return next;
}

export function toTsv(
  rows: readonly Stock[],
  range: Range,
  columns: readonly Column[],
): string {
  const fields = columns.slice(range.left, range.right + 1);
  const matrix = rows
    .slice(range.top, range.bottom + 1)
    .map((row) => fields.map(({ key }) => cellValue(row, key)));
  return stringifyDelimited(matrix, "\t");
}
