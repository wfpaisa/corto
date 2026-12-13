import { expect, it } from "vitest";
import { normalizeProject } from "./model";
import { createProjectStore } from "./store.svelte";
import { convertUnits } from "./units";
import { parseReadable } from "./url/readable";
import { kitchenExample } from "./example";

it("usa 3 mm en la unidad del proyecto salvo grosor explícito", () => {
  expect(parseReadable("#um=1000").options.kerf).toBe(3);
  expect(parseReadable("#um=1000&k=0").options.kerf).toBe(0);
  expect(
    normalizeProject({ settings: { unitsPerMeter: 1 } }).options.kerf,
  ).toBe(0.003);
  expect(
    normalizeProject({
      settings: { unitsPerMeter: 1000 },
      options: { kerf: 0.3 },
    }).options.kerf,
  ).toBe(0.3);
});
it("acumula piezas y tableros en orden y conserva el último valor de otras claves", () => {
  const p = parseReadable("#p=10x10x1&p=20x20x2&s=100x100x1");
  expect(p.panels.map((row) => row.qty)).toEqual([1, 2]);
  expect(p.stock).toHaveLength(1);
  const other = parseReadable("#s=10x10x1&um=100&s=20x20x2&um=1000");
  expect(other.stock.map((row) => row.length)).toEqual([10, 20]);
  expect(other.options.kerf).toBe(3);
});
it("convertUnits escala ajustes y cantos sin mutar el original y permite excluir las filas", () => {
  const p = parseReadable("#p=10x20x2&s=90x80x1&t=1,2,3,4&cs=2&cb=PVC:0.1");
  p.settings.minOffcut = 5;
  p.panels[0].cellText = { length: "10", width: "20", qty: "2" };
  const original = structuredClone(p);
  for (const rows of [true, false]) {
    const result = convertUnits(p, 10, { rows });
    expect(result.settings).toMatchObject({
      minOffcut: 50,
      edgeOverhang: 20,
      trim: { top: 10, right: 20, bottom: 30, left: 40 },
    });
    expect(result.options.kerf).toBe(3);
    expect(result.edgeBands[0].thickness).toBe(1);
    expect(result.panels[0].cellText).toEqual(
      rows ? { qty: "2" } : p.panels[0].cellText,
    );
    expect(result.panels[0].length).toBe(rows ? 100 : 10);
    expect(result.stock[0].width).toBe(rows ? 800 : 80);
    expect(p).toEqual(original);
  }
});
it("deshace la conversión completa en un paso", () => {
  const store = createProjectStore();
  const p = parseReadable(kitchenExample);
  store.initialize(p);
  store.updateSettings({ unitsPerMeter: 1000 });
  expect(store.project.panels[0].length).toBe(720);
  store.undo();
  expect(store.project).toEqual(p);
});
