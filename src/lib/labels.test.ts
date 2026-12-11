import { describe, expect, it } from "vitest";
import { placeCutBadge, placeRectLabels } from "./labels";

const measure = (text: string) => ({ width: text.length * 7, height: 12 });

function widthLabel(width: number, height: number) {
  return placeRectLabels(
    { x: 0, y: 0, width, height },
    { width: "80" },
    measure,
    2,
  );
}

describe("colocación de etiquetas del plano", () => {
  it("muestra la cota de una pieza grande en horizontal", () => {
    expect(widthLabel(80, 50)).toMatchObject([{ text: "80", vertical: false }]);
  });

  it("conserva la cota junto al borde con coordenadas fraccionarias", () => {
    const unit = 120 / 551;
    const labels = placeRectLabels(
      { x: 1, y: 0.1 + 0.2, width: 30, height: 40 },
      { width: "30" },
      () => ({ width: 14 * unit, height: 13.2 * unit }),
      2 * unit,
    );
    expect(labels).toMatchObject([{ text: "30", vertical: false }]);
  });

  it("gira la cota de una pieza alta y angosta", () => {
    expect(widthLabel(17, 50)).toMatchObject([{ text: "80", vertical: true }]);
  });

  it("oculta la cota de una pieza diminuta", () => {
    expect(widthLabel(10, 10)).toEqual([]);
  });

  it("desplaza el número de corte para esquivar una cota", () => {
    const badge = placeCutBadge(
      { x: 0, y: 9 },
      160,
      false,
      { width: 22, height: 18 },
      widthLabel(80, 50).map(({ box }) => box),
    );
    expect(badge.center).toEqual({ x: 80, y: 9 });
  });

  it("elige el menor solape si las tres posiciones están ocupadas", () => {
    const badge = placeCutBadge(
      { x: 40, y: 0 },
      80,
      true,
      { width: 20, height: 16 },
      [
        { x: 36, y: 10, width: 12, height: 16 },
        { x: 36, y: 30, width: 12, height: 16 },
        { x: 36, y: 58, width: 12, height: 4 },
      ],
    );
    expect(badge.center).toEqual({ x: 40, y: 60 });
  });
});
