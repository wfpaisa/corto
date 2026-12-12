import { describe, expect, it } from "vitest";
import { parseTheme } from "./theme.svelte";

describe("Preferencia de tema", () => {
  it.each(["light", "dark"] as const)("reconoce %s", (preference) => {
    expect(parseTheme(preference)).toBe(preference);
  });

  it.each([null, "", "claro", "system"])(
    "usa claro si la preferencia guardada es %s",
    (value) => {
      expect(parseTheme(value)).toBe("light");
    },
  );
});
