import { newId, normalizeProject, type Project } from "./model";

/** Cortes guardados a mano en este navegador, aparte del proyecto abierto. */
export const LIBRARY_KEY = "corto:library";
/** Id del corte guardado del que viene el proyecto abierto. */
export const CURRENT_KEY = "corto:library-current";

export interface SavedProject {
  id: string;
  savedAt: number;
  project: Project;
}

interface LibraryFile {
  corto: "respaldo";
  v: 1;
  projects: SavedProject[];
}

function normalizeEntry(value: unknown): SavedProject | null {
  if (!value || typeof value !== "object") return null;
  const entry = value as Record<string, unknown>;
  try {
    return {
      id: typeof entry.id === "string" && entry.id ? entry.id : newId(),
      savedAt:
        typeof entry.savedAt === "number" && Number.isFinite(entry.savedAt)
          ? entry.savedAt
          : Date.now(),
      project: normalizeProject(entry.project),
    };
  } catch {
    return null;
  }
}

function normalizeEntries(value: unknown): SavedProject[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  return value.flatMap((item) => {
    const entry = normalizeEntry(item);
    if (!entry) return [];
    if (seen.has(entry.id)) entry.id = newId();
    seen.add(entry.id);
    return [entry];
  });
}

export function sortEntries(entries: SavedProject[]): SavedProject[] {
  return [...entries].sort((a, b) => b.savedAt - a.savedAt);
}

export function readLibrary(storage: Storage): SavedProject[] {
  const text = storage.getItem(LIBRARY_KEY);
  if (text === null) return [];
  try {
    return sortEntries(normalizeEntries(JSON.parse(text)));
  } catch {
    return [];
  }
}

/** Lanza si el navegador no tiene espacio. */
export function writeLibrary(storage: Storage, entries: SavedProject[]): void {
  storage.setItem(LIBRARY_KEY, JSON.stringify(entries));
}

/** Guarda `project` en `id` si existe; si no, como un corte nuevo. */
export function upsertEntry(
  entries: SavedProject[],
  project: Project,
  id?: string,
  now = Date.now(),
): { entries: SavedProject[]; entry: SavedProject } {
  const entry = {
    id: id && entries.some((item) => item.id === id) ? id : newId(),
    savedAt: now,
    project,
  };
  return {
    entry,
    entries: sortEntries([
      entry,
      ...entries.filter((item) => item.id !== entry.id),
    ]),
  };
}

export function sameProject(a: Project, b: Project): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

export function libraryBytes(entries: SavedProject[]): number {
  return new Blob([JSON.stringify(entries)]).size;
}

export function exportLibrary(entries: SavedProject[]): string {
  const file: LibraryFile = { corto: "respaldo", v: 1, projects: entries };
  return JSON.stringify(file, null, 2);
}

/**
 * Lee un respaldo completo o un archivo de un solo proyecto. Los cortes con
 * el mismo id se quedan con la versión guardada más reciente.
 */
export function mergeBackup(
  entries: SavedProject[],
  text: string,
): { entries: SavedProject[]; added: number; updated: number } {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    throw new Error("El respaldo no contiene JSON válido.");
  }
  const source = value as Partial<LibraryFile> | null;
  const incoming =
    source && source.corto === "respaldo"
      ? normalizeEntries(source.projects)
      : [
          {
            id: newId(),
            savedAt: Date.now(),
            project: normalizeProject(value),
          },
        ];
  if (!incoming.length)
    throw new Error("El respaldo no tiene cortes que se puedan leer.");

  const byId = new Map(entries.map((entry) => [entry.id, entry]));
  let added = 0;
  let updated = 0;
  for (const entry of incoming) {
    const existing = byId.get(entry.id);
    if (!existing) added++;
    else if (existing.savedAt < entry.savedAt) updated++;
    else continue;
    byId.set(entry.id, entry);
  }
  return { entries: sortEntries([...byId.values()]), added, updated };
}
