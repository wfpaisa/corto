import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { getCuts } from "../cuts";
import type { Panel, Project, Stock } from "../model";
import { cutLength, fromSolverSolution, toSolverGroups } from "./adapter";
import type { Layout, SolverGroup } from "./adapter";
import { initSync, Solver } from "./pkg/corto_solver.js";
import { validate } from "./validate";

beforeAll(() => {
  const bytes = readFileSync(
    new URL("./pkg/corto_solver_bg.wasm", import.meta.url),
  );
  initSync({ module: new Uint8Array(bytes) });
});

function board(
  id: string,
  length: number,
  width: number,
  qty: number,
  material = "",
): Stock {
  return {
    id,
    length,
    width,
    qty,
    material,
    label: "",
    grain: "none",
    enabled: true,
  };
}

function piece(
  id: string,
  length: number,
  width: number,
  qty: number,
  material = "",
): Panel {
  return {
    ...board(id, length, width, qty, material),
    edges: { top: null, right: null, bottom: null, left: null },
  };
}

function project(panels: Panel[], stock: Stock[]): Project {
  return {
    v: 1,
    name: "Ejemplo",
    panels,
    stock,
    edgeBands: [],
    options: {
      kerf: 0.3,
      materials: false,
      grain: false,
      edging: false,
      labels: false,
    },
    settings: {
      decimals: 1,
      dimOrder: "LxW",
      priority: "waste",
      maxStages: null,
      minOffcut: 1,
      trim: { left: 0, right: 0, top: 0, bottom: 0 },
      timeLimitSec: 8,
      edgeDeduct: false,
      edgeOverhang: 0,
      unitsPerMeter: 100,
    },
  };
}

function open(group: SolverGroup, maxRRIterations?: number) {
  return new Solver(
    JSON.stringify(group.instance),
    JSON.stringify({ ...group.config, maxRRIterations }),
  );
}

function solveExample(input: Project, randomSeed?: number): Layout {
  const layouts = toSolverGroups(input, randomSeed).map((group) => {
    using solver = open(group, 150);
    let progress = solver.step(20);
    while (!progress.done) progress = solver.step(20);
    return fromSolverSolution(group, solver.best());
  });
  return {
    sheets: layouts.flatMap((layout) => layout.sheets),
    unplaced: layouts.flatMap((layout) => layout.unplaced),
  };
}

