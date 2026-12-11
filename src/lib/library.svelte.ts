import {
  CURRENT_KEY,
  readLibrary,
  sameProject,
  upsertEntry,
  writeLibrary,
  type SavedProject,
} from "./library";
import type { Project } from "./model";
import { store } from "./store.svelte";

function storage(): Storage | undefined {
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}

function readCurrent(): string | null {
  try {
    return storage()?.getItem(CURRENT_KEY) ?? null;
  } catch {
    return null;
  }
}

let entries = $state.raw<SavedProject[]>(
  (() => {
    const local = storage();
    try {
      return local ? readLibrary(local) : [];
    } catch {
      return [];
    }
  })(),
);
let currentId = $state<string | null>(readCurrent());

const spaceError =
  "No se pudo guardar: el navegador no tiene espacio o no permite guardar datos.";

function persist(next: SavedProject[]) {
  const local = storage();
  if (!local) throw new Error(spaceError);
  try {
    writeLibrary(local, next);
  } catch {
    throw new Error(spaceError);
  }
  entries = next;
}

function setCurrent(id: string | null) {
  currentId = id;
  try {
    if (id) storage()?.setItem(CURRENT_KEY, id);
    else storage()?.removeItem(CURRENT_KEY);
  } catch {
    // Sin el vínculo solo se pierde el atajo de "Guardar cambios".
  }
}

export const library = {
  get entries() {
    return entries;
  },
  /** El corte guardado del que viene el proyecto abierto, si sigue existiendo. */
  get current(): SavedProject | undefined {
    return entries.find((entry) => entry.id === currentId);
  },
  /** El proyecto abierto difiere de su corte guardado, o no tiene ninguno. */
  unsaved(project: Project): boolean {
    const current = this.current;
    return !current || !sameProject(current.project, project);
  },
  /** Guarda sobre el corte vinculado, o crea uno si `asNew` o no hay vínculo. */
  save(project: Project, asNew = false): SavedProject {
    const result = upsertEntry(
      entries,
      project,
      asNew ? undefined : (currentId ?? undefined),
    );
    persist(result.entries);
    setCurrent(result.entry.id);
    return result.entry;
  },
  /** Abrir otro proyecto descartaría trabajo que no está en la lista. */
  needsConfirm(project: Project): boolean {
    return (
      this.unsaved(project) &&
      (project.panels.length > 0 || project.stock.length > 0)
    );
  },
  /** Abre un corte guardado, o un proyecto nuevo sin vínculo. */
  load(project: Project, entry?: SavedProject) {
    store.replaceProject(project);
    store.setLayout(null);
    setCurrent(entry?.id ?? null);
  },
  remove(id: string) {
    persist(entries.filter((entry) => entry.id !== id));
    if (id === currentId) setCurrent(null);
  },
  replaceAll(next: SavedProject[]) {
    persist(next);
  },
  /** Otra pestaña cambió los cortes guardados. */
  reload() {
    const local = storage();
    if (local) entries = readLibrary(local);
    currentId = readCurrent();
  },
};
