import { expect, it } from "vitest";
import { parseReadable } from "../url/readable";
import { explainUnplaced, validateCalculation } from "./preflight";

it("prioriza materiales sin stock activo y luego las piezas demasiado grandes", () => {
  const p = parseReadable(
    "#s=200x100x1~m=MDF;200x100x1~m=Roble~off&p=250x60x1~m=MDF~e=Puerta;10x10x2~m=Roble;10x10x1~m=Pino",
  );
  const rows = p.panels.map((panel) => ({
    panelId: panel.id,
    count: panel.qty,
  }));
  const issues = validateCalculation(p);
  expect(explainUnplaced(p, rows, issues)).toContain(
    "3 piezas son de «Roble», «Pino»",
  );
  expect(explainUnplaced(p, [rows[0]], issues)).toContain(
    "«Puerta» (250 × 60) no cabe en ningún tablero de «MDF»",
  );
  p.stock = [];
  expect(() => validateCalculation(p)).toThrow(/MDF.*Roble.*Pino/);
});
it("considera rotación, veta, saneado y el ajuste exacto con kerf", () => {
  const p = parseReadable("#s=100x50x1~v=l&p=50x100x3&k=3");
  const rows = [{ panelId: p.panels[0].id, count: 2 }];
  expect(explainUnplaced(p, rows)).toContain("faltan 2 piezas");
  p.panels[0].grain = "length";
  expect(explainUnplaced(p, rows)).toContain("no cabe");
  p.panels[0].grain = "width";
  expect(explainUnplaced(p, rows)).toContain("faltan 2 piezas");
  p.settings.trim.top = 1;
  expect(explainUnplaced(p, rows)).toContain("no cabe");
});
