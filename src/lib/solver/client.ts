import { i18n, t, type Locale } from "../i18n/index.svelte";
import type { Project } from "../model";
import { cutLength, type Layout } from "./adapter";

export interface SolverProgress {
  pct: number;
  sinceImprovementMs: number;
  cutLength: number;
}

export type SolverOutcome = "completed" | "stopped" | "cancelled";

export type SolverCommand =
  | {
      type: "start";
      project: Project;
      randomSeed?: number;
      /** Idioma de los mensajes de error del worker. */
      locale: Locale;
    }
  | { type: "stop" }
  | { type: "cancel" };

export type SolverMessage =
  | ({ type: "progress" } & SolverProgress)
  | { type: "solution"; layout: Layout }
  | { type: "done"; outcome: SolverOutcome }
  | { type: "error"; message: string };

export interface SolverOptions {
  randomSeed?: number;
  onProgress?: (progress: SolverProgress) => void;
  onSolution?: (layout: Layout) => void;
  onDone?: (outcome: SolverOutcome) => void;
}

export interface SolverRun {
  result: Promise<Layout | undefined>;
  stop: () => void;
  cancel: () => void;
}

/** Orden lexicográfico: menos piezas sin colocar, menos área de tablero, menos longitud de corte. */
export function layoutScore(project: Project, layout: Layout): number[] {
  const area = new Map(
    project.stock.map((sheet) => [sheet.id, sheet.length * sheet.width]),
  );
  return [
    layout.unplaced.reduce((sum, { count }) => sum + count, 0),
    layout.sheets.reduce(
      (sum, sheet) => sum + (area.get(sheet.stockId) ?? 0),
      0,
    ),
    cutLength(layout),
  ];
}

export function isBetter(a: number[], b: number[] | undefined): boolean {
  if (!b) return true;
  for (let i = 0; i < a.length; i++) {
    if (Math.abs(a[i] - b[i]) > 1e-9) return a[i] < b[i];
  }
  return false;
}

/** Núcleos para búsquedas en paralelo con semillas distintas. */
export function workerCount(): number {
  const cores =
    typeof navigator === "undefined" ? 1 : navigator.hardwareConcurrency || 1;
  return Math.max(1, Math.min(4, cores - 1));
}

function snapshot(project: Project): Project {
  // El estado reactivo de Svelte puede contener proxies que el worker no puede clonar.
  return {
    ...project,
    panels: project.panels.map((panel) => ({
      ...panel,
      edges: { ...panel.edges },
    })),
    stock: project.stock.map((sheet) => ({ ...sheet })),
    edgeBands: project.edgeBands.map((band) => ({ ...band })),
    options: { ...project.options },
    settings: { ...project.settings, trim: { ...project.settings.trim } },
  };
}

export function solve(
  project: Project,
  options: SolverOptions = {},
): SolverRun {
  const count = workerCount();
  const baseSeed = options.randomSeed ?? Math.floor(Math.random() * 0x7fffffff);
  const workers: Worker[] = [];
  const running = new Set<number>();
  const outcomes: SolverOutcome[] = [];
  const errors: Error[] = [];
  const pct: number[] = [];
  let best: Layout | undefined;
  let bestScore: number[] | undefined;
  let bestLength = 0;
  let lastImprovement = performance.now();
  let finished = false;
  let finish: (layout: Layout | undefined) => void = () => {};
  let fail: (error: Error) => void = () => {};

  function close() {
    finished = true;
    for (const worker of workers) worker.terminate();
  }

  function settle(index: number) {
    running.delete(index);
    workers[index]?.terminate();
    if (running.size || finished) return;
    finished = true;
    if (!best && errors.length) {
      fail(errors[0]);
      return;
    }
    const outcome: SolverOutcome = outcomes.includes("cancelled")
      ? "cancelled"
      : outcomes.includes("stopped")
        ? "stopped"
        : "completed";
    finish(outcome === "cancelled" ? undefined : best);
    options.onDone?.(outcome);
  }

  const result = new Promise<Layout | undefined>((resolve, reject) => {
    finish = resolve;
    fail = reject;
  });

  const input = snapshot(project);
  for (let index = 0; index < count; index++) {
    const worker = new Worker(new URL("./worker.ts", import.meta.url), {
      type: "module",
    });
    workers.push(worker);
    running.add(index);
    pct[index] = 0;
    worker.onmessage = ({ data }: MessageEvent<SolverMessage>) => {
      if (finished) return;
      switch (data.type) {
        case "progress":
          pct[index] = data.pct;
          options.onProgress?.({
            pct: Math.min(...pct.filter((_, i) => running.has(i)), data.pct),
            sinceImprovementMs: performance.now() - lastImprovement,
            cutLength: bestLength,
          });
          break;
        case "solution": {
          const score = layoutScore(input, data.layout);
          if (isBetter(score, bestScore)) {
            best = data.layout;
            bestScore = score;
            bestLength = score[2];
            lastImprovement = performance.now();
            options.onSolution?.(data.layout);
          }
          break;
        }
        case "done":
          outcomes[index] = data.outcome;
          settle(index);
          break;
        case "error":
          errors.push(new Error(data.message));
          settle(index);
          break;
      }
    };
    worker.onerror = (event) => {
      errors.push(new Error(event.message || t("solver.runFailed")));
      settle(index);
    };
    worker.onmessageerror = () => {
      errors.push(new Error(t("solver.readFailed")));
      settle(index);
    };
    try {
      worker.postMessage({
        type: "start",
        project: input,
        randomSeed: (baseSeed + index * 7919) % 0x7fffffff,
        locale: i18n.locale,
      } satisfies SolverCommand);
    } catch (error) {
      close();
      reject(error);
    }
  }

  function reject(error: unknown) {
    fail(error instanceof Error ? error : new Error(String(error)));
  }

  return {
    result,
    stop() {
      if (finished) return;
      for (const index of running)
        workers[index].postMessage({ type: "stop" } satisfies SolverCommand);
    },
    cancel() {
      if (finished) return;
      close();
      finish(undefined);
      options.onDone?.("cancelled");
    },
  };
}
