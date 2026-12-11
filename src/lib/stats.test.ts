import { expect, it } from "vitest";
import { measurementFormat } from "./dimensions";
import { normalizeProject } from "./model";
import type { CutNode, Layout, SheetLayout } from "./solver/adapter";
import { layoutStats } from "./stats";

const project = normalizeProject({
  stock: [
    { id: "a", length: 120, width: 140, qty: 10 },
    { id: "b", length: 120, width: 140, qty: 10 },
    { id: "c", length: 100, width: 80 },
  ],
  panels: [
    {
      id: "panel",
      length: 80,
      width: 35,
      qty: 4,
      edges: { top: "pvc", bottom: "pvc", left: "abs" },
    },
  ],
  edgeBands: [
    { id: "pvc", name: "PVC" },
    { id: "abs", name: "ABS" },
  ],
  options: { kerf: 1, edging: true },
  settings: { minOffcut: 35, trim: { right: 4 } },
});

function sheet(stockId: string, rotated: boolean): SheetLayout {
  const width = rotated ? 35 : 80;
  const height = rotated ? 80 : 35;
  const panel = { panelId: "panel", rotated, x: 0, y: 0, width, height };
  const usableWidth = (stockId === "c" ? 100 : 120) - 4;
  const offcut = {
    x: width + 1,
    y: 0,
    width: usableWidth - width - 1,
    height,
    waste: false,
  };
  const thin = {
    x: 0,
    y: height + 1,
    width: usableWidth,
    height: 10,
    waste: true,
  };
  const strip: CutNode = {
    type: "structure",
    orientation: "V",
    x: 0,
    y: 0,
    width: usableWidth,
    height,
    children: [
      { type: "item", ...panel },
      { type: "leftover", ...offcut },
    ],
  };
  return {
    stockId,
    panels: [panel],
    offcuts: [offcut, thin],
    root: {
      type: "structure",
      orientation: "H",
      x: 0,
      y: 0,
      width: usableWidth,
      height: height + 11,
      children: [strip, { type: "leftover", ...thin }],
    },
  };
}

const layout: Layout = {
  sheets: [sheet("a", false), sheet("b", true), sheet("c", false)],
  unplaced: [{ panelId: "panel", count: 1 }],
};

it("agrupa tableros usados y calcula áreas, cortes y cantidades por tablero y en total", () => {
  const { total, sheets } = layoutStats(project, layout);
  expect(total.boards).toEqual([
    { length: 120, width: 140, count: 2 },
    { length: 100, width: 80, count: 1 },
  ]);
  expect(sheets[0]).toMatchObject({
    boardArea: 16800,
    panelArea: 2800,
    offcutArea: 2385,
    cutCount: 2,
    cutLength: 151,
    panelCount: 1,
    offcutCount: 1,
    unplacedCount: 0,
  });
  expect(total).toMatchObject({
    boardArea: 41600,
    panelArea: 8400,
    offcutArea: 11430,
    cutCount: 6,
    cutLength: 478,
    panelCount: 3,
    offcutCount: 2,
    unplacedCount: 1,
  });
  expect(total.panelPercent).toBeCloseTo(8400 / 416);
  expect(total.offcutPercent).toBeCloseTo(11430 / 416);
});

it("suma los lados canteados por tipo y por copia colocada, aunque una pieza rote", () => {
  const { total, sheets } = layoutStats(project, layout);
  expect(total.edging).toEqual([
    expect.objectContaining({ id: "pvc", name: "PVC", length: 210 }),
    expect.objectContaining({ id: "abs", name: "ABS", length: 240 }),
  ]);
  for (const sheet of sheets)
    expect(sheet.edging.map(({ length }) => length)).toEqual([70, 80]);
  expect(
    layoutStats(
      { ...project, options: { ...project.options, edging: false } },
      layout,
    ).total.edging,
  ).toEqual([]);
});

it("muestra porcentajes válidos sin tableros y respeta el orden al mostrar medidas", () => {
  const { total } = layoutStats(project, { ...layout, sheets: [] });
  expect(total).toMatchObject({
    boardArea: 0,
    panelPercent: 0,
    offcutPercent: 0,
    unplacedCount: 1,
  });
  expect(
    measurementFormat({ decimals: 1, dimOrder: "WxL" }).dimensions(120, 140),
  ).toBe("140×120");
});
