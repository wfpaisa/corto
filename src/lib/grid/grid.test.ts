import { describe, expect, it } from "vitest";
import { parseCsv } from "../excel";
import { normalizeProject } from "../model";
import { createProjectStore } from "../store.svelte";
import { parseTsv } from "./delimited";
import { listMatrix, readList } from "./lists";
import {
  applyPaste,
  blankPanel,
  blankStock,
  cellError,
  cellValue,
  pieceColumns,
  toTsv,
} from "./pieces";
import { navigate, selectCell, selectedRange } from "./selection";

const start = { row: 0, col: 0 };
const numeric = pieceColumns.slice(0, 3);
const excel = "30\t20\t4\r\n10\t30\t3\r\n50\t80\t3\r\n";
function stockGrid() {
  let id = 0;
  return { fields: numeric, createRow: () => blankStock(String(++id)) };
}

describe("cuadrícula", () => {
  it("pega tres filas de Excel, las copia como TSV y deshace el pegado en una acción", () => {
    const store = createProjectStore();
    const rows = applyPaste(
      store.project.stock,
      start,
      parseTsv(excel),
      stockGrid(),
    );
    store.replaceRows("stock", rows);
    expect(
      store.project.stock.map(({ length, width, qty }) => [length, width, qty]),
    ).toEqual([
      [30, 20, 4],
      [10, 30, 3],
      [50, 80, 3],
    ]);
    expect(toTsv(rows, { top: 0, left: 0, bottom: 2, right: 2 }, numeric)).toBe(
      excel.slice(0, -2),
    );
    store.undo();
    expect(store.project.stock).toEqual([]);
    store.redo();
    expect(store.project.stock).toEqual(rows);
  });

  it("omite encabezados, acepta coma decimal y conserva texto entre comillas", () => {
    const matrix = parseTsv(
      'Dimensión A\tDimensión B\tUnidades\tMaterial\tEtiqueta\r\n30,5\t20,25\t4\t"MDF\troble"\t"Alta ""A""\r\nizquierda"',
    );
    const rows = applyPaste([], start, matrix, {
      ...stockGrid(),
      fields: pieceColumns,
    });
    expect(rows[0]).toMatchObject({
      length: 30.5,
      width: 20.25,
      qty: 4,
      material: "MDF\troble",
      label: 'Alta "A"\r\nizquierda',
    });
    const copied = toTsv(
      rows,
      { top: 0, left: 0, bottom: 0, right: 4 },
      pieceColumns,
    );
    expect(parseTsv(copied)).toEqual([
      ["30.5", "20.25", "4", "MDF\troble", 'Alta "A"\r\nizquierda'],
    ]);
  });

  it("mantiene celdas inválidas al guardar y permite corregirlas", () => {
    const columns = stockGrid();
    const rows = applyPaste([], start, parseTsv("abc\t-2\t1,5"), columns);
    const [restored] = normalizeProject({ stock: rows }).stock;
    expect(numeric.map(({ key }) => cellValue(restored, key))).toEqual([
      "abc",
      "-2",
      "1,5",
    ]);
    expect(
      numeric.every(({ key }) => cellError(cellValue(restored, key), key)),
    ).toBe(true);
    const [fixed] = applyPaste(
      [restored],
      start,
      parseTsv("20\t10\t1"),
      columns,
    );
    expect(fixed).toMatchObject({ length: 20, width: 10, qty: 1 });
    expect(fixed.cellText).toBeUndefined();
  });

  it("pega desde la celda activa y deja vacías las columnas faltantes", () => {
    const [row] = applyPaste(
      [],
      { row: 0, col: 1 },
      parseTsv("22\t3", [0, 1]),
      stockGrid(),
    );
    expect(row).toMatchObject({
      length: 0,
      width: 22,
      qty: 3,
      cellText: { length: "" },
    });
  });

  it("extiende el rango y mueve Tab entre filas en ambas direcciones", () => {
    const at = { row: 1, col: 2 };
    const anchor = selectCell(at);
    const up = navigate(at, "ArrowUp", true, 3, 3)!;
    expect(selectedRange(selectCell(up, anchor))).toEqual({
      top: 0,
      bottom: 1,
      left: 2,
      right: 2,
    });
    expect(navigate(at, "Tab", false, 3, 3)).toEqual({ row: 2, col: 0 });
    expect(navigate({ row: 2, col: 0 }, "Tab", true, 3, 3)).toEqual(at);
    expect(navigate(start, "Tab", true, 3, 3)).toBeUndefined();
  });
});

describe("listas", () => {
  it.each([
    ["\uFEFF30,5;20;4\r\n", ["30,5", "20", "4"]],
    ['"30,5",20,4\r\n', ["30,5", "20", "4"]],
    ["30,5\t20\t4\r\n", ["30,5", "20", "4"]],
  ])("detecta el separador de %j", (text, expected) => {
    expect(parseCsv(text)).toEqual([expected]);
  });

  it("reconstruye el estado de una lista y vincula los cantos por nombre y grosor", () => {
    const panel = {
      ...blankPanel("1"),
      length: 20,
      width: 10,
      qty: 2,
      grain: "length",
      enabled: false,
      material: "MDF",
      label: "Repisa",
      cellText: undefined,
    } as const;
    panel.edges.top = "original";
    const bands = [{ id: "original", name: "PVC", thickness: 0.5 }];
    const matrix = listMatrix([panel], bands, true).map((row) =>
      row.map(String),
    );
    const result = readList(
      matrix,
      numeric,
      () => blankPanel("2"),
      [],
      () => "nuevo",
    );
    expect(result.bands).toEqual([
      { id: "nuevo", name: "PVC", thickness: 0.5 },
    ]);
    expect(result.rows).toEqual([
      { ...panel, id: "2", edges: { ...panel.edges, top: "nuevo" } },
    ]);
  });
});
