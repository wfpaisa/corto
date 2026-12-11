import { createProject, type Project } from "../model";
import {
  BACKUP_KEY,
  loadProject,
  PROJECT_KEY,
  scheduleAutosave,
} from "../persist";
import { store } from "../store.svelte";
import { parseCompact, toCompact } from "./compact";
import { parseReadable } from "./readable";

interface Notice {
  message: string;
  undo?: () => void;
}

let notice = $state.raw<Notice | null>(null);
let storage: Storage | undefined;
let localProject: Project | undefined;
let invalidLocalProject: Project | undefined;
let invalidLinkProject: Project | undefined;
let urlProject: Project | undefined;
let managedHash = "";
const PENDING_HASH_KEY = "corto:pending-hash";

function pendingHash(hash?: string): string | null {
  try {
    if (hash !== undefined) sessionStorage.setItem(PENDING_HASH_KEY, hash);
    return sessionStorage.getItem(PENDING_HASH_KEY);
  } catch {
    return null;
  }
}

export const projectSync = {
  get notice() {
    return notice;
  },
  dismiss() {
    notice = null;
  },
};

export async function initializeProject() {
  let local = createProject();
  try {
    storage = window.localStorage;
    local = loadProject(storage);
    if (storage.getItem(PROJECT_KEY) !== null) localProject = local;
  } catch (error) {
    invalidLocalProject = local;
    notice = {
      message:
        error instanceof Error
          ? error.message
          : "No se pudo leer el proyecto guardado.",
    };
  }
  store.initialize(local);

  const hash = location.hash;
  if (!hash) return;
  const navigation = performance.getEntriesByType("navigation")[0] as
    PerformanceNavigationTiming | undefined;
  if (localProject && navigation?.type === "reload" && pendingHash() === hash) {
    managedHash = hash;
    return;
  }
  try {
    const linked = hash.startsWith("#z=")
      ? await parseCompact(hash)
      : parseReadable(hash);
    if (JSON.stringify(linked) === JSON.stringify(local)) {
      urlProject = local;
    } else {
      storage?.setItem(
        BACKUP_KEY,
        storage.getItem(PROJECT_KEY) ?? JSON.stringify(local),
      );
      store.initialize(linked);
      urlProject = linked;
      notice = {
        message: "Proyecto cargado desde el enlace",
        undo() {
          store.replaceProject(local);
          notice = null;
        },
      };
    }
    managedHash = hash;
  } catch (error) {
    invalidLinkProject = local;
    notice = {
      message:
        error instanceof Error
          ? error.message
          : "No se pudo cargar el proyecto del enlace.",
    };
  }
}

function save(project: Project): boolean {
  if (project === localProject) return true;
  if (
    !storage ||
    project === invalidLocalProject ||
    project === invalidLinkProject
  )
    return false;
  try {
    storage.setItem(PROJECT_KEY, JSON.stringify(project));
    localProject = project;
    return true;
  } catch {
    if (!notice)
      notice = { message: "No se pudo guardar el proyecto en este navegador." };
    return false;
  }
}

export function syncProject() {
  $effect(() => {
    const project = store.project;
    if (project === invalidLinkProject) return;
    const cancelSave = scheduleAutosave(project, save);
    if (project === urlProject && managedHash.startsWith("#z="))
      return cancelSave;

    const originalHash = location.hash;
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const hash = await toCompact(project);
        if (
          cancelled ||
          store.project !== project ||
          location.hash !== originalHash
        )
          return;
        history.replaceState(history.state, "", hash);
        pendingHash("");
        managedHash = hash;
        urlProject = project;
      } catch {
        if (!cancelled && store.project === project && !notice) {
          notice = { message: "No se pudo actualizar el enlace del proyecto." };
        }
      }
    }, 400);

    return () => {
      cancelSave();
      cancelled = true;
      clearTimeout(timer);
    };
  });

  $effect(() => {
    function flush() {
      const project = store.project;
      if (
        save(project) &&
        project !== urlProject &&
        managedHash &&
        location.hash === managedHash
      ) {
        // Al recargar durante el retardo, el hash anterior no debe reemplazar el guardado nuevo.
        pendingHash(managedHash);
      }
    }
    window.addEventListener("pagehide", flush);
    return () => window.removeEventListener("pagehide", flush);
  });
}
