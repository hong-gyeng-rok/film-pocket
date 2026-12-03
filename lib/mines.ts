export type MineCell = { mine: boolean; open: boolean; flag: boolean; n: number };

export type MineSpec = { cols: number; rows: number; mines: number };

export const MINE_PRESETS = {
  beginner: { cols: 9, rows: 9, mines: 10, name: "초급" },
  intermediate: { cols: 16, rows: 16, mines: 40, name: "중급" },
  expert: { cols: 30, rows: 16, mines: 99, name: "고급" },
  huge: { cols: 50, rows: 50, mines: 450, name: "대형" },
} as const;

export type MinePreset = keyof typeof MINE_PRESETS;

export function clampMineSpec(cols: number, rows: number, mines: number): MineSpec {
  const width = Math.max(5, Math.min(50, Math.floor(cols)));
  const height = Math.max(5, Math.min(50, Math.floor(rows)));
  const room = width * height - Math.min(9, width * height - 1);
  return { cols: width, rows: height, mines: Math.max(1, Math.min(Math.floor(mines), room)) };
}

export function neighborIndexes(cols: number, rows: number, index: number) {
  const row = Math.floor(index / cols);
  const col = index % cols;
  const cells: number[] = [];
  for (let dr = -1; dr <= 1; dr += 1) {
    for (let dc = -1; dc <= 1; dc += 1) {
      if (!dr && !dc) continue;
      const nextRow = row + dr;
      const nextCol = col + dc;
      if (nextRow >= 0 && nextCol >= 0 && nextRow < rows && nextCol < cols) cells.push(nextRow * cols + nextCol);
    }
  }
  return cells;
}

/** First click and its neighbors are never mines. */
export function makeBoard(spec: MineSpec, safe: number, rnd: () => number = Math.random) {
  const total = spec.cols * spec.rows;
  const banned = new Set([safe, ...neighborIndexes(spec.cols, spec.rows, safe)]);
  const mines = clampMineSpec(spec.cols, spec.rows, spec.mines).mines;
  const board: MineCell[] = Array.from({ length: total }, () => ({ mine: false, open: false, flag: false, n: 0 }));
  const open: number[] = [];
  for (let index = 0; index < total; index += 1) if (!banned.has(index)) open.push(index);
  for (let i = open.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rnd() * (i + 1));
    const tmp = open[i];
    open[i] = open[j];
    open[j] = tmp;
  }
  for (let i = 0; i < mines && i < open.length; i += 1) board[open[i]].mine = true;
  board.forEach((cell, index) => {
    if (cell.mine) return;
    cell.n = neighborIndexes(spec.cols, spec.rows, index).filter((near) => board[near].mine).length;
  });
  return board;
}

export function flood(board: MineCell[], index: number, cols: number, rows: number) {
  const next = board.map((cell) => ({ ...cell }));
  const stack = [index];
  while (stack.length) {
    const current = stack.pop() ?? 0;
    const cell = next[current];
    if (!cell || cell.open || cell.flag) continue;
    cell.open = true;
    if (cell.n === 0 && !cell.mine) {
      for (const near of neighborIndexes(cols, rows, current)) {
        if (!next[near].open && !next[near].flag) stack.push(near);
      }
    }
  }
  return next;
}

export function safePocketClear(board: MineCell[], safe: number, cols: number, rows: number) {
  if (board[safe]?.mine) return false;
  return neighborIndexes(cols, rows, safe).every((index) => !board[index].mine);
}
