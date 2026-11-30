/**
 * Pure Macintosh System 6 "Puzzle" Desk Accessory (15-tile sliding puzzle).
 */

export interface MacPuzzleState {
  tiles: number[]; // length 16, values 1..15 and 0 for empty space
  moves: number;
  solved: boolean;
}

export function isPuzzleSolved(tiles: number[]): boolean {
  for (let i = 0; i < 15; i++) {
    if (tiles[i] !== i + 1) return false;
  }
  return tiles[15] === 0;
}

export function createPuzzle(scrambleMoves = 40, seed?: number): MacPuzzleState {
  const tiles = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 0];
  let rng = seed ?? Math.floor(Math.random() * 0x7fffffff);
  const rand = () => {
    rng = (rng * 1664525 + 1013904223) >>> 0;
    return seed !== undefined ? rng / 0x100000000 : Math.random();
  };

  let emptyIdx = 15;
  let lastEmpty = -1;
  for (let step = 0; step < scrambleMoves; step++) {
    const r = Math.floor(emptyIdx / 4);
    const c = emptyIdx % 4;
    const nbrs: number[] = [];
    if (r > 0) nbrs.push((r - 1) * 4 + c);
    if (r < 3) nbrs.push((r + 1) * 4 + c);
    if (c > 0) nbrs.push(r * 4 + (c - 1));
    if (c < 3) nbrs.push(r * 4 + (c + 1));
    const filtered = nbrs.filter((n) => n !== lastEmpty);
    const pick = filtered[Math.floor(rand() * filtered.length)] ?? nbrs[0];
    tiles[emptyIdx] = tiles[pick];
    tiles[pick] = 0;
    lastEmpty = emptyIdx;
    emptyIdx = pick;
  }

  return {
    tiles,
    moves: 0,
    solved: isPuzzleSolved(tiles),
  };
}

export function movePuzzleTile(state: MacPuzzleState, index: number): MacPuzzleState {
  if (index < 0 || index >= 16) return state;
  const emptyIdx = state.tiles.indexOf(0);
  const r1 = Math.floor(index / 4);
  const c1 = index % 4;
  const r2 = Math.floor(emptyIdx / 4);
  const c2 = emptyIdx % 4;

  if (Math.abs(r1 - r2) + Math.abs(c1 - c2) !== 1) return state;

  const next = [...state.tiles];
  next[emptyIdx] = next[index];
  next[index] = 0;

  return {
    tiles: next,
    moves: state.moves + 1,
    solved: isPuzzleSolved(next),
  };
}
