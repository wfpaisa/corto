import { t } from "../i18n/index.svelte";
import { cellError, cellValue, pieceColumns } from "../grid/pieces";
import type { Project } from "../model";
import { geometryFor, toSolverGroups } from "./adapter";

export function validateCalculation(project: Project) {
  const { scale } = geometryFor(project);
  const invalid = (["panels", "stock"] as const).flatMap((table) => {
    const numericColumns = pieceColumns.filter(({ numeric }) => numeric);
    const entries = project[table];
    const trailing = [...entries]
      .reverse()
      .findIndex(
        (row) =>
          row.label ||
          row.material ||
          row.grain !== "none" ||
          ("edges" in row && Object.values(row.edges).some(Boolean)) ||
          numericColumns.some(({ key }) => String(cellValue(row, key)).trim()),
      );
    const end = trailing === -1 ? 0 : entries.length - trailing;
    const rows = entries.slice(0, end).flatMap((row, index) => {
      if (!row.enabled) return [];
      const fields = numericColumns.filter(({ key }) => {
        if (cellError(cellValue(row, key), key)) return true;
        return (key === "length" || key === "width") && scale(row[key]) === 0;
      });
      return fields.length
        ? [`${index + 1} (${fields.map(({ label }) => t(label)).join(", ")})`]
        : [];
    });
    const title = table === "panels" ? t("grid.panels") : t("grid.stock");
    return rows.length ? [`${title} · ${rows.join("; ")}`] : [];
  });
  if (invalid.length)
    throw new Error(t("preflight.invalid", { rows: invalid.join(". ") }));

  const groups = toSolverGroups(project);
  if (!groups.length) throw new Error(t("preflight.noPanels"));
  if (!groups.some(({ stock }) => stock.length)) {
    throw new Error(t("preflight.noStock"));
  }
}
