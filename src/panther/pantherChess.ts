// Playable Chess engine for Mac OS X 10.3 Panther Chess.app

export function createInitialChessBoard(): string[][] {
  return [
    ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'],
    ['p', 'p', 'p', 'p', 'p', 'p', 'p', 'p'],
    ['', '', '', '', '', '', '', ''],
    ['', '', '', '', '', '', '', ''],
    ['', '', '', '', '', '', '', ''],
    ['', '', '', '', '', '', '', ''],
    ['P', 'P', 'P', 'P', 'P', 'P', 'P', 'P'],
    ['R', 'N', 'B', 'Q', 'K', 'B', 'N', 'R'],
  ];
}

export function isWhitePiece(p: string): boolean {
  return Boolean(p) && p === p.toUpperCase();
}

export function canMoveChessPiece(
  board: string[][],
  fr: number,
  fc: number,
  tr: number,
  tc: number
): boolean {
  if (fr === tr && fc === tc) return false;
  const piece = board[fr]?.[fc];
  if (!piece) return false;
  const target = board[tr]?.[tc];
  const white = isWhitePiece(piece);
  if (target && isWhitePiece(target) === white) return false;

  const dr = tr - fr;
  const dc = tc - fc;
  const adr = Math.abs(dr);
  const adc = Math.abs(dc);

  const pathClear = (): boolean => {
    const sr = Math.sign(dr);
    const sc = Math.sign(dc);
    let r = fr + sr;
    let c = fc + sc;
    while (r !== tr || c !== tc) {
      if (board[r][c]) return false;
      r += sr;
      c += sc;
    }
    return true;
  };

  switch (piece.toUpperCase()) {
    case 'P': {
      const dir = white ? -1 : 1;
      const startRow = white ? 6 : 1;
      if (dc === 0 && !target) {
        if (dr === dir) return true;
        if (fr === startRow && dr === dir * 2 && !board[fr + dir][fc]) return true;
      }
      if (adc === 1 && dr === dir && Boolean(target)) return true;
      return false;
    }
    case 'N':
      return (adr === 2 && adc === 1) || (adr === 1 && adc === 2);
    case 'B':
      return adr === adc && pathClear();
    case 'R':
      return (dr === 0 || dc === 0) && pathClear();
    case 'Q':
      return (dr === 0 || dc === 0 || adr === adc) && pathClear();
    case 'K':
      return adr <= 1 && adc <= 1;
    default:
      return false;
  }
}

export function makeChessMoveWithAi(
  board: string[][],
  fr: number,
  fc: number,
  tr: number,
  tc: number
): { board: string[][]; status: string } | null {
  if (!canMoveChessPiece(board, fr, fc, tr, tc)) return null;
  const next = board.map((row) => [...row]);
  const piece = next[fr][fc];
  next[fr][fc] = '';
  next[tr][tc] = piece === 'P' && tr === 0 ? 'Q' : piece;

  // Check if black King captured
  if (!next.some((row) => row.includes('k'))) {
    return { board: next, status: 'Checkmate! White wins.' };
  }

  // Simple AI black response: prioritize captures, then center advance
  const candidates: Array<{ fr: number; fc: number; tr: number; tc: number; score: number }> = [];
  const pieceVal: Record<string, number> = { P: 10, N: 30, B: 30, R: 50, Q: 90, K: 900 };
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = next[r][c];
      if (!p || isWhitePiece(p)) continue;
      for (let nr = 0; nr < 8; nr++) {
        for (let nc = 0; nc < 8; nc++) {
          if (!canMoveChessPiece(next, r, c, nr, nc)) continue;
          const cap = next[nr][nc];
          let score = cap ? pieceVal[cap.toUpperCase()] ?? 10 : 0;
          score += (nr - r) * 1.5;
          if (nc >= 2 && nc <= 5 && nr >= 2 && nr <= 5) score += 2;
          candidates.push({ fr: r, fc: c, tr: nr, tc: nc, score });
        }
      }
    }
  }
  if (candidates.length === 0) {
    return { board: next, status: 'White wins — Black has no legal moves!' };
  }
  candidates.sort((a, b) => b.score - a.score);
  const top = candidates[0];
  const aiPiece = next[top.fr][top.fc];
  next[top.fr][top.fc] = '';
  next[top.tr][top.tc] = aiPiece === 'p' && top.tr === 7 ? 'q' : aiPiece;

  if (!next.some((row) => row.includes('K'))) {
    return { board: next, status: 'Checkmate! Computer wins.' };
  }
  return { board: next, status: 'Your turn (White).' };
}
