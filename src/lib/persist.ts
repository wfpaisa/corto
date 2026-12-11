import { t } from "./i18n/index.svelte";
import { createProject, normalizeProject, type Project } from "./model";

export const PROJECT_KEY = "corto:project";
export const BACKUP_KEY = "corto:backup";

export function loadProject(storage: Storage): Project {
  const saved = storage.getItem(PROJECT_KEY);
  return saved === null ? createProject() : parseProjectJson(saved);
}

export function scheduleAutosave(
  project: Project,
  save: (project: Project) => void,
) {
  const timer = setTimeout(save, 300, project);
  return () => clearTimeout(timer);
}

function parseProjectJson(text: string): Project {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    throw new Error(t("file.badJson"));
  }
  return normalizeProject(value);
}

export function downloadProject(project: Project): void {
  const file = new Blob([JSON.stringify(project, null, 2)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  const name = Array.from(project.name.trim(), (character) =>
    character.charCodeAt(0) < 32 || '<>:"/\\|?*'.includes(character)
      ? "-"
      : character,
  ).join("");
  link.download = `${name || createProject().name}.corto.json`;
  link.href = url;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1_000);
}

export async function importProjectFile(file: File): Promise<Project> {
  return parseProjectJson(await file.text());
}
