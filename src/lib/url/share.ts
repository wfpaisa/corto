import { t } from "../i18n/index.svelte";
import type { Project } from "../model";
import { parseReadable, toReadable } from "./readable";

export function projectBase(): string {
  return location.origin + location.pathname;
}

export function readableLink(project: Project): string {
  if ([...project.panels, ...project.stock].some((row) => row.cellText)) {
    throw new Error(t("share.fixCells"));
  }
  const hash = toReadable(project);
  parseReadable(hash);
  return projectBase() + hash;
}
