export interface Cell {
  row: number;
  col: number;
}

export interface Selection {
  active: Cell;
  anchor: Cell;
}

export interface Range {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

export function clampCell(cell: Cell, rows: number, columns: number): Cell {
  return {
    row: Math.max(0, Math.min(cell.row, rows - 1)),
    col: Math.max(0, Math.min(cell.col, columns - 1)),
  };
}

export function selectCell(active: Cell, previous?: Selection): Selection {
  return { active, anchor: previous?.anchor ?? active };
}

export function selectedRange({ active, anchor }: Selection): Range {
  return {
    top: Math.min(active.row, anchor.row),
    bottom: Math.max(active.row, anchor.row),
    left: Math.min(active.col, anchor.col),
    right: Math.max(active.col, anchor.col),
  };
}

export function inRange(range: Range, { row, col }: Cell): boolean {
  return (
    row >= range.top &&
    row <= range.bottom &&
    col >= range.left &&
    col <= range.right
  );
}

const arrows: Record<string, Cell> = {
  ArrowUp: { row: -1, col: 0 },
  ArrowDown: { row: 1, col: 0 },
  ArrowLeft: { row: 0, col: -1 },
  ArrowRight: { row: 0, col: 1 },
};

export function navigate(
  from: Cell,
  key: string,
  shift: boolean,
  rows: number,
  columns: number,
): Cell | undefined {
  if (key === "Tab") {
    const index = from.row * columns + from.col + (shift ? -1 : 1);
    if (index < 0 || index >= rows * columns) return;
    return { row: Math.floor(index / columns), col: index % columns };
  }
  const step = key === "Enter" ? arrows.ArrowDown : arrows[key];
  if (step)
    return clampCell(
      { row: from.row + step.row, col: from.col + step.col },
      rows,
      columns,
    );
}
