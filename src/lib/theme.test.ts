import { describe, expect, it } from "vitest";
import { parseTheme, resolveTheme } from "./theme.svelte";

describe("Preferencia de tema", () => {
  it.each(["light", "dark", "system"] as const)("reconoce %s", (preference) => {
    expect(parseTheme(preference)).toBe(preference);
  });

  it.each([null, "", "claro"])(
    "usa el sistema si la preferencia guardada es %s",
    (value) => {
      expect(parseTheme(value)).toBe("system");
    },
  );

  it("aplica la preferencia explícita aunque el sistema use la contraria", () => {
    expect(resolveTheme("light", true)).toBe("light");
    expect(resolveTheme("dark", false)).toBe("dark");
  });

  it("sigue al sistema si esa es la preferencia", () => {
    expect(resolveTheme("system", true)).toBe("dark");
    expect(resolveTheme("system", false)).toBe("light");
  });
});