describe("solver WASM", () => {
  it("coloca las 20 piezas del ejemplo en dos tableros en menos de tres segundos", () => {
    const input = project(
      [
        piece("a", 30, 20, 4),
        piece("b", 10, 30, 3),
        piece("c", 50, 80, 3),
        piece("d", 40, 10, 10),
      ],
      [board("stock", 120, 140, 4)],
    );
    const [group] = toSolverGroups(input, 42);
    const start = performance.now();
    using solver = open(group);
    let layout = fromSolverSolution(group, solver.best());
    let iterations = 0;
    while (
      (layout.unplaced.length || layout.sheets.length !== 2) &&
      performance.now() - start < 3_000
    ) {
      const progress = solver.step(10);
      expect(progress.iterations).toBeGreaterThan(iterations);
      iterations = progress.iterations;
      if (progress.improved) layout = fromSolverSolution(group, solver.best());
      if (progress.done) break;
    }
    expect(performance.now() - start).toBeLessThan(3_000);
    expect(layout.sheets).toHaveLength(2);
    expect(layout.sheets.flatMap((sheet) => sheet.panels)).toHaveLength(20);
    expect(layout.unplaced).toEqual([]);
    expect(validate(input, layout)).toEqual({ valid: true, errors: [] });
  });

  it.each(["waste", "stages"] as const)(
    "usa dos tableros con hasta 30 cortes en ocho segundos con prioridad %s",
    (priority) => {
      const input = project(
        [
          { ...piece("a", 30, 20, 4), grain: "length" },
          piece("b", 10, 30, 3),
          piece("c", 50, 80, 3),
          piece("d", 40, 10, 10),
        ],
        [{ ...board("stock", 120, 140, 4), grain: "length" }],
      );
      input.options.grain = true;
      input.settings.priority = priority;
      const [group] = toSolverGroups(input, 42);
      const start = performance.now();
      using solver = open(group);
      let best = fromSolverSolution(group);
      while (performance.now() - start < 8_000) {
        const progress = solver.step(
          Math.min(20, 8_000 - (performance.now() - start)),
        );
        if (progress.improved) best = fromSolverSolution(group, solver.best());
        if (
          !best.unplaced.length &&
          best.sheets.length === 2 &&
          getCuts(best).length <= 30
        )
          break;
        if (progress.done) break;
      }
      expect(performance.now() - start).toBeLessThan(8_000);
      expect(best.unplaced).toEqual([]);
      expect(best.sheets).toHaveLength(2);
      expect(getCuts(best).length).toBeLessThanOrEqual(30);
      expect(validate(input, best)).toEqual({ valid: true, errors: [] });
    },
    9_000,
  );

  it("mantiene la veta fija aunque el giro permitiría colocar una pieza", () => {
    const input = project(
      [{ ...piece("a", 30, 10, 2), grain: "length" }],
      [{ ...board("stock", 30, 35, 1), grain: "length" }],
    );
    input.options.grain = true;
    expect(toSolverGroups(input)[0].instance.Items[0].Rotation).toBe("Fixed");

    const layout = solveExample(input, 7);
    expect(layout.unplaced).toEqual([]);
    expect(layout.sheets[0].panels.every((panel) => !panel.rotated)).toBe(true);
    expect(validate(input, layout)).toEqual({ valid: true, errors: [] });

    input.stock[0].length = 12;
    input.stock[0].width = 30;
    expect(solveExample(input, 7).unplaced).toEqual([
      { panelId: "a", count: 2 },
    ]);
  });

  it("respeta vetas de ambos ejes y tableros sin veta dentro de un mismo material", () => {
    const input = project(
      [{ ...piece("a", 30, 10, 3), grain: "length" }],
      [
        { ...board("length", 30, 10, 1), grain: "length" },
        { ...board("width", 10, 30, 1), grain: "width" },
        board("free", 10, 30, 1),
      ],
    );
    input.options.grain = true;

    const layout = solveExample(input, 7);
    expect(layout.unplaced).toEqual([]);
    expect(
      Object.fromEntries(
        layout.sheets.map((sheet) => [sheet.stockId, sheet.panels[0].rotated]),
      ),
    ).toEqual({ length: false, width: true, free: true });
    expect(validate(input, layout)).toEqual({ valid: true, errors: [] });

    input.stock = [input.stock[1]];
    input.panels[0].qty = 1;
    const [group] = toSolverGroups(input);
    expect(group.instance.Items[0]).toMatchObject({
      Length: 303,
      Height: 103,
      Rotation: "Fixed",
    });
    expect(solveExample(input, 7).sheets[0].panels[0].rotated).toBe(true);
  });

  it("normaliza dos tableros del mismo material con vetas distintas y recupera el árbol", () => {
    const input = project(
      [{ ...piece("a", 30, 10, 2, "MDF"), grain: "length" }],
      [
        { ...board("length", 35, 19, 1, "MDF"), grain: "length" },
        { ...board("width", 17, 50, 1, "MDF"), grain: "width" },
      ],
    );
    input.options.grain = true;
    input.options.materials = true;
    input.settings.trim = { left: 2, right: 3, top: 4, bottom: 5 };

    const [group] = toSolverGroups(input, 7);
    expect(group.instance.Items[0]).toMatchObject({
      Length: 303,
      Height: 103,
      Rotation: "Fixed",
    });
    expect(group.instance.Objects[1]).toMatchObject({
      Length: 413,
      Height: 123,
    });

    const layout = solveExample(input, 7);
    expect(layout.unplaced).toEqual([]);
    expect(layout.sheets).toHaveLength(2);
    const turned = layout.sheets.find((sheet) => sheet.stockId === "width");
    expect(turned?.root).toMatchObject({
      type: "structure",
      x: 2,
      y: 4,
      width: 12,
      height: 41,
    });
    expect(turned?.panels[0]).toMatchObject({
      width: 10,
      height: 30,
      rotated: true,
    });
    expect(turned?.offcuts.length).toBeGreaterThan(0);
    expect(validate(input, layout)).toEqual({ valid: true, errors: [] });
  });

  it("informa las piezas no colocadas cuando el stock es insuficiente o inexistente", () => {
    const input = project([piece("a", 10, 10, 3)], [board("stock", 10, 10, 1)]);
    // Sin semilla explícita se usa la fuente aleatoria de WebAssembly.
    const layout = solveExample(input);
    expect(layout.unplaced).toEqual([{ panelId: "a", count: 2 }]);
    expect(layout.sheets).toHaveLength(1);
    expect(validate(input, layout)).toEqual({ valid: true, errors: [] });

    input.stock = [];
    const empty = solveExample(input, 7);
    expect(empty).toEqual({
      sheets: [],
      unplaced: [{ panelId: "a", count: 3 }],
    });
    expect(validate(input, empty)).toEqual({ valid: true, errors: [] });
  });

  it("separa los materiales y evita usar el stock de otro grupo", () => {
    const input = project(
      [piece("a", 10, 10, 1, "MDF"), piece("b", 10, 10, 1, "Pino")],
      [board("mdf", 10, 10, 2, "MDF"), board("pino", 10, 10, 1, "Pino")],
    );
    input.options.materials = true;
    expect(toSolverGroups(input)).toHaveLength(2);
    const layout = solveExample(input, 7);
    expect(
      layout.sheets.map((sheet) => [sheet.stockId, sheet.panels[0].panelId]),
    ).toEqual([
      ["mdf", "a"],
      ["pino", "b"],
    ]);
    expect(validate(input, layout)).toEqual({ valid: true, errors: [] });

    input.stock.pop();
    expect(solveExample(input, 7).unplaced).toEqual([
      { panelId: "b", count: 1 },
    ]);
    input.options.materials = false;
    expect(solveExample(input, 7).unplaced).toEqual([]);
  });

  it("aplica saneado, conserva el corte y comprueba la separación por kerf", () => {
    const input = project(
      [piece("a", 10, 10, 2)],
      [board("stock", 22.3, 13, 1)],
    );
    input.settings.trim = { left: 1, right: 1, top: 1, bottom: 2 };
    input.settings.priority = "stages";
    expect(toSolverGroups(input)[0].config.maxStages).toBe(3);
    input.settings.maxStages = 1;
    expect(toSolverGroups(input)[0].config.maxStages).toBe(1);

    const layout = solveExample(input, 7);
    const panels = [...layout.sheets[0].panels].sort((a, b) => a.x - b.x);
    expect(
      panels.map((panel) => [panel.x, panel.y, panel.width, panel.height]),
    ).toEqual([
      [1, 1, 10, 10],
      [11.3, 1, 10, 10],
    ]);
    expect(cutLength(layout)).toBe(10);
    expect(validate(input, layout)).toEqual({ valid: true, errors: [] });
    panels[1].x = 11.2;
    expect(validate(input, layout).errors).toContain(
      "Tablero 1: hay solapes o falta espacio para el grosor del disco.",
    );
  });
});
