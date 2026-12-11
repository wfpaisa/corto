import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { getCuts } from "./cuts";
import { parseReadable } from "./url/readable";
import {
  type CutNode,
  type Layout,
  type Rect,
  cutLength,
  fromSolverSolution,
  toSolverGroups,
} from "./solver/adapter";
import { initSync, Solver } from "./solver/pkg/corto_solver.js";

function example(): Layout {
  const wasm = readFileSync(
    new URL("./solver/pkg/corto_solver_bg.wasm", import.meta.url),
  );
  initSync({ module: new Uint8Array(wasm) });
  const project = parseReadable(
    "#k=0.3&s=120x140x4&p=30x20x4;10x30x3;50x80x3;40x10x10",
  );
  const [group] = toSolverGroups(project, 42);
  using solver = new Solver(
    JSON.stringify(group.instance),
    JSON.stringify({ ...group.config, maxRRIterations: 150 }),
  );
  while (!solver.step(20).done) {
    // El límite de iteraciones fija el ejemplo sin depender del tiempo de la máquina.
  }
  return fromSolverSolution(group, solver.best());
}

function closeRect(a: Rect, b: Rect): boolean {
  return (["x", "y", "width", "height"] as const).every(
    (key) => Math.abs(a[key] - b[key]) < 1e-7,
  );
}

it("reproduce el árbol del ejemplo en orden de etapas y conserva la longitud de corte", () => {
  const layout = example();
  expect(layout.unplaced).toEqual([]);
  expect(layout.sheets).toHaveLength(2);
  const cuts = getCuts(layout);
  expect(cuts.reduce((total, cut) => total + cut.length, 0)).toBeCloseTo(
    cutLength(layout),
  );

  layout.sheets.forEach(({ root }, index) => {
    const stages: number[][] = [];
    const leaves: Rect[] = [];
    function inspect(node: CutNode, depth: number) {
      if (node.type !== "structure") {
        if (node.width > 0 && node.height > 0) leaves.push(node);
        return;
      }
      const length = node.orientation === "V" ? node.height : node.width;
      const stage = (stages[depth] ??= []);
      stage.push(...node.children.slice(1).map(() => length));
      node.children.forEach((child) => inspect(child, depth + 1));
    }
    inspect(root, 0);

    const expected = stages.flat();
    const sheet = cuts.filter(({ sheetIndex }) => sheetIndex === index);
    expect(sheet).toHaveLength(expected.length);
    expect(sheet.map(({ length }) => length)).toEqual(expected);
    expect(sheet.reduce((total, cut) => total + cut.length, 0)).toBeCloseTo(
      expected.reduce((total, length) => total + length, 0),
    );

    const available: Rect[] = [root];
    sheet.forEach((cut, step) => {
      const { w, h } = cut.panel;
      const before = { ...cut.origin, width: w, height: h };
      const slot = available.findIndex((rect) => closeRect(rect, before));
      expect(slot).toBeGreaterThanOrEqual(0);
      const [first, second] = cut.result;
      const axis = cut.axis;
      const parallel = axis === "x" ? "width" : "height";
      const cross = axis === "x" ? "height" : "width";
      const other = axis === "x" ? "y" : "x";
      expect(cut.n).toBe(step + 1);
      expect(first.x).toBeCloseTo(before.x);
      expect(first.y).toBeCloseTo(before.y);
      expect(first[parallel]).toBeCloseTo(cut.at);
      expect(first[cross]).toBeCloseTo(cut.length);
      expect(second[other]).toBeCloseTo(before[other]);
      expect(second[cross]).toBeCloseTo(cut.length);
      expect(second[axis] + second[parallel]).toBeCloseTo(
        before[axis] + before[parallel],
      );
      const gap = second[axis] - (first[axis] + first[parallel]);
      expect(gap).toBeGreaterThanOrEqual(-1e-7);
      expect(gap).toBeLessThanOrEqual(0.3 + 1e-7);
      available.splice(slot, 1, first, second);
    });
    const positive = available.filter(
      ({ width, height }) => width > 1e-7 && height > 1e-7,
    );
    expect(positive).toHaveLength(leaves.length);
    for (const leaf of leaves)
      expect(positive.some((part) => closeRect(part, leaf))).toBe(true);
  });
});

it("mantiene dentro del tablero el corte de un sobrante más estrecho que el disco", () => {
  const root: CutNode = {
    type: "structure",
    orientation: "V",
    x: 0,
    y: 0,
    width: 10.2,
    height: 10,
    children: [
      { type: "leftover", waste: true, x: -0.1, y: 0, width: 0, height: 10 },
      {
        type: "item",
        panelId: "panel",
        rotated: true,
        x: 0.2,
        y: 0,
        width: 10,
        height: 10,
      },
    ],
  };
  const [cut] = getCuts({
    sheets: [{ stockId: "stock", root, panels: [], offcuts: [] }],
    unplaced: [],
  });
  expect(cut.at).toBe(0);
  expect(cut.result).toEqual([
    { x: 0, y: 0, width: 0, height: 10 },
    { x: 0.2, y: 0, width: 10, height: 10 },
  ]);
  expect(cut.offcut).toBeUndefined();
});
