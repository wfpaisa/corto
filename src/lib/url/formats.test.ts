import { deflateRawSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { createProject, type Project } from "../model";
import { parseCompact, toCompact } from "./compact";
import { parseReadable, toReadable } from "./readable";

const shelving =
  "#n=Estantería&k=0.3&s=244x183x2&p=80x30x4~e=Repisa;180x30x2~e=Lateral~v=l";
const kitchen =
  "#k=3&d=0&t=10&s=2440x1830x3~m=MDF18;2440x1220x2~m=Contrachapado~v=l&p=600x400x2~m=MDF18~e=Puerta~c=1,1,1,1;720x560x2~m=Contrachapado~v=l~e=Costado&cb=PVC blanco:1";

function completeProject(): Project {
  const project = createProject();
  project.name = "Estantería & cajón";
  project.options = {
    kerf: 0.35,
    materials: true,
    labels: true,
    grain: true,
    edging: true,
  };
  project.settings = {
    ...project.settings,
    decimals: 2,
    maxStages: 4,
    trim: { top: 1, right: 2.5, bottom: 3, left: 4 },
  };
  project.edgeBands = [
    { id: "pvc", name: "PVC blanco: satinado", thickness: 1, color: 0 },
    { id: "abs", name: "ABS; roble", thickness: 0.4, color: 1 },
  ];
  project.stock = [
    {
      id: "stock",
      length: 2440.5,
      width: 1830.25,
      qty: 3,
      material: "MDF laminado",
      label: "Tablón atrás",
      grain: "width",
      enabled: false,
    },
  ];
  project.panels = [
    {
      id: "panel",
      length: 600,
      width: 400,
      qty: 2,
      material: "MDF laminado",
      label: "  Puerta; niña ~ #1 & márgen = 100%  ",
      grain: "length",
      enabled: false,
      edges: { top: "pvc", left: "abs", bottom: null, right: "pvc" },
    },
    {
      id: "panel2",
      length: 42,
      width: 22,
      qty: 1,
      material: "",
      label: "",
      grain: "none",
      enabled: true,
      edges: { top: null, left: null, bottom: null, right: null },
    },
  ];
  return project;
}

describe("enlace compacto", () => {
  it("conserva el proyecto completo, sus IDs y todos los ajustes", async () => {
    const project = completeProject();
    Object.assign(project.settings, {
      timeLimitSec: 12,
      minOffcut: 20,
      priority: "stages",
      dimOrder: "WxL",
    });
    const hash = await toCompact(project);
    expect(hash).toMatch(/^#z=[A-Za-z0-9_-]+$/);
    expect(await parseCompact(hash)).toEqual(project);
  });

  it("indica si el enlace está dañado o requiere una versión más reciente", async () => {
    await expect(parseCompact("#z=??")).rejects.toThrow(/formato inválido/);
    await expect(parseCompact("#z=AAAA")).rejects.toThrow(/dañado/);
    const future = deflateRawSync('{"v":2}').toString("base64url");
    await expect(parseCompact(`#z=${future}`)).rejects.toThrow(
      /versión 2.*más reciente/,
    );
  });
});

describe("enlace legible", () => {
  it("conserva las piezas en orden cuando se repite p", () => {
    const project = parseReadable("#p=10x10x1&p=20x20x2&s=100x100x1");
    expect(project.panels).toMatchObject([
      { length: 10, width: 10, qty: 1 },
      { length: 20, width: 20, qty: 2 },
    ]);
    expect(project.stock).toHaveLength(1);
  });

  it("conserva los datos de la gramática y sus referencias entre filas", () => {
    const complete = completeProject();
    const hash = toReadable(complete);
    const parsed = parseReadable(hash);
    expect(toReadable(parsed)).toBe(hash);
    expect(parsed.name).toBe(complete.name);
    expect(parsed.options).toEqual(complete.options);
    expect(parsed.settings).toEqual(complete.settings);
    expect(parsed.stock[0]).toMatchObject({
      ...complete.stock[0],
      id: expect.any(String),
    });
    expect(parsed.panels[0]).toMatchObject({
      ...complete.panels[0],
      id: expect.any(String),
      edges: {
        top: parsed.edgeBands[0].id,
        left: parsed.edgeBands[1].id,
        bottom: null,
        right: parsed.edgeBands[0].id,
      },
    });
    expect(parsed.edgeBands.map(({ name }) => name)).toEqual([
      "PVC blanco: satinado",
      "ABS; roble",
    ]);
  });

  it("lee el ejemplo de la estantería", () => {
    const project = parseReadable(shelving);
    expect(project.name).toBe("Estantería");
    expect(project.stock[0]).toMatchObject({ length: 244, width: 183, qty: 2 });
    expect(project.panels.map(({ label, grain }) => [label, grain])).toEqual([
      ["Repisa", "none"],
      ["Lateral", "length"],
    ]);
    expect(project.options).toEqual({
      kerf: 0.3,
      labels: true,
      materials: false,
      grain: true,
      edging: false,
    });
  });

  it("lee el ejemplo con materiales, veta, saneado y cantos", () => {
    const project = parseReadable(kitchen);
    const [band] = project.edgeBands;
    expect(band).toMatchObject({ name: "PVC blanco", thickness: 1 });
    expect(project.settings).toMatchObject({
      decimals: 0,
      trim: { top: 10, right: 10, bottom: 10, left: 10 },
    });
    expect(project.panels[0]).toMatchObject({
      label: "Puerta",
      material: "MDF18",
      edges: { top: band.id, left: band.id, bottom: band.id, right: band.id },
    });
    expect(project.panels[1]).toMatchObject({
      label: "Costado",
      material: "Contrachapado",
      grain: "length",
    });
    expect(project.stock[1]).toMatchObject({
      material: "Contrachapado",
      grain: "length",
    });
  });

  it("tolera espacios, coma decimal y valores codificados", () => {
    const project = parseReadable(
      "# k = 0,3 & t=0,2, 1,3, 2,4, 3,5 & cb = ABS roble & p = 80,5 X 30 × 2 ~ off ~ v = w ~ c = 1, 0, 0, 0 ~ e = Repisa alta ",
    );
    expect(project.settings.trim).toEqual({
      top: 0.2,
      right: 1.3,
      bottom: 2.4,
      left: 3.5,
    });
    expect(project.edgeBands[0].thickness).toBe(0);
    expect(project.panels[0]).toMatchObject({
      length: 80.5,
      width: 30,
      qty: 2,
      label: "Repisa alta",
      grain: "width",
      enabled: false,
    });
    const encoded = encodeURIComponent("2×3X1~e=Mitad 50%;4x5x2~off");
    expect(
      parseReadable(`#p=${encoded}`).panels.map(({ label }) => label),
    ).toEqual(["Mitad 50%", ""]);
    expect(parseReadable("#t=0,3").settings.trim.left).toBe(0.3);
  });

  it.each([
    ["#p=20x10x2;0x10x1", /Pieza 2, longitud.*mayor que cero/],
    ["#p=20x10x1,5", /Pieza 1, cantidad.*entero/],
    ["#p=20x10x1~v=f", /Pieza 1.*veta/],
    ["#p=20x10x1~c=1,0,0,0", /Pieza 1, canto.*entre 0 y 0/],
    ["#p=20x10x1~e=%E0%A4", /Pieza 1.*codificación/],
    ["#s=20x10x1~c=0,0,0,0", /Tablero 1.*cantos/],
    ["#d=4", /Decimales.*entero/],
  ])("explica el error de %s", (hash, error) => {
    expect(() => parseReadable(hash)).toThrow(error);
  });
});
