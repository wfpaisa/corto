import { t } from "../i18n/index.svelte";
import { readNumber } from "../model";

export type Delimiter = "\t" | ";" | ",";

export function parseDelimited(text: string, delimiter: Delimiter): string[][] {
  const source = text.replace(/^\uFEFF/, "");
  const matrix: string[][] = [];
  let row: string[] = [];
  let value = "";
  let quoted = false;
  let started = false;

  function endCell() {
    row.push(value);
    value = "";
    started = false;
  }
  function endRow() {
    endCell();
    matrix.push(row);
    row = [];
  }

  for (let index = 0; index < source.length; index += 1) {
    const character = source[index];
    if (quoted) {
      if (character !== '"') value += character;
      else if (source[index + 1] === '"') {
        value += '"';
        index += 1;
      } else quoted = false;
    } else if (character === '"' && !started) {
      quoted = true;
      started = true;
    } else if (character === delimiter) {
      endCell();
    } else if (character === "\r" || character === "\n") {
      endRow();
      if (character === "\r" && source[index + 1] === "\n") index += 1;
    } else {
      value += character;
      started = true;
    }
  }
  if (quoted) throw new Error(t("delimited.quote"));
  if (started || row.length) endRow();
  return matrix;
}

export function omitHeader(
  matrix: string[][],
  numericColumns: readonly number[],
): string[][] {
  const first = matrix[0];
  if (!first) return matrix;
  const labels = numericColumns
    .map((index) => first[index]?.trim())
    .filter(Boolean);
  const hasNumericData = matrix
    .slice(1)
    .some((row) =>
      numericColumns.some((index) => Number.isFinite(readNumber(row[index]))),
    );
  const known = labels.some((value) =>
    /^(longitud|largo|anchura|ancho|cant(?:idad)?\.?|length|width|qty|quantity)$/i.test(
      value ?? "",
    ),
  );
  const onlyText =
    labels.length > 0 &&
    labels.every(
      (value) =>
        /\p{L}/u.test(value ?? "") && !Number.isFinite(readNumber(value)),
    );
  return onlyText && (known || hasNumericData) ? matrix.slice(1) : matrix;
}

export function parseTsv(
  text: string,
  numericColumns: readonly number[] = [0, 1, 2],
): string[][] {
  return omitHeader(parseDelimited(text, "\t"), numericColumns);
}

export function stringifyDelimited(
  matrix: readonly (readonly (string | number)[])[],
  delimiter: Delimiter,
): string {
  return matrix
    .map((row) =>
      row
        .map((value) => {
          const field = String(value);
          return /["\r\n]/.test(field) || field.includes(delimiter)
            ? `"${field.replaceAll('"', '""')}"`
            : field;
        })
        .join(delimiter),
    )
    .join("\r\n");
}
