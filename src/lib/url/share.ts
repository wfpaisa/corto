import type { Project } from "../model";
import { parseReadable, toReadable } from "./readable";

export function projectBase(): string {
  return location.origin + location.pathname;
}

export function readableLink(project: Project): string {
  if ([...project.panels, ...project.stock].some((row) => row.cellText)) {
    throw new Error(
      "Corrige las celdas marcadas antes de copiar el enlace legible.",
    );
  }
  const hash = toReadable(project);
  parseReadable(hash);
  return projectBase() + hash;
}
