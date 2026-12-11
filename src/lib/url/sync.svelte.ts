import { createProject, type Project } from "../model";
import type { Layout } from "../solver/adapter";
import {
  BACKUP_KEY,
  loadProject,
  PROJECT_KEY,
  scheduleAutosave,
} from "../persist";
import { store } from "../store.svelte";
import { readCompact, toCompact, type LinkedProject } from "./compact";
import { parseReadable } from "./readable";

interface Notice {
  message: string;
  undo?: () => void;
}

let notice = $state.raw<Notice | null>(null);
/** Proyecto recién abierto desde un enlace, para ofrecer calcular sus cortes. */
let linkPrompt = $state.raw<{ project: Project; plan: boolean } | null>(null);
let storage: Storage | undefined;
let localProject: Project | undefined;
let invalidLocalProject: Project | undefined;
let invalidLinkProject: Project | undefined;
let urlProject: Project | undefined;
let urlLayout: Layout | undefined;
let managedHash = "";
let readingHash = $state(false);
let request = 0;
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
  get linkPrompt() {
    return linkPrompt;
  },
  closeLinkPrompt() {
    linkPrompt = null;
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
  let initialHash = hash;
  do {
    await loadLink(initialHash, true);
    if (location.hash === initialHash) break;
    initialHash = location.hash;
  } while (initialHash);
}

function readLink(hash: string): LinkedProject | Promise<LinkedProject> {
  return hash.startsWith("#z=")
    ? readCompact(hash)
    : { project: parseReadable(hash) };
}

/** Plano vigente: el calculado para el proyecto tal como está ahora. */
function currentLayout(): Layout | undefined {
  const result = store.result;
  return result && result.project === store.project ? result.layout : undefined;
}

function applyLink(
  { project: linked, layout }: LinkedProject,
  initial: boolean,
) {
  const previous = store.project;
  const previousLayout = currentLayout();
  invalidLinkProject = undefined;
  if (JSON.stringify(linked) !== JSON.stringify(previous)) {
    storage?.setItem(
      BACKUP_KEY,
      (initial && previous === invalidLocalProject
        ? storage.getItem(PROJECT_KEY)
        : null) ?? JSON.stringify(previous),
    );
    if (initial) store.initialize(linked);
    else store.replaceProject(linked);
    store.setLayout(layout ?? null);
    notice = {
      message: "Proyecto cargado desde el enlace",
      undo() {
        store.replaceProject(previous);
        store.setLayout(previousLayout ?? null);
        notice = null;
        linkPrompt = null;
      },
    };
    linkPrompt =
      layout || store.project.panels.some((panel) => panel.enabled)
        ? { project: store.project, plan: !!layout }
        : null;
  } else if (layout) {
    // Mismo proyecto: se muestra el plano que trae el enlace (también al recargar).
    store.setLayout(layout);
  }
}

export async function openProjectLink(value: string) {
  const input = value.trim();
  let url: URL | undefined;
  try {
    url = new URL(input, location.href);
  } catch {
    // El mismo mensaje cubre las direcciones sin un fragmento de proyecto.
  }
  const hash = url?.hash;
  if (
    !url ||
    !["http:", "https:"].includes(url.protocol) ||
    !hash ||
    !(input.startsWith("#") || /^https?:\/\//i.test(input)) ||
    !hash
      .slice(1)
      .split("&")
      .some((entry) => entry.includes("="))
  ) {
    throw new Error("Pega un enlace de Corto con los datos del proyecto.");
  }
  const current = ++request;
  readingHash = true;
  try {
    const linked = await readLink(hash);
    if (current !== request)
      throw new Error("Se abrió otro enlace mientras se leía el proyecto.");
    applyLink(linked, false);
  } finally {
    if (current === request) readingHash = false;
  }
}

async function loadLink(hash: string, initial = false) {
  const current = ++request;
  readingHash = true;
  try {
    const value = readLink(hash);
    const linked = value instanceof Promise ? await value : value;
    if (current !== request || location.hash !== hash) return;
    applyLink(linked, initial);
    managedHash = hash;
    urlProject = store.project;
    urlLayout = currentLayout();
  } catch (error) {
    if (current !== request || location.hash !== hash) return;
    if (initial) invalidLinkProject = store.project;
    notice = {
      message:
        error instanceof Error
          ? error.message
          : "No se pudo cargar el proyecto del enlace.",
    };
  } finally {
    if (current === request) readingHash = false;
  }
}

export function listenForProjectLinks() {
  function hashChanged() {
    const hash = location.hash;
    // replaceState no emite hashchange. Los eventos de navegación sí deben
    // cargar el enlace aunque coincida con uno generado antes por Corto.
    if (hash) void loadLink(hash);
    else {
      request += 1;
      readingHash = false;
    }
  }

  window.addEventListener("hashchange", hashChanged);
  return () => {
    window.removeEventListener("hashchange", hashChanged);
    request += 1;
    readingHash = false;
  };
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
  $effect(listenForProjectLinks);

  $effect(() => {
    const project = store.project;
    const layout = currentLayout();
    if (project === invalidLinkProject) return;
    const cancelSave = scheduleAutosave(project, save);
    if (
      readingHash ||
      (project === urlProject &&
        layout === urlLayout &&
        managedHash.startsWith("#z="))
    )
      return cancelSave;

    const originalHash = location.hash;
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const hash = await toCompact(project, layout);
        if (
          cancelled ||
          readingHash ||
          store.project !== project ||
          currentLayout() !== layout ||
          location.hash !== originalHash
        )
          return;
        history.replaceState(history.state, "", hash);
        pendingHash("");
        managedHash = hash;
        urlProject = project;
        urlLayout = layout;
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
