import { describe, expect, it } from "vitest";
import {
  exportLibrary,
  LIBRARY_KEY,
  mergeBackup,
  readLibrary,
  upsertEntry,
  writeLibrary,
} from "./library";
import { createProject } from "./model";

function memory(): Storage {
  const data = new Map<string, string>();
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
    removeItem: (key) => void data.delete(key),
    clear: () => data.clear(),
    key: () => null,
    get length() {
      return data.size;
    },
  };
}

const named = (name: string) => ({ ...createProject(), name });

it("guarda, actualiza y ordena los cortes del navegador", () => {
  const storage = memory();
  const first = upsertEntry([], named("Cocina"), undefined, 1);
  const entry = first.entry;
  let entries = first.entries;
  ({ entries } = upsertEntry(entries, named("Closet"), undefined, 2));
  writeLibrary(storage, entries);
  expect(readLibrary(storage).map((item) => item.project.name)).toEqual([
    "Closet",
    "Cocina",
  ]);

  ({ entries } = upsertEntry(entries, named("Cocina 2"), entry.id, 3));
  expect(entries).toHaveLength(2);
  expect(entries[0]).toMatchObject({ id: entry.id, savedAt: 3 });
});

it("ignora datos dañados sin perder los cortes válidos", () => {
  const storage = memory();
  storage.setItem(
    LIBRARY_KEY,
    JSON.stringify([
      { id: "a", savedAt: 1, project: named("Bueno") },
      { id: "b", savedAt: 2, project: { v: 9 } },
      "basura",
    ]),
  );
  expect(readLibrary(storage).map((item) => item.id)).toEqual(["a"]);
  storage.setItem(LIBRARY_KEY, "{");
  expect(readLibrary(storage)).toEqual([]);
});

it("restaura un respaldo y conserva la versión más reciente", () => {
  const local = upsertEntry([], named("Local"), undefined, 5).entries;
  const backup = exportLibrary([
    { ...local[0], savedAt: 9, project: named("Más nuevo") },
    { id: "otro", savedAt: 1, project: named("Otro") },
  ]);
  const merged = mergeBackup(local, backup);
  expect(merged).toMatchObject({ added: 1, updated: 1 });
  expect(merged.entries.map((item) => item.project.name)).toEqual([
    "Más nuevo",
    "Otro",
  ]);

  const single = mergeBackup([], JSON.stringify(named("Suelto")));
  expect(single.added).toBe(1);
  expect(() => mergeBackup([], "nada")).toThrow("JSON válido");
});

describe("plano de un corte guardado", () => {
  it("se guarda con el corte y se conserva si el proyecto no cambia", () => {
    const project = createProject();
    const plan = { s: [], u: [] };
    const first = upsertEntry([], project, undefined, 1, plan);
    expect(first.entry.plan).toEqual(plan);
    const again = upsertEntry(first.entries, project, first.entry.id, 2);
    expect(again.entry.plan).toEqual(plan);
    const changed = upsertEntry(
      again.entries,
      { ...project, name: "Otro" },
      first.entry.id,
      3,
    );
    expect(changed.entry.plan).toBeUndefined();
  });
});
