import type { Rect } from "./solver/adapter";

export const SHEET_PADDING_PX = 12;
export const SHEET_GUTTER_PX = 46;

type Point = Pick<Rect, "x" | "y">;
type Size = Pick<Rect, "width" | "height">;
type LabelKind = "width" | "height" | "name";

interface LabelPlacement {
  kind: LabelKind;
  text: string;
  vertical: boolean;
  center: Point;
  box: Rect;
}

export function centeredBox(center: Point, size: Size): Rect {
  return {
    x: center.x - size.width / 2,
    y: center.y - size.height / 2,
    ...size,
  };
}

function overlap(a: Rect, b: Rect) {
  return (
    Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)) *
    Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y))
  );
}

function contains(outer: Rect, inner: Rect, tolerance: number) {
  return (
    inner.x >= outer.x - tolerance &&
    inner.y >= outer.y - tolerance &&
    inner.x + inner.width <= outer.x + outer.width + tolerance &&
    inner.y + inner.height <= outer.y + outer.height + tolerance
  );
}

export function placeRectLabels(
  rect: Rect,
  texts: Partial<Record<LabelKind, string>>,
  measure: (text: string, bold: boolean) => Size,
  inset: number,
) {
  const inner = {
    x: rect.x + inset,
    y: rect.y + inset,
    width: rect.width - 2 * inset,
    height: rect.height - 2 * inset,
  };
  // Al centrar una cota junto a un borde, el redondeo puede desplazar su caja.
  const tolerance = inset * 1e-6;
  const placements: LabelPlacement[] = [];
  const middle = { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };

  function candidate(
    kind: LabelKind,
    text: string,
    size: Size,
    vertical: boolean,
  ) {
    const bounds = vertical ? { width: size.height, height: size.width } : size;
    const center = { ...middle };
    if (kind === "width") center.y = inner.y + bounds.height / 2;
    if (kind === "height") center.x = inner.x + bounds.width / 2;
    return { kind, text, vertical, center, box: centeredBox(center, bounds) };
  }

  for (const kind of ["width", "height", "name"] as const) {
    const text = texts[kind];
    if (!text) continue;
    const size = measure(text, kind === "name");
    const preferred = kind === "height";
    const placement = [preferred, !preferred]
      .map((vertical) => candidate(kind, text, size, vertical))
      .find(
        ({ box }) =>
          contains(inner, box, tolerance) &&
          placements.every((label) => !overlap(box, label.box)),
      );
    if (placement) placements.push(placement);
  }
  return placements;
}

export function placeCutBadge(
  start: Point,
  length: number,
  vertical: boolean,
  size: Size,
  occupied: readonly Rect[],
) {
  const candidates = [0.25, 0.5, 0.75].map((fraction) => {
    const offset = length * fraction;
    const center = {
      x: start.x + (vertical ? 0 : offset),
      y: start.y + (vertical ? offset : 0),
    };
    const box = centeredBox(center, size);
    const area = occupied.reduce((sum, other) => sum + overlap(box, other), 0);
    return { center, box, area };
  });
  const { center, box } = candidates.reduce((best, candidate) =>
    candidate.area < best.area ? candidate : best,
  );
  return { center, box };
}
