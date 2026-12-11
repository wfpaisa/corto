import { describe, expect, it, vi } from "vitest";
import { createProject, normalizeProject } from "./model";
import { importProjectFile, scheduleAutosave } from "./persist";
import { createProjectStore } from "./store.svelte";

describe("proyectos importados", () => {
  it("repara datos incompletos y omite filas sin dimensiones válidas", () => {
    const project = normalizeProject({
      stock: [
        { length: "2440,5", width: "1830", qty: "2,8" },
        { length: 2440 },
      ],
      panels: [
        {
          id: "a",
          length: 80,
          width: 30,
          qty: -5,
          edges: { top: "pvc", left: "ausente" },
        },
        { id: "a", length: 90, width: 30, enabled: false },
      ],
      edgeBands: [{ id: "pvc", name: "PVC", thickness: "0,5" }],
      options: { kerf: "0,35", materials: true },
      settings: { decimals: "2", trim: { right: "1,3" }, maxStages: "3" },
    });
    expect(project.stock).toEqual([
      {
        id: expect.any(String),
        length: 2440.5,
        width: 1830,
        qty: 2,
        material: "",
        label: "",
        grain: "none",
        enabled: true,
      },
    ]);
    expect(project.panels[0]).toMatchObject({
      id: "a",
      qty: 1,
      edges: { top: "pvc", left: null, bottom: null, right: null },
    });
    expect(project.panels[1]).toMatchObject({ qty: 1, enabled: false });
    expect(project.panels[1].id).not.toBe("a");
    expect(project.options).toMatchObject({
      kerf: 0.35,
      materials: true,
      labels: false,
    });
    expect(project.settings).toMatchObject({
      decimals: 2,
      maxStages: 3,
      trim: { top: 0, right: 1.3, bottom: 0, left: 0 },
      timeLimitSec: 8,
    });
  });

  it("acepta archivos de Corto y explica los errores de contenido", async () => {
    const input = createProject();
    await expect(
      importProjectFile(
        new File([JSON.stringify(input)], "proyecto.corto.json"),
      ),
    ).resolves.toEqual(input);
    await expect(
      importProjectFile(new File(["{"], "mal.corto.json")),
    ).rejects.toThrow(/JSON válido/);
    expect(() => normalizeProject(null)).toThrow(/proyecto de Corto/);
    expect(() => normalizeProject({ v: 2 })).toThrow(/versión 2.*más reciente/);
  });
});

describe("estado del proyecto", () => {
  it("agrupa cambios rápidos de la misma celda y permite rehacerlos", () => {
    const clock = vi.spyOn(performance, "now");
    try {
      const store = createProjectStore();
      const id = store.addRow("stock", {
        length: 50,
        width: 20,
        qty: 1,
        grain: "none",
        material: "",
        label: "",
        enabled: true,
      });
      clock.mockReturnValue(100);
      store.updateRow("stock", id, { length: 60 });
      clock.mockReturnValue(200);
      store.updateRow("stock", id, { length: 70 });
      clock.mockReturnValue(800);
      store.updateRow("stock", id, { length: 80 });
      store.updateRow("stock", id, { width: 30 });
      store.undo();
      expect(store.project.stock[0]).toMatchObject({ length: 80, width: 20 });
      store.undo();
      expect(store.project.stock[0].length).toBe(70);
      store.undo();
      expect(store.project.stock[0].length).toBe(50);
      store.redo();
      expect(store.project.stock[0].length).toBe(70);
      store.removeRow("stock", id);
      expect(store.canRedo).toBe(false);
    } finally {
      clock.mockRestore();
    }
  });

  it("conserva hasta cien acciones de proyecto", () => {
    const store = createProjectStore();
    for (let i = 1; i <= 101; i++) {
      store.setName(String(i));
      store.endEdit();
    }
    for (let i = 0; i < 100; i++) store.undo();
    expect(store.project.name).toBe("1");
    expect(store.canUndo).toBe(false);
  });

  it("permite cancelar el autoguardado anterior y guarda tras 300 ms", () => {
    vi.useFakeTimers();
    try {
      const save = vi.fn();
      const cancel = scheduleAutosave(createProject(), save);
      vi.advanceTimersByTime(200);
      cancel();
      const project = { ...createProject(), name: "Proyecto editado" };
      scheduleAutosave(project, save);
      vi.advanceTimersByTime(299);
      expect(save).not.toHaveBeenCalled();
      vi.advanceTimersByTime(1);
      expect(save).toHaveBeenCalledExactlyOnceWith(project);
    } finally {
      vi.useRealTimers();
    }
  });
});

it("conserva el proyecto del plano anterior mientras el resultado está desactualizado", () => {
  const store = createProjectStore();
  const input = store.project;
  const layout = { sheets: [], unplaced: [] };
  store.setLayout(layout, input);
  expect(store.stale).toBe(false);

  store.ui.guiding = true;
  store.ui.guidedStep = 2;
  store.updateOptions({ kerf: 1 });
  expect(store.stale).toBe(true);
  expect(store.result).toEqual({ layout, project: input });
  expect(store.ui.guiding).toBe(false);
  expect(store.ui.guidedStep).toBe(2);

  store.undo();
  expect(store.stale).toBe(false);
  store.redo();
  store.setLayout(layout);
  expect(store.stale).toBe(false);
  expect(store.ui.guidedStep).toBe(0);
});
