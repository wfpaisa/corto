import { describe, expect, it } from "vitest";
import { cutDescription, type Cut } from "./cuts";
import { placeRectLabels } from "./labels";
import {
  boardView,
  resolveOrientation,
  viewCut,
  viewRect,
} from "./viewTransform";

const cut: Cut = {
  n: 3,
  sheetIndex: 1,
  origin: { x: 12, y: 8 },
  panel: { w: 100, h: 60 },
  axis: "x",
  at: 20,
  length: 60,
  result: [
    { x: 12, y: 8, width: 20, height: 60 },
    { x: 32.3, y: 8, width: 79.7, height: 60 },
  ],
  offcut: { x: 32.3, y: 8, width: 79.7, height: 60, waste: false },
};

describe("orientación del plano", () => {
  it("usa el área disponible en automática y respeta la preferencia explícita", () => {
    expect(resolveOrientation("auto", 640, 612)).toBe("horizontal");
    expect(resolveOrientation("auto", 364, 620)).toBe("vertical");
    expect(resolveOrientation("auto", 390, 390)).toBe("horizontal");
    expect(resolveOrientation("vertical", 640, 612)).toBe("vertical");
    expect(resolveOrientation("horizontal", 364, 620)).toBe("horizontal");
  });

  it("coloca el lado mayor en el eje elegido y conserva el eje de un cuadrado", () => {
    expect(boardView(120, 140, "horizontal")).toEqual({
      width: 140,
      height: 120,
      transpose: true,
    });
    expect(boardView(140, 120, "vertical")).toEqual({
      width: 120,
      height: 140,
      transpose: true,
    });
    expect(boardView(120, 140, "vertical").transpose).toBe(false);
    expect(boardView(140, 120, "horizontal").transpose).toBe(false);
    expect(boardView(120, 120, "vertical").transpose).toBe(false);
  });

  it("intercambia coordenadas y medidas de una pieza sin cambiar su identidad", () => {
    const piece = {
      x: 12,
      y: 8,
      width: 20,
      height: 60,
      panelId: "puerta",
      rotated: true,
    };
    const transposed = viewRect(piece, true);
    expect(transposed).toEqual({
      x: 8,
      y: 12,
      width: 60,
      height: 20,
      panelId: "puerta",
      rotated: true,
    });
    expect(viewRect(transposed, true)).toEqual(piece);
    expect(viewRect(piece, false)).toBe(piece);
  });

  it("intercambia ejes y rectángulos del corte y conserva su recorrido y distancia", () => {
    const transposed = viewCut(cut, true);
    expect(transposed).toEqual({
      n: 3,
      sheetIndex: 1,
      origin: { x: 8, y: 12 },
      panel: { w: 60, h: 100 },
      axis: "y",
      at: 20,
      length: 60,
      result: [
        { x: 8, y: 12, width: 60, height: 20 },
        { x: 8, y: 32.3, width: 60, height: 79.7 },
      ],
      offcut: { x: 8, y: 32.3, width: 60, height: 79.7, waste: false },
    });
    expect(viewCut(transposed, true)).toStrictEqual(cut);
    expect(viewCut(cut, false)).toBe(cut);
    expect(cutDescription(cut, String)).toBe("Corte a lo ancho a 20");
    expect(cutDescription({ ...cut, axis: "y" }, String)).toBe(
      "Corte a lo largo a 20",
    );
  });

  it("coloca las cotas reales de la pieza en sus nuevos ejes", () => {
    const measure = () => ({ width: 6, height: 2 });
    const original = cut.result[0];
    const labels = (rect: typeof original) =>
      placeRectLabels(
        rect,
        { width: String(rect.width), height: String(rect.height) },
        measure,
        1,
      );
    expect(labels(original)).toMatchObject([
      { text: "20", vertical: false },
      { text: "60", vertical: true },
    ]);
    expect(labels(viewRect(original, true))).toMatchObject([
      { text: "60", vertical: false },
      { text: "20", vertical: true },
    ]);
  });
});
