import { getCardColor, SolCard, Suit } from './solitaire';
import { FreeCellWindowState, HeartsWindowState } from './win95Types';

const SUITS: Suit[] = ['S', 'H', 'C', 'D'];

function createShuffledDeck(seed = Date.now()): SolCard[] {
  const deck: SolCard[] = [];
  for (const suit of SUITS) {
    for (let rank = 1; rank <= 13; rank++) {
      deck.push({ id: `${suit}${rank}`, suit, rank, faceUp: true });
    }
  }
  let s = seed >>> 0 || 1995;
  const nextRand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0xffffffff;
  };
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(nextRand() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

export function createFreeCellGame(seed = Date.now()): FreeCellWindowState {
  const deck = createShuffledDeck(seed);
  const columns: SolCard[][] = Array.from({ length: 8 }, () => []);
  deck.forEach((card, idx) => {
    columns[idx % 8].push(card);
  });
  return {
    columns,
    freecells: [null, null, null, null],
    foundations: [[], [], [], []],
    selected: null,
    moves: 0,
    won: false,
  };
}

export function canPlaceOnFreeCellFoundation(card: SolCard, pile: SolCard[]): boolean {
  if (pile.length === 0) return card.rank === 1;
  const top = pile[pile.length - 1];
  return top.suit === card.suit && card.rank === top.rank + 1;
}

export function canPlaceOnFreeCellColumn(card: SolCard, col: SolCard[]): boolean {
  if (col.length === 0) return true;
  const top = col[col.length - 1];
  return getCardColor(top.suit) !== getCardColor(card.suit) && card.rank === top.rank - 1;
}

export function moveFreeCellCard(
  state: FreeCellWindowState,
  from: { zone: 'col'; col: number } | { zone: 'free'; idx: number },
  to: { zone: 'col'; col: number } | { zone: 'free'; idx: number } | { zone: 'foundation'; idx: number }
): FreeCellWindowState | null {
  const card =
    from.zone === 'col'
      ? state.columns[from.col][state.columns[from.col].length - 1]
      : state.freecells[from.idx];
  if (!card) return null;

  const columns = state.columns.map((c) => [...c]);
  const freecells = [...state.freecells];
  const foundations: [SolCard[], SolCard[], SolCard[], SolCard[]] = [
    [...state.foundations[0]],
    [...state.foundations[1]],
    [...state.foundations[2]],
    [...state.foundations[3]],
  ];

  if (to.zone === 'free') {
    if (freecells[to.idx] !== null) return null;
    if (from.zone === 'col') columns[from.col].pop();
    else freecells[from.idx] = null;
    freecells[to.idx] = card;
  } else if (to.zone === 'foundation') {
    if (!canPlaceOnFreeCellFoundation(card, foundations[to.idx])) return null;
    if (from.zone === 'col') columns[from.col].pop();
    else freecells[from.idx] = null;
    foundations[to.idx].push(card);
  } else {
    if (from.zone === 'col' && from.col === to.col) return null;
    if (!canPlaceOnFreeCellColumn(card, columns[to.col])) return null;
    if (from.zone === 'col') columns[from.col].pop();
    else freecells[from.idx] = null;
    columns[to.col].push(card);
  }

  const won = foundations.every((f) => f.length === 13);
  return {
    columns,
    freecells,
    foundations,
    selected: null,
    moves: state.moves + 1,
    won,
  };
}

export function createHeartsGame(seed = Date.now()): HeartsWindowState {
  const deck = createShuffledDeck(seed);
  const playerHand = deck
    .slice(0, 13)
    .sort((a, b) => (a.suit === b.suit ? a.rank - b.rank : SUITS.indexOf(a.suit) - SUITS.indexOf(b.suit)));
  return {
    playerHand,
    trick: [],
    scores: [0, 0, 0, 0],
    round: 1,
    status: 'Select a card to lead the trick.',
  };
}

export function playHeartsCard(state: HeartsWindowState, cardIndex: number): HeartsWindowState {
  const chosen = state.playerHand[cardIndex];
  if (!chosen) return state;

  const nextHand = state.playerHand.filter((_, i) => i !== cardIndex);
  const aiSuits: Suit[] = ['S', 'H', 'C', 'D'];
  const aiSeats = ['West', 'North', 'East'];

  // Deterministic simple AI response cards for the 3 opponents
  const trick: Array<{ seat: string; card: SolCard }> = [{ seat: 'You', card: chosen }];
  aiSeats.forEach((seat, idx) => {
    const rank = ((chosen.rank + idx * 3 + state.round) % 13) + 1;
    const suit = (idx + state.round) % 4 === 0 ? chosen.suit : aiSuits[(idx + rank) % 4];
    trick.push({ seat, card: { id: `${seat}_${rank}_${suit}`, suit, rank, faceUp: true } });
  });

  // Determine trick winner among cards matching led suit (You led)
  const ledSuit = chosen.suit;
  const val = (r: number) => (r === 1 ? 14 : r);
  let winnerIdx = 0;
  let bestVal = val(chosen.rank);
  for (let i = 1; i < trick.length; i++) {
    if (trick[i].card.suit === ledSuit && val(trick[i].card.rank) > bestVal) {
      bestVal = val(trick[i].card.rank);
      winnerIdx = i;
    }
  }

  let pts = 0;
  for (const t of trick) {
    if (t.card.suit === 'H') pts += 1;
    if (t.card.suit === 'S' && t.card.rank === 12) pts += 13;
  }
  const scores: [number, number, number, number] = [...state.scores];
  scores[winnerIdx] += pts;

  const winnerName = trick[winnerIdx].seat;
  const done = nextHand.length === 0;
  return {
    playerHand: nextHand,
    trick,
    scores,
    round: state.round + 1,
    status: done
      ? `Hand complete! ${winnerName} took last trick. Click Deal for next hand.`
      : `${winnerName} won the trick (+${pts} pts).`,
  };
}
