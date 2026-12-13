import { edgeSides } from "../edges";
import { t as tx } from "../i18n/core";
import {
  defaultKerf,
  edgePalette,
  createProject,
  newId,
  readNumber,
  type EdgeBand,
  type Panel,
  type Project,
} from "../model";

const keys = new Set([
  "n",
  "k",
  "d",
  "t",
  "ms",
  "s",
  "p",
  "cb",
  "ce",
  "cs",
  "um",
]);

function fail(field: string, problem: string): never {
  throw new Error(`${field}: ${problem}`);
}

function decode(value: string, field: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return fail(field, tx("readable.encoding"));
  }
}

function encode(value: string): string {
  return encodeURIComponent(value).replaceAll("~", "%7E");
}

function measure(value: string, field: string, allowZero = true): number {
  const number = readNumber(value);
  if (!Number.isFinite(number) || number < 0 || (!allowZero && number === 0)) {
    fail(
      field,
      allowZero ? tx("readable.nonNegative") : tx("readable.positive"),
    );
  }
  return number;
}

function integer(
  value: string,
  field: string,
  min: number,
  max: number,
): number {
  const number = readNumber(value);
  if (!Number.isInteger(number) || number < min || number > max) {
    fail(field, tx("readable.integer", { min, max }));
  }
  return number;
}

function parseTrim(value: string): Project["settings"]["trim"] {
  const spaced = value.split(/\s+,\s*|,\s+/);
  const values = spaced.length === 4 ? spaced : value.split(",");
  if (values.length !== 4) {
    const trim = measure(value, tx("summary.trim"));
    return { top: trim, right: trim, bottom: trim, left: trim };
  }
  const [top, right, bottom, left] = values.map((side) =>
    measure(side, tx("summary.trim")),
  );
  return { top, right, bottom, left };
}

function parseBands(value: string): EdgeBand[] {
  const encoded = !/[;:]/.test(value) && /%(?:3b|3a)/i.test(value);
  const list = encoded ? decode(value, tx("print.edges")) : value;
  return list
    ? list.split(";").map((band, index) => {
        const field = tx("readable.band", { n: index + 1 });
        const [name, thickness = "0", color, ...extra] = band.split(":");
        if (extra.length) fail(field, tx("readable.bandFormat"));
        const decoded = encoded ? name.trim() : decode(name.trim(), field);
        if (!decoded.trim()) fail(field, tx("readable.noName"));
        return {
          id: newId(),
          name: decoded,
          color:
            color === undefined
              ? index % edgePalette.length
              : integer(decode(color, field), field, 1, edgePalette.length) - 1,
          thickness: measure(
            encoded ? thickness : decode(thickness, field),
            field,
          ),
        };
      })
    : [];
}

function parseRows(value: string, type: "p" | "s", project: Project): void {
  const label = type === "p" ? tx("readable.piece") : tx("summary.tab.sheet");
  if (!value) return;
  const encoded = !/[;=]/.test(value) && /%3[bd]/i.test(value);
  const list = encoded ? decode(value, label) : value;
  for (const [index, entry] of list.split(";").entries()) {
    const field = `${label} ${index + 1}`;
    const read = (text: string) => (encoded ? text : decode(text, field));
    const [size, ...modifiers] = entry.split("~");
    const dimensions = read(size).split(/[x×]/i);
    if (dimensions.length !== 3) fail(field, tx("readable.rowFormat"));
    const row: Panel = {
      id: newId(),
      length: measure(dimensions[0], `${field}, longitud`, false),
      width: measure(dimensions[1], `${field}, anchura`, false),
      qty: integer(dimensions[2], `${field}, cantidad`, 1, 0xffffffff),
      material: "",
      label: "",
      grain: "none",
      enabled: true,
      edges: { top: null, left: null, bottom: null, right: null },
    };
    for (const modifier of modifiers) {
      const separator = modifier.indexOf("=");
      const key = read(
        separator < 0 ? modifier : modifier.slice(0, separator),
      ).trim();
      if (separator < 0) {
        if (key !== "off") fail(field, tx("readable.badModifier"));
        row.enabled = false;
        continue;
      }
      const text = read(modifier.slice(separator + 1).trim());
      switch (key) {
        case "m":
          row.material = text;
          project.options.materials = true;
          break;
        case "e":
          row.label = text;
          project.options.labels = true;
          break;
        case "v":
          if (text.trim() !== "l" && text.trim() !== "w")
            fail(field, tx("readable.grain"));
          row.grain = text.trim() === "l" ? "length" : "width";
          project.options.grain = true;
          break;
        case "c": {
          if (type !== "p") fail(field, tx("readable.edgesOnPieces"));
          const indices = text.split(",");
          if (indices.length !== 4) fail(field, tx("readable.fourEdges"));
          edgeSides.forEach(({ key: side }, i) => {
            const band = integer(
              indices[i],
              `${field}, canto`,
              0,
              project.edgeBands.length,
            );
            row.edges[side] = project.edgeBands[band - 1]?.id ?? null;
          });
          project.options.edging = true;
          break;
        }
        default:
          fail(field, tx("readable.unknownModifier", { key }));
      }
    }
    if (type === "p") {
      project.panels.push(row);
    } else {
      const { id, length, width, qty, material, label, grain, enabled } = row;
      project.stock.push({
        id,
        length,
        width,
        qty,
        material,
        label,
        grain,
        enabled,
      });
    }
  }
}

