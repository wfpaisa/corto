import {
  parseDelimited,
  stringifyDelimited,
  type Delimiter,
} from "./grid/delimited";

export function parseCsv(text: string): string[][] {
  // La primera fila lógica basta para distinguir el separador sin contar los campos entre comillas.
  let quoted = false;
  const counts: Record<Delimiter, number> = { ";": 0, ",": 0, "\t": 0 };
  for (const character of text) {
    if (character === '"') quoted = !quoted;
    else if (!quoted) {
      if (character === "\n" || character === "\r") break;
      if (character === ";" || character === "," || character === "\t")
        counts[character]++;
    }
  }
  const delimiter = counts["\t"] ? "\t" : counts[";"] ? ";" : ",";
  return parseDelimited(text, delimiter);
}

export async function readTableFile(file: File): Promise<string[][]> {
  if (/\.xlsx$/i.test(file.name)) {
    const { readSheet } = await import("read-excel-file/browser");
    const rows = await readSheet(file, 1);
    return rows.map((row) => row.map((value) => String(value ?? "")));
  }
  return parseCsv(await file.text());
}

export function downloadCsv(matrix: (string | number)[][], filename: string) {
  const localized = matrix.map((row) =>
    row.map((value) =>
      typeof value === "number" ? String(value).replace(".", ",") : value,
    ),
  );
  const file = new Blob(["\uFEFF", stringifyDelimited(localized, ";")], {
    type: "text/csv;charset=utf-8",
  });
  const url = URL.createObjectURL(file);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function downloadExcel(
  matrix: (string | number)[][],
  sheet: string,
  filename: string,
) {
  const { default: writeExcel } = await import("write-excel-file/browser");
  await writeExcel(matrix, { sheet }).toFile(filename);
}
