import type { Project } from "../model";
import type { Layout } from "./adapter";

export interface SolverProgress {
  pct: number;
  sinceImprovementMs: number;
  cutLength: number;
}

export type SolverOutcome = "completed" | "stopped" | "cancelled";

export type SolverCommand =
  | { type: "start"; project: Project; randomSeed?: number }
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

export function solve(
  project: Project,
  options: SolverOptions = {},
): SolverRun {
  const worker = new Worker(new URL("./worker.ts", import.meta.url), {
    type: "module",
  });
  let best: Layout | undefined;
  let finished = false;

  function close() {
    finished = true;
    worker.terminate();
  }

  let finish: (layout: Layout | undefined) => void;
  const result = new Promise<Layout | undefined>((resolve, reject) => {
    finish = resolve;
    worker.onmessage = ({ data }: MessageEvent<SolverMessage>) => {
      switch (data.type) {
        case "progress":
          options.onProgress?.({
            pct: data.pct,
            sinceImprovementMs: data.sinceImprovementMs,
            cutLength: data.cutLength,
          });
          break;
        case "solution":
          best = data.layout;
          options.onSolution?.(data.layout);
          break;
        case "done":
          close();
          resolve(data.outcome === "cancelled" ? undefined : best);
          options.onDone?.(data.outcome);
          break;
        case "error":
          close();
          reject(new Error(data.message));
          break;
      }
    };
    worker.onerror = (event) => {
      close();
      reject(new Error(event.message || "No se pudo ejecutar el solver."));
    };
    worker.onmessageerror = () => {
      close();
      reject(new Error("No se pudo leer el resultado del solver."));
    };
    try {
      // El estado reactivo de Svelte puede contener proxies que el worker no puede clonar.
      const snapshot: Project = {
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
      worker.postMessage({
        type: "start",
        project: snapshot,
        randomSeed: options.randomSeed,
      } satisfies SolverCommand);
    } catch (error) {
      close();
      reject(error);
    }
  });

  return {
    result,
    stop() {
      if (!finished)
        worker.postMessage({ type: "stop" } satisfies SolverCommand);
    },
    cancel() {
      if (finished) return;
      close();
      finish(undefined);
      options.onDone?.("cancelled");
    },
  };
}
