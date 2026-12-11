import { getCuts, type Cut } from "./cuts";
import { edgeUsage, type EdgeUsage } from "./edges";
import type { Project } from "./model";
import type { Layout } from "./solver/adapter";

interface BoardGroup {
  length: number;
  width: number;
  count: number;
}

interface Totals {
  boardArea: number;
  panelArea: number;
  offcutArea: number;
  cutCount: number;
  cutLength: number;
  panelCount: number;
  offcutCount: number;
  unplacedCount: number;
}

const zero = (): Totals => ({
  boardArea: 0,
  panelArea: 0,
  offcutArea: 0,
  cutCount: 0,
  cutLength: 0,
  panelCount: 0,
  offcutCount: 0,
  unplacedCount: 0,
});

function summarize(totals: Totals, boards: BoardGroup[], edging: EdgeUsage[]) {
  const percent = (area: number) =>
    totals.boardArea ? (area / totals.boardArea) * 100 : 0;
  return {
    ...totals,
    boards,
    edging,
    panelPercent: percent(totals.panelArea),
    offcutPercent: percent(totals.offcutArea),
  };
}

export type ResultStats = ReturnType<typeof summarize>;

export function layoutStats(
  project: Project,
  layout: Layout,
  cuts = getCuts(layout),
) {
  const total = zero();
  const groups = new Map<string, BoardGroup>();
  const stock = new Map(project.stock.map((row) => [row.id, row]));
  const bySheet: Cut[][] = layout.sheets.map(() => []);
  for (const cut of cuts) bySheet[cut.sheetIndex].push(cut);
  const factor = 10 ** project.settings.decimals;
  const rounded = (value: number) => Math.round(value * factor) / factor;

  const sheets = layout.sheets.map((sheet, index) => {
    const counts = zero();
    const board = stock.get(sheet.stockId);
    const length = board ? rounded(board.length) : sheet.root.width;
    const width = board ? rounded(board.width) : sheet.root.height;
    const key = JSON.stringify([length, width]);
    const group = groups.get(key) ?? { length, width, count: 0 };
    group.count++;
    groups.set(key, group);
    counts.boardArea = length * width;
    counts.panelCount = sheet.panels.length;
    counts.cutCount = bySheet[index].length;
    counts.cutLength = bySheet[index].reduce((sum, cut) => sum + cut.length, 0);
    for (const piece of sheet.panels) {
      counts.panelArea += piece.width * piece.height;
    }
    for (const offcut of sheet.offcuts) {
      const shorterSide = Math.min(offcut.width, offcut.height);
      if (shorterSide <= 0) continue;
      counts.offcutArea += offcut.width * offcut.height;
      if (shorterSide >= project.settings.minOffcut) counts.offcutCount++;
    }

    for (const key of Object.keys(total) as (keyof Totals)[])
      total[key] += counts[key];
    return summarize(
      counts,
      [{ length, width, count: 1 }],
      edgeUsage(project, { sheets: [sheet], unplaced: [] }),
    );
  });

  total.unplacedCount = layout.unplaced.reduce(
    (sum, row) => sum + row.count,
    0,
  );
  return {
    total: summarize(total, [...groups.values()], edgeUsage(project, layout)),
    sheets,
  };
}
