/**
 * Pure Klondike Solitaire state machine matching Windows 95 SOL.EXE rules.
 */

export type Suit = 'S' | 'H' | 'C' | 'D';
export type CardColor = 'red' | 'black';

export interface SolCard {
  id: string;
  suit: Suit;
  rank: number; // 1 (Ace) .. 13 (King)
  faceUp: boolean;
}

export interface SolitaireState {
  stock: SolCard[];
  waste: SolCard[];
  foundations: [SolCard[], SolCard[], SolCard[], SolCard[]];
  tableau: [SolCard[], SolCard[], SolCard[], SolCard[], SolCard[], SolCard[], SolCard[]];
  score: number;
  moves: number;
  drawCount: 1 | 3;
  won: boolean;
  history: string[]; // JSON snapshots for Undo
}

export type PileLocation =
  | { zone: 'waste' }
  | { zone: 'foundation'; index: number }
  | { zone: 'tableau'; col: number; cardIndex: number };

export function getCardColor(suit: Suit): CardColor {
  return suit === 'H' || suit === 'D' ? 'red' : 'black';
}

export function getRankLabel(rank: number): string {
  if (rank === 1) return 'A';
  if (rank === 11) return 'J';
  if (rank === 12) return 'Q';
  if (rank === 13) return 'K';
  return String(rank);
}

export function createDeck(seed?: number): SolCard[] {
  const suits: Suit[] = ['S', 'H', 'C', 'D'];
  const deck: SolCard[] = [];
  for (const suit of suits) {
    for (let rank = 1; rank <= 13; rank++) {
      deck.push({ id: `${suit}${rank}`, suit, rank, faceUp: false });
    }
  }
  // Fisher-Yates shuffle (deterministic if seed provided)
  let rngState = seed ?? Math.floor(Math.random() * 0x7fffffff);
  const nextRand = () => {
    rngState = (rngState * 1664525 + 1013904223) >>> 0;
    return rngState / 0x100000000;
  };
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor((seed !== undefined ? nextRand() : Math.random()) * (i + 1));
    const tmp = deck[i];
    deck[i] = deck[j];
    deck[j] = tmp;
  }
  return deck;
}

export function createNewSolitaireGame(drawCount: 1 | 3 = 1, seed?: number): SolitaireState {
  const deck = createDeck(seed);
  const tableau: SolitaireState['tableau'] = [[], [], [], [], [], [], []];
  let cursor = 0;

  for (let col = 0; col < 7; col++) {
    for (let row = 0; row <= col; row++) {
      const card = { ...deck[cursor++], faceUp: row === col };
      tableau[col].push(card);
    }
  }

  const stock = deck.slice(cursor).map((c) => ({ ...c, faceUp: false }));

  return {
    stock,
    waste: [],
    foundations: [[], [], [], []],
    tableau,
    score: 0,
    moves: 0,
    drawCount,
    won: false,
    history: [],
  };
}

function pushHistory(state: SolitaireState): string[] {
  const snapshot = JSON.stringify({
    stock: state.stock,
    waste: state.waste,
    foundations: state.foundations,
    tableau: state.tableau,
    score: state.score,
    moves: state.moves,
    won: state.won,
  });
  return [...state.history.slice(-24), snapshot];
}

export function undoSolitaire(state: SolitaireState): SolitaireState {
  if (state.history.length === 0) return state;
  const last = JSON.parse(state.history[state.history.length - 1]);
  return {
    ...state,
    ...last,
    history: state.history.slice(0, -1),
  };
}

export function drawFromStock(state: SolitaireState): SolitaireState {
  if (state.won) return state;
  const history = pushHistory(state);

  if (state.stock.length === 0) {
    if (state.waste.length === 0) return state;
    // Recycle waste back to stock
    const recycled = [...state.waste].reverse().map((c) => ({ ...c, faceUp: false }));
    return {
      ...state,
      stock: recycled,
      waste: [],
      score: Math.max(0, state.score - (state.drawCount === 1 ? 100 : 20)),
      moves: state.moves + 1,
      history,
    };
  }

  const count = Math.min(state.drawCount, state.stock.length);
  const nextStock = state.stock.slice(0, state.stock.length - count);
  const drawn = state.stock.slice(state.stock.length - count).reverse().map((c) => ({ ...c, faceUp: true }));

  return {
    ...state,
    stock: nextStock,
    waste: [...state.waste, ...drawn],
    moves: state.moves + 1,
    history,
  };
}

