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

const unitSymbols: [number, string][] = [
  [1000, "mm"],
  [100, "cm"],
  [10, "dm"],
  [1, "m"],
  [39.37, "in"],
  [3.281, "ft"],
];

/** Símbolo de la unidad del proyecto según «Unidades por metro», si es una conocida. */
export function unitSymbol(unitsPerMeter: number): string | null {
  const match = unitSymbols.find(
    ([perMeter]) => Math.abs(unitsPerMeter - perMeter) / perMeter < 0.001,
  );
  return match ? match[1] : null;
}

/** Agrega la unidad entre paréntesis a una etiqueta de medida. */
export function withUnit(label: string, unitsPerMeter: number): string {
  const unit = unitSymbol(unitsPerMeter);
  return unit ? `${label} (${unit})` : label;
}
