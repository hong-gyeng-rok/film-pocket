import { mulberry32, shuffle } from "@/lib/rng";

export type SudokuPuzzle = { puzzle: number[]; solution: number[] };

function ok(board: number[], index: number, value: number) {
  const row = Math.floor(index / 9);
  const col = index % 9;
  for (let i = 0; i < 9; i += 1) {
    if (board[row * 9 + i] === value || board[i * 9 + col] === value) return false;
  }
  const boxRow = Math.floor(row / 3) * 3;
  const boxCol = Math.floor(col / 3) * 3;
  for (let r = 0; r < 3; r += 1) {
    for (let c = 0; c < 3; c += 1) {
      if (board[(boxRow + r) * 9 + boxCol + c] === value) return false;
    }
  }
  return true;
}

function fill(board: number[], rnd: () => number, index = 0): boolean {
  if (index === 81) return true;
  const nums = shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9], rnd);
  for (const value of nums) {
    if (!ok(board, index, value)) continue;
    board[index] = value;
    if (fill(board, rnd, index + 1)) return true;
    board[index] = 0;
  }
  return false;
}

function countSolutions(source: number[], limit = 2) {
  const board = source.slice();
  const cells: number[] = [];
  for (let i = 0; i < 81; i += 1) if (!board[i]) cells.push(i);
  let count = 0;
  const walk = (k: number): boolean => {
    if (k === cells.length) {
      count += 1;
      return count >= limit;
    }
    const index = cells[k];
    for (let value = 1; value <= 9; value += 1) {
      if (!ok(board, index, value)) continue;
      board[index] = value;
      if (walk(k + 1)) return true;
      board[index] = 0;
    }
    return false;
  };
  walk(0);
  return count;
}

export function createSudoku(seed: number, clues = 34): SudokuPuzzle {
  const rnd = mulberry32(seed);
  const board = Array(81).fill(0);
  fill(board, rnd);
  const solution = board.slice();
  const order = shuffle(Array.from({ length: 81 }, (_, index) => index), rnd);
  let left = 81;
  for (const index of order) {
    if (left <= clues) break;
    const backup = board[index];
    board[index] = 0;
    if (countSolutions(board) === 1) left -= 1;
    else board[index] = backup;
  }
  return { puzzle: board.slice(), solution };
}
