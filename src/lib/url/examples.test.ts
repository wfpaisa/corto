import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { parseReadable } from "./readable";
import { kitchenExample } from "../example";

it("acepta los tres enlaces de ejemplo del contexto para IA", () => {
  const context = readFileSync(
    new URL("../../../public/llms.txt", import.meta.url),
    "utf8",
  );
  const examples = context
    .split("\n")
    .filter((line) => line.startsWith("{BASE}#"));
  expect(examples).toHaveLength(3);
  expect(examples).toContain(`{BASE}${kitchenExample}`);
  for (const example of examples) {
    const url = new URL(example.replace("{BASE}", "https://corto.example/"));
    const project = parseReadable(url.hash);
    expect(project.panels.length).toBeGreaterThan(0);
    expect(project.stock.length).toBeGreaterThan(0);
  }
});
