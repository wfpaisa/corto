import { measurementFormat } from "../dimensions";
import { formatNumber, t, tn } from "../i18n/core";
import { cellError, cellValue, pieceColumns } from "../grid/pieces";
import type { Project } from "../model";
import {
  activeRows,
  type Layout,
  geometryFor,
  toSolverGroups,
} from "./adapter";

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
  const materials = new Set(
    activeRows(project.stock).map((row) => row.material),
  );
  const missing = new Map<string, string>();
  const oversized = new Set<string>();
  for (const { panels, instance } of groups) {
    panels.forEach((panel, index) => {
      if (project.options.materials && !materials.has(panel.material)) {
        missing.set(panel.id, panel.material);
        return;
      }
      // El adaptador ya aplicó saneado, canto, precisión, veta y grosor de disco.
      const item = instance.Items[index];
      const fits = instance.Objects.some((board, i) => {
        const rotation = item.Rotation ?? item.RotationByObject?.[i];
        return (
          (rotation !== "Rotated" &&
            item.Length <= board.Length &&
            item.Height <= board.Height) ||
          (rotation !== "Fixed" &&
            item.Height <= board.Length &&
            item.Length <= board.Height)
        );
      });
      if (!fits) oversized.add(panel.id);
    });
  }
  if (!groups.some(({ stock }) => stock.length)) {
    const names = materialNames(missing.values());
    throw new Error([t("preflight.noStock"), names].filter(Boolean).join(" "));
  }
  return { missing, oversized };
}

function materialNames(names: Iterable<string>) {
  return [...new Set(names)]
    .map((name) => "«" + (name || t("missing.none")) + "»")
    .join(", ");
}

export function explainUnplaced(
  project: Project,
  unplaced: Layout["unplaced"],
  issues = validateCalculation(project),
) {
  const count = (entries: Layout["unplaced"]) =>
    entries.reduce((sum, row) => sum + row.count, 0);
  const missing = unplaced.filter((row) => issues.missing.has(row.panelId));
  if (missing.length) {
    const materials = new Set(
      missing.map((row) => issues.missing.get(row.panelId) ?? ""),
    );
    const names = materialNames(materials);
    const n = count(missing);
    return materials.size > 1
      ? t("missing.multiple", { names, n: formatNumber(n) })
      : tn("missing.stock", n, { names });
  }
  const large = unplaced.find((row) => issues.oversized.has(row.panelId));
  const index = project.panels.findIndex((row) => row.id === large?.panelId);
  if (index >= 0) {
    const panel = project.panels[index];
    const format = measurementFormat(project.settings);
    return t("missing.size", {
      name: panel.label || t("adapter.row", { n: index + 1 }),
      size: format.dimensions(panel.length, panel.width).replace("×", " × "),
      material: project.options.materials
        ? t("missing.material", { name: panel.material || t("missing.none") })
        : "",
    });
  }
  return tn("missing.short", count(unplaced));
}
