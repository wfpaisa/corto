import { i18n } from "./i18n/index.svelte";
import type { Project } from "./model";

export function orderDimensions<T>(
  length: T,
  width: T,
  order: Project["settings"]["dimOrder"],
): [T, T] {
  return order === "WxL" ? [width, length] : [length, width];
}

export function measurementFormat(
  settings: Pick<Project["settings"], "decimals" | "dimOrder">,
) {
  const number = new Intl.NumberFormat(i18n.locale, {
    maximumFractionDigits: settings.decimals,
  }).format;
  return {
    number,
    dimensions(length: number, width: number) {
      return orderDimensions(length, width, settings.dimOrder)
        .map(number)
        .join("×");
    },
  };
}
