import type { Project, Stock } from "./model";

export function convertUnits(
  project: Project,
  factor: number,
  { rows }: { rows: boolean },
): Project {
  const scale = (value: number) => Number((value * factor).toPrecision(15));
  const { settings, options } = project;
  const { top, right, bottom, left } = settings.trim;
  function convert<T extends Stock>(row: T): T {
    const next = { ...row, length: scale(row.length), width: scale(row.width) };
    if (row.cellText) {
      next.cellText = { ...row.cellText };
      delete next.cellText.length;
      delete next.cellText.width;
      if (next.cellText.qty === undefined) delete next.cellText;
    }
    return next;
  }
  return {
    ...project,
    options: { ...options, kerf: scale(options.kerf) },
    settings: {
      ...settings,
      minOffcut: scale(settings.minOffcut),
      edgeOverhang: scale(settings.edgeOverhang),
      trim: {
        top: scale(top),
        right: scale(right),
        bottom: scale(bottom),
        left: scale(left),
      },
    },
    edgeBands: project.edgeBands.map((b) => ({
      ...b,
      thickness: scale(b.thickness),
    })),
    panels: rows ? project.panels.map(convert) : project.panels,
    stock: rows ? project.stock.map(convert) : project.stock,
  };
}