export function parseReadable(hash: string): Project {
  const params = new URLSearchParams();
  for (const entry of hash.trim().replace(/^#/, "").split("&")) {
    if (!entry.trim()) continue;
    const separator = entry.indexOf("=");
    if (separator < 0) fail(tx("readable.link"), tx("readable.pair"));
    const key = entry.slice(0, separator).trim();
    if (!keys.has(key))
      fail(tx("readable.link"), tx("readable.unknownParam", { key }));
    const value = entry.slice(separator + 1).trim();
    if (key === "p" || key === "s") params.append(key, value);
    else params.set(key, value);
  }

  const project = createProject();
  const n = params.get("n");
  const k = params.get("k");
  const d = params.get("d");
  const t = params.get("t");
  const ms = params.get("ms");
  const ce = params.get("ce");
  const cs = params.get("cs");
  const um = params.get("um");
  if (ce !== null)
    project.settings.edgeDeduct =
      integer(
        decode(ce, tx("settings.deduct")),
        tx("settings.deduct"),
        0,
        1,
      ) === 1;
  if (cs !== null)
    project.settings.edgeOverhang = measure(
      decode(cs, tx("settings.overhang")),
      tx("settings.overhang"),
    );
  if (um !== null)
    project.settings.unitsPerMeter = measure(
      decode(um, tx("settings.meter")),
      tx("settings.meter"),
      false,
    );
  if (n !== null) project.name = decode(n, tx("edge.name"));
  if (k !== null)
    project.options.kerf = measure(decode(k, tx("app.kerf")), tx("app.kerf"));
  else project.options.kerf = defaultKerf(project.settings.unitsPerMeter);
  if (d !== null)
    project.settings.decimals = integer(
      decode(d, tx("settings.decimals")),
      tx("settings.decimals"),
      0,
      3,
    ) as Project["settings"]["decimals"];
  if (t !== null)
    project.settings.trim = parseTrim(decode(t, tx("summary.trim")));
  if (ms !== null)
    project.settings.maxStages = integer(
      decode(ms, tx("settings.stages")),
      tx("settings.stages"),
      1,
      255,
    );
  project.edgeBands = parseBands(params.get("cb") ?? "");
  for (const value of params.getAll("s")) parseRows(value, "s", project);
  for (const value of params.getAll("p")) parseRows(value, "p", project);
  return project;
}

export function toReadable(project: Project): string {
  const { options, settings } = project;
  const { top, right, bottom, left } = settings.trim;
  const trim = [top, right, bottom, left];
  const params = [
    `n=${encode(project.name)}`,
    `k=${options.kerf}`,
    `d=${settings.decimals}`,
    `t=${trim.every((side) => side === top) ? top : trim.join(",")}`,
  ];
  if (settings.edgeDeduct) params.push("ce=1");
  if (settings.edgeOverhang) params.push(`cs=${settings.edgeOverhang}`);
  if (settings.unitsPerMeter !== createProject().settings.unitsPerMeter)
    params.push(`um=${settings.unitsPerMeter}`);
  if (settings.maxStages !== null) params.push(`ms=${settings.maxStages}`);

  const indices = new Map(
    project.edgeBands.map(({ id }, index) => [id, index + 1]),
  );
  function serialize(row: Project["stock"][number] | Panel): string {
    const fields = [`${row.length}x${row.width}x${row.qty}`];
    if (row.material || options.materials)
      fields.push(`m=${encode(row.material)}`);
    if (row.label || options.labels) fields.push(`e=${encode(row.label)}`);
    if (row.grain !== "none")
      fields.push(`v=${row.grain === "length" ? "l" : "w"}`);
    if ("edges" in row) {
      const edges = edgeSides.map(
        ({ key }) => indices.get(row.edges[key] ?? "") ?? 0,
      );
      if (options.edging || edges.some(Boolean))
        fields.push(`c=${edges.join(",")}`);
    }
    if (!row.enabled) fields.push("off");
    return fields.join("~");
  }

  if (project.stock.length)
    params.push(`s=${project.stock.map(serialize).join(";")}`);
  if (project.panels.length)
    params.push(`p=${project.panels.map(serialize).join(";")}`);
  if (project.edgeBands.length) {
    params.push(
      `cb=${project.edgeBands
        .map(
          ({ name, thickness, color }, index) =>
            `${encode(name)}:${thickness}${color !== undefined && color !== index % edgePalette.length ? `:${color + 1}` : ""}`,
        )
        .join(";")}`,
    );
  }
  return `#${params.join("&")}`;
}
