import type { Cut } from "./cuts";
import type { Rect } from "./solver/adapter";

type Orientation = "horizontal" | "vertical";
export type ViewPreference = "auto" | Orientation;

export function resolveOrientation(
  preference: ViewPreference,
  width: number,
  height: number,
): Orientation {
  if (preference !== "auto") return preference;
  return width >= height ? "horizontal" : "vertical";
}

export function boardView(
  length: number,
  width: number,
  orientation: Orientation,
) {
  const transpose =
    orientation === "horizontal" ? length < width : length > width;
  return {
    transpose,
    width: transpose ? width : length,
    height: transpose ? length : width,
  };
}

export function viewRect<T extends Rect>(rect: T, transpose: boolean): T {
  if (!transpose) return rect;
  return {
    ...rect,
    x: rect.y,
    y: rect.x,
    width: rect.height,
    height: rect.width,
  };
}

export function viewCut(cut: Cut, transpose: boolean): Cut {
  if (!transpose) return cut;
  return {
    ...cut,
    origin: { x: cut.origin.y, y: cut.origin.x },
    panel: { w: cut.panel.h, h: cut.panel.w },
    axis: cut.axis === "x" ? "y" : "x",
    result: [viewRect(cut.result[0], true), viewRect(cut.result[1], true)],
    ...(cut.offcut && { offcut: viewRect(cut.offcut, true) }),
  };
}
