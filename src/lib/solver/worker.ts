/// <reference lib="webworker" />

import { cutLength, fromSolverSolution, toSolverGroups } from "./adapter";
import type { Layout } from "./adapter";
import type { SolverCommand, SolverMessage, SolverOutcome } from "./client";
import init, { Solver } from "./pkg/corto_solver.js";

const scope = self as DedicatedWorkerGlobalScope;
let command: "stop" | "cancel" | undefined;
let started = false;

function send(message: SolverMessage) {
  scope.postMessage(message);
}

scope.onmessage = ({ data }: MessageEvent<SolverCommand>) => {
  if (data.type !== "start") {
    command = data.type;
  } else if (!started) {
    started = true;
    void run(data);
  }
};

async function run({
  project,
  randomSeed,
}: Extract<SolverCommand, { type: "start" }>) {
  const solvers: (Solver | undefined)[] = [];
  try {
    const groups = toSolverGroups(project, randomSeed);
    const layouts = groups.map((group) => fromSolverSolution(group));
    const active = groups.flatMap((group, index) =>
      group.stock.length ? [index] : [],
    );
    const budget = project.settings.timeLimitSec * 1000;
    if (!Number.isFinite(budget) || budget < 0) {
      throw new Error(
        "El tiempo de cálculo debe ser un número finito no negativo.",
      );
    }

    let published = false;
    let length = 0;
    function publish() {
      const layout: Layout = {
        sheets: layouts.flatMap((layout) => layout.sheets),
        unplaced: layouts.flatMap((layout) => layout.unplaced),
      };
      length = cutLength(layout);
      send({ type: "solution", layout });
      published = true;
    }

    if (active.length && budget > 0) await init();
    const start = performance.now();
    let lastImprovement = start;
    while (!command && active.length && performance.now() - start < budget) {
      const index = active.shift()!;
      const group = groups[index];
      const solver = (solvers[index] ??= new Solver(
        JSON.stringify(group.instance),
        JSON.stringify(group.config),
      ));
      const remaining = budget - (performance.now() - start);
      const result = solver.step(
        Math.max(0, Math.min(50, remaining / (active.length + 1))),
      );
      if (result.improved) {
        layouts[index] = fromSolverSolution(group, solver.best());
        lastImprovement = performance.now();
        publish();
      }
      if (result.done) {
        solver.free();
        solvers[index] = undefined;
      } else {
        active.push(index);
      }

      const now = performance.now();
      send({
        type: "progress",
        pct: Math.min(100, ((now - start) / budget) * 100),
        sinceImprovementMs: now - lastImprovement,
        cutLength: length,
      });

      // El worker debe atender stop y cancel entre llamadas síncronas al WASM.
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
    }

    const outcome: SolverOutcome =
      command === "cancel"
        ? "cancelled"
        : command === "stop"
          ? "stopped"
          : "completed";
    if (outcome !== "cancelled" && !published) publish();
    if (outcome === "completed") {
      send({
        type: "progress",
        pct: 100,
        sinceImprovementMs: performance.now() - lastImprovement,
        cutLength: length,
      });
    }
    send({ type: "done", outcome });
  } catch (error) {
    if (command === "cancel") send({ type: "done", outcome: "cancelled" });
    else
      send({
        type: "error",
        message:
          error instanceof Error
            ? error.message
            : "No se pudo calcular el esquema de corte.",
      });
  } finally {
    for (const solver of solvers) solver?.free();
  }
}
