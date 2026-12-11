import type {
  CutNode,
  Layout,
  Offcut,
  Rect,
  SheetLayout,
} from "./solver/adapter";
import { t } from "./i18n/index.svelte";

export interface Cut {
  n: number;
  sheetIndex: number;
  panel: { w: number; h: number };
  axis: "x" | "y";
  at: number;
  length: number;
  result: [Rect, Rect];
  offcut?: Offcut;
  origin: { x: number; y: number };
}

export function cutDescription(cut: Cut, format: (value: number) => string) {
  return t(cut.axis === "x" ? "cut.across" : "cut.along", {
    at: format(cut.at),
  });
}

export function sheetCuts(sheet: SheetLayout, sheetIndex: number): Cut[] {
  const cuts: Cut[] = [];
  const stage: CutNode[] = [sheet.root];

  // La cola conserva el orden de etapas incluso cuando una rama acaba antes.
  for (let i = 0; i < stage.length; i++) {
    const node = stage[i];
    if (node.type !== "structure") continue;
    const { x, y, width, height, orientation, children } = node;
    const vertical = orientation === "V";
    const axis = vertical ? "x" : "y";
    const extent = vertical ? "width" : "height";
    const length = vertical ? height : width;
    let remainder = { x, y, width, height };

    for (let j = 0; j < children.length - 1; j++) {
      const child = children[j];
      const next = children[j + 1];
      const start = remainder[axis];
      const end = start + remainder[extent];
      // Un sobrante más estrecho que el disco puede tener tamaño físico cero.
      const boundary = Math.min(
        end,
        Math.max(start, child[axis] + child[extent]),
      );
      const secondStart = Math.min(end, Math.max(boundary, next[axis]));
      const first = { ...remainder, [extent]: boundary - start };
      const second = {
        ...remainder,
        [axis]: secondStart,
        [extent]: end - secondStart,
      };
      const leftover = [
        child,
        j === children.length - 2 ? next : undefined,
      ].find(
        (part) =>
          part?.type === "leftover" && part.width > 0 && part.height > 0,
      );
      cuts.push({
        n: cuts.length + 1,
        sheetIndex,
        panel: { w: remainder.width, h: remainder.height },
        axis,
        at: boundary - start,
        length,
        result: [first, second],
        offcut: leftover?.type === "leftover" ? leftover : undefined,
        origin: { x: remainder.x, y: remainder.y },
      });
      remainder = second;
    }
    for (const child of children) stage.push(child);
  }
  return cuts;
}

export function getCuts(layout: Layout): Cut[] {
  return layout.sheets.flatMap(sheetCuts);
}
