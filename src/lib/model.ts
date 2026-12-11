export type Grain = "none" | "length" | "width";
export type EdgeId = string | null;

export interface Stock {
  id: string;
  length: number;
  width: number;
  qty: number;
  material: string;
  label: string;
  grain: Grain;
  enabled: boolean;
}

export interface Panel extends Stock {
  edges: { top: EdgeId; left: EdgeId; bottom: EdgeId; right: EdgeId };
}

export interface EdgeBand {
  id: string;
  name: string;
  thickness: number;
}

export interface Project {
  v: 1;
  name: string;
  panels: Panel[];
  stock: Stock[];
  edgeBands: EdgeBand[];
  options: {
    kerf: number;
    labels: boolean;
    materials: boolean;
    edging: boolean;
    grain: boolean;
  };
  settings: {
    decimals: 0 | 1 | 2 | 3;
    dimOrder: "LxW" | "WxL";
    priority: "waste" | "stages";
    maxStages: number | null;
    minOffcut: number;
    trim: { top: number; right: number; bottom: number; left: number };
    timeLimitSec: number;
  };
}
