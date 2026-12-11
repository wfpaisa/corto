/**
 * Preferencias de la interfaz que sobreviven al cerrar el navegador. El tema,
 * la orientación del plano y el ancho de la lista tienen claves propias.
 */
export const PREFS_KEY = "corto:prefs";

export interface Prefs {
  /** Zoom del plano, relativo al ajuste a la ventana. */
  zoom: number;
  textScale: number;
  colors: boolean;
  dimensions: boolean;
  numbers: boolean;
  locked: boolean;
  summaryTab: "Total" | "Tablero" | "Ajustes";
  view: "list" | "drawing" | "results";
  tabletResultsOpen: boolean;
  /** Secciones plegables abiertas o cerradas, por nombre. */
  folds: Record<string, boolean>;
  /** Ya vio la explicación de la primera visita. */
  welcomed: boolean;
}

const defaults: Prefs = {
  zoom: 1,
  textScale: 1,
  colors: true,
  dimensions: true,
  numbers: false,
  locked: false,
  summaryTab: "Total",
  view: "list",
  tabletResultsOpen: true,
  folds: {},
  welcomed: false,
};

const choices: Partial<Record<keyof Prefs, readonly string[]>> = {
  summaryTab: ["Total", "Tablero", "Ajustes"],
  view: ["list", "drawing", "results"],
};

const ranges: Partial<Record<keyof Prefs, [number, number]>> = {
  zoom: [0.05, 8],
  textScale: [0.5, 3],
};

export function parsePrefs(text: string | null): Prefs {
  const result: Prefs = { ...defaults, folds: {} };
  let saved: Record<string, unknown> = {};
  try {
    const value: unknown = text ? JSON.parse(text) : {};
    if (value && typeof value === "object")
      saved = value as Record<string, unknown>;
  } catch {
    return result;
  }
  const target = result as unknown as Record<string, unknown>;
  for (const key of Object.keys(defaults) as (keyof Prefs)[]) {
    const value = saved[key];
    if (key === "folds") {
      if (value && typeof value === "object")
        for (const [name, open] of Object.entries(value))
          if (typeof open === "boolean") result.folds[name] = open;
      continue;
    }
    if (typeof value !== typeof defaults[key]) continue;
    const range = ranges[key];
    if (
      range &&
      (!Number.isFinite(value) ||
        (value as number) < range[0] ||
        (value as number) > range[1])
    )
      continue;
    if (choices[key] && !choices[key].includes(value as string)) continue;
    target[key] = value;
  }
  return result;
}

function read(): Prefs {
  if (typeof window === "undefined") return parsePrefs(null);
  try {
    return parsePrefs(localStorage.getItem(PREFS_KEY));
  } catch {
    return parsePrefs(null);
  }
}

export const prefs = $state(read());

if (typeof window !== "undefined") {
  $effect.root(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    $effect(() => {
      const text = JSON.stringify(prefs);
      clearTimeout(timer);
      timer = setTimeout(() => {
        try {
          localStorage.setItem(PREFS_KEY, text);
        } catch {
          // Sin almacenamiento, las preferencias duran solo esta sesión.
        }
      }, 200);
    });
  });
}
