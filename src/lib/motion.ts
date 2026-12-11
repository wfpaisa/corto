import { prefersReducedMotion } from "svelte/motion";
import type { TransitionConfig } from "svelte/transition";

function bezier(x1: number, y1: number, x2: number, y2: number) {
  const axis = (a: number, b: number, t: number) =>
    3 * (1 - t) ** 2 * t * a + 3 * (1 - t) * t ** 2 * b + t ** 3;
  return (x: number) => {
    let lo = 0;
    let hi = 1;

    for (let i = 0; i < 12; i++) {
      const mid = (lo + hi) / 2;
      if (axis(x1, x2, mid) < x) lo = mid;
      else hi = mid;
    }
    return axis(y1, y2, (lo + hi) / 2);
  };
}

const exit = bezier(0.4, 0, 1, 1);
const move = bezier(0.4, 0, 0.2, 1);

function spring(t: number): number {
  const z = 0.75;
  const w = 9;
  const wd = w * Math.sqrt(1 - z * z);
  return (
    1 -
    Math.exp(-z * w * t) *
      (Math.cos(wd * t) + ((z * w) / wd) * Math.sin(wd * t))
  );
}

const ENTER_DURATION = 336;
const EXIT_DURATION = 180;
const START_SCALE = 0.97;
const LIFT = 0.625;

const reduceMotion = () => prefersReducedMotion.current;

type Transition = (node: Element) => TransitionConfig;

const surface = (p: number, opacity: number) =>
  `opacity: ${opacity}; scale: ${START_SCALE + (1 - START_SCALE) * p}; translate: 0 ${LIFT * (1 - p)}rem;`;

export const surfaceIn: Transition = () => ({
  duration: reduceMotion() ? 0 : ENTER_DURATION,
  css: (t) => surface(spring(t), move(Math.min(t / 0.65, 1))),
});

export const surfaceOut: Transition = () => ({
  duration: reduceMotion() ? 0 : EXIT_DURATION,

  css: (t) => {
    const p = 1 - exit(1 - t);
    return surface(p, p);
  },
});

export const veilIn: Transition = () => ({
  duration: reduceMotion() ? 0 : ENTER_DURATION * 0.8,
  css: (t) => `opacity: ${move(t)}`,
});

export const veilOut: Transition = () => ({
  duration: reduceMotion() ? 0 : EXIT_DURATION,
  css: (t) => `opacity: ${1 - exit(1 - t)}`,
});
