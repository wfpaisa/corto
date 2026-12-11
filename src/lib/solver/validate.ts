import { cuttingDimensions, edgeThickness } from "../edges";
import type { Project } from "../model";
import { activeRows, geometryFor, grainRotation } from "./adapter";
import type { Layout, Rect } from "./adapter";

export function validate(
  project: Project,
  layout: Layout,
): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  const { factor, scale, trim, kerf } = geometryFor(project);
  const panels = new Map(
    activeRows(project.panels).map((panel) => [panel.id, panel]),
  );
  const stock = new Map(
    activeRows(project.stock).map((sheet) => [sheet.id, sheet]),
  );
  const demand = new Map([...panels].map(([id, panel]) => [id, panel.qty]));
  const supply = new Map([...stock].map(([id, sheet]) => [id, sheet.qty]));
  const gap = kerf / factor;
  const thickness = edgeThickness(project);

  for (const [index, sheet] of layout.sheets.entries()) {
    const board = stock.get(sheet.stockId);
    const name = `Tablero ${index + 1}`;
    if (!board) {
      errors.push(`${name}: el tipo de tablero no está disponible.`);
      continue;
    }
    const available = (supply.get(board.id) ?? 0) - 1;
    supply.set(board.id, available);
    if (available < 0) errors.push(`${name}: se superó la cantidad en stock.`);

    const right = (scale(board.length) - trim.right) / factor;
    const bottom = (scale(board.width) - trim.bottom) / factor;
    const epsilon = Number.EPSILON * 8 * Math.max(1, right, bottom);
    const rects: Rect[] = [...sheet.panels, ...sheet.offcuts];

    for (const panel of sheet.panels) {
      const original = panels.get(panel.panelId);
      if (!original) {
        errors.push(
          `${name}: la pieza ${panel.panelId} no está habilitada o no existe.`,
        );
        continue;
      }
      demand.set(original.id, (demand.get(original.id) ?? 0) - 1);
      if (project.options.materials && original.material !== board.material) {
        errors.push(
          `${name}: el material de la pieza ${original.id} no coincide.`,
        );
      }
      const required = grainRotation(original, board, project.options.grain);
      if (required !== null && required !== panel.rotated) {
        errors.push(`${name}: la pieza ${original.id} no respeta la veta.`);
      }
      const size = cuttingDimensions(
        original,
        project.settings.edgeDeduct,
        thickness,
      );
      if (size.length <= 0 || size.width <= 0) {
        errors.push(
          `${name}: la pieza ${original.id} queda sin longitud o anchura de corte.`,
        );
        continue;
      }
      const length = scale(size.length) / factor;
      const width = scale(size.width) / factor;
      if (
        Math.abs(panel.width - (panel.rotated ? width : length)) > epsilon ||
        Math.abs(panel.height - (panel.rotated ? length : width)) > epsilon
      ) {
        errors.push(
          `${name}: las dimensiones de la pieza ${original.id} no coinciden.`,
        );
      }
    }

    for (const rect of rects) {
      if (
        ![rect.x, rect.y, rect.width, rect.height].every(Number.isFinite) ||
        rect.width <= 0 ||
        rect.height <= 0 ||
        rect.x < trim.left / factor - epsilon ||
        rect.y < trim.top / factor - epsilon ||
        rect.x + rect.width > right + epsilon ||
        rect.y + rect.height > bottom + epsilon
      ) {
        errors.push(
          `${name}: hay un rectángulo fuera del área útil o con dimensiones inválidas.`,
        );
      }
    }

    rects.sort((a, b) => a.x - b.x);
    for (const [i, rect] of rects.entries()) {
      const endX = rect.x + rect.width + gap;
      for (
        let j = i + 1;
        j < rects.length && rects[j].x < endX - epsilon;
        j++
      ) {
        const other = rects[j];
        if (
          rect.y < other.y + other.height + gap - epsilon &&
          other.y < rect.y + rect.height + gap - epsilon
        ) {
          errors.push(
            `${name}: hay solapes o falta espacio para el grosor del disco.`,
          );
        }
      }
    }
  }

  const reported = new Set<string>();
  for (const { panelId, count } of layout.unplaced) {
    if (
      !panels.has(panelId) ||
      reported.has(panelId) ||
      !Number.isSafeInteger(count) ||
      count < 1
    ) {
      errors.push(
        `La cantidad sin colocar de la pieza ${panelId} no es válida.`,
      );
      continue;
    }
    reported.add(panelId);
    demand.set(panelId, (demand.get(panelId) ?? 0) - count);
  }

  for (const [id, remaining] of demand) {
    if (remaining !== 0)
      errors.push(
        `La cantidad de la pieza ${id} no coincide con la solicitada.`,
      );
  }

  return { valid: errors.length === 0, errors };
}