export function canPlaceOnFoundation(card: SolCard, foundationPile: SolCard[]): boolean {
  if (foundationPile.length === 0) {
    return card.rank === 1;
  }
  const top = foundationPile[foundationPile.length - 1];
  return top.suit === card.suit && card.rank === top.rank + 1;
}

export function canPlaceOnTableau(card: SolCard, tableauCol: SolCard[]): boolean {
  if (tableauCol.length === 0) {
    return card.rank === 13;
  }
  const top = tableauCol[tableauCol.length - 1];
  if (!top.faceUp) return false;
  return getCardColor(card.suit) !== getCardColor(top.suit) && card.rank === top.rank - 1;
}

function checkWon(foundations: SolitaireState['foundations']): boolean {
  return foundations.every((f) => f.length === 13);
}

export function moveCards(
  state: SolitaireState,
  from: PileLocation,
  to: { zone: 'foundation'; index: number } | { zone: 'tableau'; col: number }
): SolitaireState | null {
  if (state.won) return null;

  let moving: SolCard[] = [];
  if (from.zone === 'waste') {
    if (state.waste.length === 0) return null;
    moving = [state.waste[state.waste.length - 1]];
  } else if (from.zone === 'foundation') {
    const pile = state.foundations[from.index];
    if (!pile || pile.length === 0) return null;
    moving = [pile[pile.length - 1]];
  } else {
    const col = state.tableau[from.col];
    if (!col || from.cardIndex < 0 || from.cardIndex >= col.length) return null;
    if (!col[from.cardIndex].faceUp) return null;
    moving = col.slice(from.cardIndex);
  }

  if (moving.length === 0) return null;
  const lead = moving[0];

  if (to.zone === 'foundation') {
    if (moving.length !== 1) return null;
    if (from.zone === 'foundation' && from.index === to.index) return null;
    if (!canPlaceOnFoundation(lead, state.foundations[to.index])) return null;
  } else {
    if (from.zone === 'tableau' && from.col === to.col) return null;
    if (!canPlaceOnTableau(lead, state.tableau[to.col])) return null;
  }

  const history = pushHistory(state);
  const nextWaste = [...state.waste];
  const nextFoundations: SolitaireState['foundations'] = [
    [...state.foundations[0]],
    [...state.foundations[1]],
    [...state.foundations[2]],
    [...state.foundations[3]],
  ];
  const nextTableau: SolitaireState['tableau'] = [
    [...state.tableau[0]],
    [...state.tableau[1]],
    [...state.tableau[2]],
    [...state.tableau[3]],
    [...state.tableau[4]],
    [...state.tableau[5]],
    [...state.tableau[6]],
  ];

  let scoreDelta = 0;

  if (from.zone === 'waste') {
    nextWaste.pop();
    if (to.zone === 'tableau') scoreDelta += 5;
    if (to.zone === 'foundation') scoreDelta += 10;
  } else if (from.zone === 'foundation') {
    nextFoundations[from.index].pop();
    if (to.zone === 'tableau') scoreDelta -= 15;
  } else {
    nextTableau[from.col] = nextTableau[from.col].slice(0, from.cardIndex);
    const remaining = nextTableau[from.col];
    if (remaining.length > 0 && !remaining[remaining.length - 1].faceUp) {
      remaining[remaining.length - 1] = { ...remaining[remaining.length - 1], faceUp: true };
      scoreDelta += 5;
    }
    if (to.zone === 'foundation') scoreDelta += 10;
  }

  if (to.zone === 'foundation') {
    nextFoundations[to.index].push(lead);
  } else {
    nextTableau[to.col].push(...moving);
  }

  return {
    ...state,
    waste: nextWaste,
    foundations: nextFoundations,
    tableau: nextTableau,
    score: Math.max(0, state.score + scoreDelta),
    moves: state.moves + 1,
    won: checkWon(nextFoundations),
    history,
  };
}

export function autoMoveToFoundation(state: SolitaireState, from: PileLocation): SolitaireState | null {
  for (let i = 0; i < 4; i++) {
    const res = moveCards(state, from, { zone: 'foundation', index: i });
    if (res) return res;
  }
  return null;
}
