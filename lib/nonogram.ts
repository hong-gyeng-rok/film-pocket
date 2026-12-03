import { mulberry32 } from "@/lib/rng";

export type Nonogram = {
  grid: number[][];
  rowClues: number[][];
  colClues: number[][];
};

function runs(line: number[]) {
  const out: number[] = [];
  let count = 0;
  for (const cell of line) {
    if (cell) count += 1;
    else if (count) {
      out.push(count);
      count = 0;
    }
  }
  if (count) out.push(count);
  return out.length ? out : [0];
}

export function createNonogram(seed: number, size = 8): Nonogram {
  const rnd = mulberry32(seed);
  const grid = Array.from({ length: size }, () => Array(size).fill(0));
  const blobs = 4 + Math.floor(rnd() * 3);
  for (let i = 0; i < blobs; i += 1) {
    const row = Math.floor(rnd() * size);
    const col = Math.floor(rnd() * size);
    const height = 1 + Math.floor(rnd() * 3);
    const width = 2 + Math.floor(rnd() * 3);
    for (let y = row; y < Math.min(size, row + height); y += 1) {
      for (let x = col; x < Math.min(size, col + width); x += 1) {
        if (rnd() > 0.18) grid[y][x] = 1;
      }
    }
  }
  if (!grid.some((row) => row.some(Boolean))) grid[1][2] = 1;
  const rowClues = grid.map((row) => runs(row));
  const colClues = Array.from({ length: size }, (_, col) => runs(grid.map((row) => row[col])));
  return { grid, rowClues, colClues };
}
