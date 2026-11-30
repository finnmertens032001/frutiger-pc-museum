/**
 * Pure Windows 95 Minesweeper (WINMINE.EXE) state machine.
 */

export type MineDifficulty = 'beginner' | 'intermediate' | 'expert';

export interface MineCell {
  hasMine: boolean;
  revealed: boolean;
  flagged: boolean;
  question: boolean;
  adjacent: number;
  exploded?: boolean;
}

export interface MinesweeperState {
  difficulty: MineDifficulty;
  rows: number;
  cols: number;
  mineCount: number;
  board: MineCell[][];
  minesPlaced: boolean;
  status: 'ready' | 'playing' | 'won' | 'lost';
  flagsUsed: number;
  revealedCount: number;
  elapsedSeconds: number;
}

export const MINE_PRESETS: Record<MineDifficulty, { rows: number; cols: number; mines: number; label: string }> = {
  beginner: { rows: 9, cols: 9, mines: 10, label: 'Beginner' },
  intermediate: { rows: 16, cols: 16, mines: 40, label: 'Intermediate' },
  expert: { rows: 16, cols: 30, mines: 99, label: 'Expert' },
};

export function createMinesweeperGame(difficulty: MineDifficulty = 'beginner'): MinesweeperState {
  const { rows, cols, mines } = MINE_PRESETS[difficulty];
  const board: MineCell[][] = [];
  for (let r = 0; r < rows; r++) {
    const row: MineCell[] = [];
    for (let c = 0; c < cols; c++) {
      row.push({
        hasMine: false,
        revealed: false,
        flagged: false,
        question: false,
        adjacent: 0,
      });
    }
    board.push(row);
  }
  return {
    difficulty,
    rows,
    cols,
    mineCount: mines,
    board,
    minesPlaced: false,
    status: 'ready',
    flagsUsed: 0,
    revealedCount: 0,
    elapsedSeconds: 0,
  };
}

function cloneBoard(board: MineCell[][]): MineCell[][] {
  return board.map((row) => row.map((cell) => ({ ...cell })));
}

function neighbors(rows: number, cols: number, r: number, c: number): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue;
      const nr = r + dr;
      const nc = c + dc;
      if (nr >= 0 && nr < rows && nc >= 0 && nc < cols) {
        out.push([nr, nc]);
      }
    }
  }
  return out;
}

export function placeMines(
  state: MinesweeperState,
  safeR: number,
  safeC: number,
  seed?: number
): MinesweeperState {
  const board = cloneBoard(state.board);
  const { rows, cols, mineCount } = state;

  // Deterministic or random RNG
  let rng = seed ?? Math.floor(Math.random() * 0x7fffffff);
  const rand = () => {
    rng = (rng * 1664525 + 1013904223) >>> 0;
    return seed !== undefined ? rng / 0x100000000 : Math.random();
  };

  // Prefer keeping the clicked cell and its 8 neighbors mine-free
  const candidates: Array<[number, number]> = [];
  const fallback: Array<[number, number]> = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (r === safeR && c === safeC) continue;
      if (Math.abs(r - safeR) <= 1 && Math.abs(c - safeC) <= 1) {
        fallback.push([r, c]);
      } else {
        candidates.push([r, c]);
      }
    }
  }

  for (let i = candidates.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
  }
  for (let i = fallback.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [fallback[i], fallback[j]] = [fallback[j], fallback[i]];
  }

  const ordered = [...candidates, ...fallback];
  for (let i = 0; i < Math.min(mineCount, ordered.length); i++) {
    const [mr, mc] = ordered[i];
    board[mr][mc].hasMine = true;
  }

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (board[r][c].hasMine) continue;
      let count = 0;
      for (const [nr, nc] of neighbors(rows, cols, r, c)) {
        if (board[nr][nc].hasMine) count++;
      }
      board[r][c].adjacent = count;
    }
  }

  return {
    ...state,
    board,
    minesPlaced: true,
    status: 'playing',
  };
}

