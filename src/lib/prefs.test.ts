import { expect, it } from "vitest";
import { parsePrefs } from "./prefs.svelte";

it("lee las preferencias guardadas y descarta valores inválidos", () => {
  expect(parsePrefs(null)).toMatchObject({
    zoom: 1,
    colors: true,
    view: "list",
  });
  const prefs = parsePrefs(
    JSON.stringify({
      zoom: 2.5,
      textScale: 99,
      colors: false,
      view: "otra",
      summaryTab: "Ajustes",
      folds: { Paneles: false, malo: "sí" },
    }),
  );
  expect(prefs).toMatchObject({
    zoom: 2.5,
    textScale: 1,
    colors: false,
    view: "list",
    summaryTab: "Ajustes",
    folds: { Paneles: false },
  });
  expect(parsePrefs("{")).toMatchObject({ zoom: 1 });
});
