import { expect, it, vi } from "vitest";
import { createProject } from "../model";
import { BACKUP_KEY, PROJECT_KEY } from "../persist";
import { store } from "../store.svelte";
import { toCompact } from "./compact";
import {
  initializeProject,
  listenForProjectLinks,
  projectSync,
} from "./sync.svelte";

it("carga enlaces legibles y compactos en la misma pestaña y recupera las ediciones pendientes", async () => {
  const saved = new Map([
    [PROJECT_KEY, JSON.stringify({ ...createProject(), name: "Guardado" })],
  ]);
  const browser = Object.assign(new EventTarget(), {
    localStorage: {
      getItem: (key: string) => saved.get(key) ?? null,
      setItem: (key: string, value: string) => saved.set(key, value),
    },
  });
  const address = { hash: "" };
  vi.stubGlobal("window", browser);
  vi.stubGlobal("location", address);
  const stop = listenForProjectLinks();

  function navigate(hash: string) {
    address.hash = hash;
    browser.dispatchEvent(new Event("hashchange"));
  }

  try {
    await initializeProject();
    store.setName("Edición pendiente");
    navigate("#n=Repisa&p=30x20x2");
    expect(store.project.panels[0]).toMatchObject({
      length: 30,
      width: 20,
      qty: 2,
    });
    expect(JSON.parse(saved.get(BACKUP_KEY) ?? "{}").name).toBe(
      "Edición pendiente",
    );
    projectSync.notice?.undo?.();
    expect(store.project.name).toBe("Edición pendiente");

    const compact = await toCompact({ ...createProject(), name: "Compacto" });
    navigate(compact);
    await vi.waitFor(() => expect(store.project.name).toBe("Compacto"));
    expect(projectSync.notice?.message).toBe(
      "Proyecto cargado desde el enlace",
    );
    projectSync.notice?.undo?.();
    expect(store.project.name).toBe("Edición pendiente");

    address.hash = compact;
    expect(store.project.name).toBe("Edición pendiente");

    navigate(compact);
    navigate("#n=Más reciente");
    await vi.waitFor(() => expect(store.project.name).toBe("Más reciente"));
  } finally {
    stop();
    vi.unstubAllGlobals();
  }
});
