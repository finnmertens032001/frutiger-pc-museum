/**
 * Pure 1-bit ShufflePuck-style arcade air hockey mini-game for Macintosh Plus.
 */

export interface ShufflePuckState {
  width: number;
  height: number;
  puckX: number;
  puckY: number;
  puckVx: number;
  puckVy: number;
  playerX: number;
  playerY: number;
  aiX: number;
  aiY: number;
  playerScore: number;
  aiScore: number;
  winner: 'player' | 'ai' | null;
  paused: boolean;
}

export function createShufflePuck(): ShufflePuckState {
  return {
    width: 280,
    height: 220,
    puckX: 140,
    puckY: 110,
    puckVx: 95,
    puckVy: 135,
    playerX: 140,
    playerY: 192,
    aiX: 140,
    aiY: 28,
    playerScore: 0,
    aiScore: 0,
    winner: null,
    paused: false,
  };
}

export function movePlayerPaddle(state: ShufflePuckState, lx: number, ly: number): ShufflePuckState {
  const padR = 16;
  const minY = state.height * 0.55;
  const maxY = state.height - padR - 4;
  return {
    ...state,
    playerX: Math.max(padR + 4, Math.min(state.width - padR - 4, lx)),
    playerY: Math.max(minY, Math.min(maxY, ly)),
  };
}

export function stepShufflePuck(
  state: ShufflePuckState,
  dt: number
): { next: ShufflePuckState; hitPaddle: boolean; hitWall: boolean; scored: boolean } {
  if (state.winner || state.paused) {
    return { next: state, hitPaddle: false, hitWall: false, scored: false };
  }

  let { puckX, puckY, puckVx, puckVy, aiX, playerScore, aiScore } = state;
  let winner: ShufflePuckState['winner'] = state.winner;
  const { width, height, playerX, playerY, aiY } = state;
  const puckR = 7;
  const padR = 16;
  const goalW = 86;
  const goalLeft = (width - goalW) * 0.5;
  const goalRight = (width + goalW) * 0.5;

  // Move AI paddle smoothly toward puck X
  const aiSpeed = 145;
  const targetAiX = Math.max(padR + 6, Math.min(width - padR - 6, puckY < height * 0.65 ? puckX : width * 0.5));
  const dxAi = targetAiX - aiX;
  if (Math.abs(dxAi) > 1) {
    aiX += Math.sign(dxAi) * Math.min(Math.abs(dxAi), aiSpeed * dt);
  }

  puckX += puckVx * dt;
  puckY += puckVy * dt;

  let hitWall = false;
  let hitPaddle = false;
  let scored = false;

  // Side wall bounces
  if (puckX < puckR + 4) {
    puckX = puckR + 4;
    puckVx = Math.abs(puckVx);
    hitWall = true;
  } else if (puckX > width - puckR - 4) {
    puckX = width - puckR - 4;
    puckVx = -Math.abs(puckVx);
    hitWall = true;
  }

  // Top / bottom wall or goal
  if (puckY < puckR + 4) {
    if (puckX >= goalLeft && puckX <= goalRight) {
      playerScore++;
      scored = true;
      puckX = width * 0.5;
      puckY = height * 0.5;
      puckVx = (Math.random() > 0.5 ? 1 : -1) * 90;
      puckVy = 125;
      if (playerScore >= 7) winner = 'player';
    } else {
      puckY = puckR + 4;
      puckVy = Math.abs(puckVy);
      hitWall = true;
    }
  } else if (puckY > height - puckR - 4) {
    if (puckX >= goalLeft && puckX <= goalRight) {
      aiScore++;
      scored = true;
      puckX = width * 0.5;
      puckY = height * 0.5;
      puckVx = (Math.random() > 0.5 ? 1 : -1) * 90;
      puckVy = -125;
      if (aiScore >= 7) winner = 'ai';
    } else {
      puckY = height - puckR - 4;
      puckVy = -Math.abs(puckVy);
      hitWall = true;
    }
  }

  // Paddle collisions (Player & AI)
  const collidePaddle = (px: number, py: number, pushDir: number) => {
    const dx = puckX - px;
    const dy = puckY - py;
    const dist = Math.hypot(dx, dy);
    const minDist = puckR + padR;
    if (dist > 0 && dist < minDist) {
      const nx = dx / dist;
      const ny = dy / dist;
      puckX = px + nx * (minDist + 1);
      puckY = py + ny * (minDist + 1);
      const speed = Math.min(270, Math.max(150, Math.hypot(puckVx, puckVy) * 1.04));
      puckVx = nx * speed;
      puckVy = (Math.abs(ny) < 0.25 ? pushDir * 0.35 : ny) * speed;
      hitPaddle = true;
    }
  };

  collidePaddle(playerX, playerY, -1);
  collidePaddle(aiX, aiY, 1);

  return {
    next: {
      ...state,
      puckX,
      puckY,
      puckVx,
      puckVy,
      aiX,
      playerScore,
      aiScore,
      winner,
    },
    hitPaddle,
    hitWall,
    scored,
  };
}