function revealFlood(board: MineCell[][], rows: number, cols: number, startR: number, startC: number): number {
  const stack: Array<[number, number]> = [[startR, startC]];
  let revealedNow = 0;

  while (stack.length > 0) {
    const [r, c] = stack.pop()!;
    const cell = board[r][c];
    if (cell.revealed || cell.flagged) continue;
    cell.revealed = true;
    cell.question = false;
    revealedNow++;

    if (!cell.hasMine && cell.adjacent === 0) {
      for (const [nr, nc] of neighbors(rows, cols, r, c)) {
        if (!board[nr][nc].revealed && !board[nr][nc].flagged) {
          stack.push([nr, nc]);
        }
      }
    }
  }

  return revealedNow;
}

export function revealMineCell(state: MinesweeperState, r: number, c: number, seed?: number): MinesweeperState {
  if (state.status === 'won' || state.status === 'lost') return state;
  if (r < 0 || r >= state.rows || c < 0 || c >= state.cols) return state;

  let cur = state;
  if (!cur.minesPlaced) {
    cur = placeMines(cur, r, c, seed);
  }

  const target = cur.board[r][c];
  if (target.revealed || target.flagged) return cur;

  const board = cloneBoard(cur.board);
  const cell = board[r][c];

  if (cell.hasMine) {
    cell.revealed = true;
    cell.exploded = true;
    // Reveal all mines on loss
    for (let rr = 0; rr < cur.rows; rr++) {
      for (let cc = 0; cc < cur.cols; cc++) {
        if (board[rr][cc].hasMine && !board[rr][cc].flagged) {
          board[rr][cc].revealed = true;
        }
      }
    }
    return {
      ...cur,
      board,
      status: 'lost',
    };
  }

  const delta = revealFlood(board, cur.rows, cur.cols, r, c);
  const totalSafe = cur.rows * cur.cols - cur.mineCount;
  const revealedCount = cur.revealedCount + delta;
  const won = revealedCount >= totalSafe;

  if (won) {
    // Auto-flag remaining mines on win like classic Win95
    for (let rr = 0; rr < cur.rows; rr++) {
      for (let cc = 0; cc < cur.cols; cc++) {
        if (board[rr][cc].hasMine) {
          board[rr][cc].flagged = true;
          board[rr][cc].question = false;
        }
      }
    }
  }

  return {
    ...cur,
    board,
    revealedCount,
    flagsUsed: won ? cur.mineCount : cur.flagsUsed,
    status: won ? 'won' : 'playing',
  };
}

export function toggleMineFlag(state: MinesweeperState, r: number, c: number): MinesweeperState {
  if (state.status === 'won' || state.status === 'lost') return state;
  if (r < 0 || r >= state.rows || c < 0 || c >= state.cols) return state;
  const target = state.board[r][c];
  if (target.revealed) return state;

  const board = cloneBoard(state.board);
  const cell = board[r][c];
  let flagsUsed = state.flagsUsed;

  if (!cell.flagged && !cell.question) {
    cell.flagged = true;
    flagsUsed++;
  } else if (cell.flagged) {
    cell.flagged = false;
    cell.question = true;
    flagsUsed = Math.max(0, flagsUsed - 1);
  } else {
    cell.question = false;
  }

  return {
    ...state,
    board,
    flagsUsed,
  };
}

export function chordMineCell(state: MinesweeperState, r: number, c: number): MinesweeperState {
  if (state.status !== 'playing') return state;
  const cell = state.board[r]?.[c];
  if (!cell || !cell.revealed || cell.adjacent <= 0) return state;

  const nbrs = neighbors(state.rows, state.cols, r, c);
  const flagCount = nbrs.filter(([nr, nc]) => state.board[nr][nc].flagged).length;
  if (flagCount !== cell.adjacent) return state;

  let next = state;
  for (const [nr, nc] of nbrs) {
    if (!next.board[nr][nc].revealed && !next.board[nr][nc].flagged) {
      next = revealMineCell(next, nr, nc);
      if (next.status === 'lost') break;
    }
  }
  return next;
}
