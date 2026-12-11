import { describe, expect, it } from "vitest";
import { createProject, type Project } from "../model";
import type { Layout } from "../solver/adapter";
import { readCompact, toCompact } from "./compact";

function project(): Project {
  const value = createProject();
  const row = {
    material: "",
    label: "",
    grain: "none" as const,
    enabled: true,
  };
  value.stock = [{ id: "s1", length: 100, width: 50, qty: 1, ...row }];
  value.panels = [
    {
      id: "p1",
      length: 40,
      width: 50,
      qty: 3,
      ...row,
      edges: { top: null, left: null, bottom: null, right: null },
    },
  ];
  return value;
}

const layout: Layout = {
  sheets: [
    {
      stockId: "s1",
      panels: [
        { x: 0, y: 0, width: 40, height: 50, panelId: "p1", rotated: false },
        { x: 40, y: 0, width: 40, height: 50, panelId: "p1", rotated: true },
      ],
      offcuts: [{ x: 80, y: 0, width: 20, height: 50, waste: false }],
      root: {
        type: "structure",
        orientation: "V",
        x: 0,
        y: 0,
        width: 100,
        height: 50,
        children: [
          {
            type: "item",
            x: 0,
            y: 0,
            width: 40,
            height: 50,
            panelId: "p1",
            rotated: false,
          },
          {
            type: "item",
            x: 40,
            y: 0,
            width: 40,
            height: 50,
            panelId: "p1",
            rotated: true,
          },
          {
            type: "leftover",
            x: 80,
            y: 0,
            width: 20,
            height: 50,
            waste: false,
          },
          { type: "leftover", x: 100, y: 0, width: 0, height: 50, waste: true },
        ],
      },
    },
  ],
  unplaced: [{ panelId: "p1", count: 1 }],
};

describe("plano en el enlace compacto", () => {
  it("viaja con el proyecto y se reconstruye igual", async () => {
    const hash = await toCompact(project(), layout);
    const linked = await readCompact(hash);
    expect(linked.project).toEqual(project());
    expect(linked.layout).toEqual(layout);
  });

  it("sin plano, el enlace solo trae el proyecto", async () => {
    const linked = await readCompact(await toCompact(project()));
    expect(linked.layout).toBeUndefined();
  });

  it("ignora un plano que no encaja con el proyecto y carga el proyecto", async () => {
    const hash = await toCompact(project(), layout);
    const other = project();
    other.panels = [];
    const { deflateRawSync, inflateRawSync } = await import("node:zlib");
    const payload = JSON.parse(
      inflateRawSync(Buffer.from(hash.slice(3), "base64url")).toString(),
    );
    const broken = `#z=${deflateRawSync(
      JSON.stringify({ ...payload, panels: [] }),
    ).toString("base64url")}`;
    const linked = await readCompact(broken);
    expect(linked.project).toEqual(other);
    expect(linked.layout).toBeUndefined();
  });
});
