import { describe, expect, it } from "vitest";
import {
  createBand,
  cuttingDimensions,
  edgeUsage,
  viewSides,
} from "./edges";
import { createProject, type Panel } from "./model";
import { parseReadable, toReadable } from "./url/readable";

const panel = (edges: Partial<Panel["edges"]>): Panel => ({
  id: "p",
  length: 60,
  width: 40,
  qty: 2,
  material: "",
  label: "",
  grain: "none",
  enabled: true,
  edges: { top: null, left: null, bottom: null, right: null, ...edges },
});

describe("cantos", () => {
  const thickness = new Map([
    ["a", 1],
    ["b", 2],
  ]);

  it("resta el grosor: superior e inferior a la longitud, laterales a la anchura", () => {
    const piece = panel({ top: "a", bottom: "b", left: "a" });
    expect(cuttingDimensions(piece, false, thickness)).toEqual({
      length: 60,
      width: 40,
    });
    expect(cuttingDimensions(piece, true, thickness)).toEqual({
      length: 57,
      width: 39,
    });
  });

  it("detecta piezas que quedan sin medida al restar", () => {
    const tiny = { ...panel({ left: "b", right: "b" }), width: 4 };
    expect(cuttingDimensions(tiny, true, thickness).width).toBe(0);
  });

  it("suma metros de canto con sobrante por extremo", () => {
    const project = createProject();
    project.options.edging = true;
    project.settings.edgeOverhang = 2;
    project.edgeBands = [{ id: "a", name: "PVC", thickness: 1, color: 0 }];
    project.panels = [panel({ top: "a", left: "a" })];
    const sheet = {
      stockId: "s",
      panels: [
        { x: 0, y: 0, width: 60, height: 40, panelId: "p", rotated: false },
        { x: 0, y: 40, width: 60, height: 40, panelId: "p", rotated: false },
      ],
      offcuts: [],
      root: {
        type: "leftover" as const,
        x: 0,
        y: 0,
        width: 60,
        height: 80,
        waste: false,
      },
    };
    const [usage] = edgeUsage(project, { sheets: [sheet], unplaced: [] });
    // Superior recorre la anchura (40) e izquierdo la longitud (60), por 2 piezas.
    expect(usage).toMatchObject({ length: 200, pieces: 4, total: 216 });
  });

  it("asigna el color menos usado al crear un canto", () => {
    const bands = [
      { id: "a", name: "A", thickness: 0, color: 0 },
      { id: "b", name: "B", thickness: 0, color: 1 },
    ];
    expect(createBand(bands, "C", 1).color).toBe(2);
  });

  it("orienta los lados según cómo se ve la pieza", () => {
    expect(viewSides(false).top).toBe("top");
    expect(viewSides(true)).toEqual({
      top: "left",
      left: "bottom",
      bottom: "right",
      right: "top",
    });
  });

  it("lleva los ajustes de canto en el enlace legible", () => {
    const project = parseReadable(
      "#p=60x40x1~c=1,0,0,0&cb=PVC:1&ce=1&cs=2&um=1000",
    );
    expect(project.settings).toMatchObject({
      edgeDeduct: true,
      edgeOverhang: 2,
      unitsPerMeter: 1000,
    });
    const again = parseReadable(toReadable(project));
    expect(again.settings).toMatchObject(project.settings);
  });
});
