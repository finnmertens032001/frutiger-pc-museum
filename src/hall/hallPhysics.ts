import { SurfaceType } from './hallTypes';

export interface RoundedBoxCollider {
  kind: 'rbox';
  cx: number;
  cz: number;
  halfW: number;
  halfD: number;
  radius: number;
  topY: number;
  /** Optional jumpable/steppable height limit */
  solidAbove?: boolean;
}

export interface CylinderCollider {
  kind: 'cylinder';
  cx: number;
  cz: number;
  radius: number;
  topY: number;
}

export type HallCollider = RoundedBoxCollider | CylinderCollider;

export const HALL_BOUNDS = {
  halfW: 7.45,
  halfD: 19.2,
  cornerRadius: 2.6,
};

export const PLAYER_RADIUS = 0.38;
export const EYE_STAND_HEIGHT = 1.62;
export const EYE_CROUCH_HEIGHT = 1.04;
export const GRAVITY = 21.0;
export const JUMP_VELOCITY = 6.4;

export const HALL_COLLIDERS: HallCollider[] = [
  // Table A (Apple)
  { kind: 'rbox', cx: -3.4, cz: 4.2, halfW: 0.72, halfD: 4.95, radius: 0.58, topY: 0.78 },
  // Table B (Windows / DOS)
  { kind: 'rbox', cx: 3.4, cz: 4.2, halfW: 0.72, halfD: 4.95, radius: 0.58, topY: 0.78 },
  // Floating backlit Apple & Microsoft brand fins behind tables
  { kind: 'rbox', cx: -5.55, cz: 4.2, halfW: 0.22, halfD: 1.75, radius: 0.18, topY: 3.1 },
  { kind: 'rbox', cx: 5.55, cz: 4.2, halfW: 0.22, halfD: 1.75, radius: 0.18, topY: 3.1 },
  // Curved sofa segments around grass rug at (-2.0, -12.6)
  { kind: 'cylinder', cx: -3.9, cz: -11.4, radius: 0.65, topY: 0.44 },
  { kind: 'cylinder', cx: -3.6, cz: -13.1, radius: 0.65, topY: 0.44 },
  { kind: 'cylinder', cx: -2.5, cz: -14.4, radius: 0.65, topY: 0.44 },
  { kind: 'cylinder', cx: -0.9, cz: -14.7, radius: 0.65, topY: 0.44 },
  // Pill coffee table in front of sofa
  { kind: 'rbox', cx: -2.0, cz: -12.2, halfW: 0.85, halfD: 0.48, radius: 0.36, topY: 0.44 },
  // Potted plants & twin South organic lattice columns
  { kind: 'cylinder', cx: -6.1, cz: -14.8, radius: 0.52, topY: 0.65 },
  { kind: 'cylinder', cx: 6.1, cz: -15.2, radius: 0.52, topY: 0.65 },
  { kind: 'cylinder', cx: -6.1, cz: 14.5, radius: 0.52, topY: 0.65 },
  { kind: 'cylinder', cx: 6.1, cz: 14.5, radius: 0.52, topY: 0.65 },
  { kind: 'cylinder', cx: -4.4, cz: 16.2, radius: 0.90, topY: 7.0 },
  { kind: 'cylinder', cx: 4.4, cz: 16.2, radius: 0.90, topY: 7.0 },
  // South Wall ergonomic couch, water dispenser, & side table
  { kind: 'rbox', cx: 0, cz: 18.88, halfW: 2.30, halfD: 0.72, radius: 0.44, topY: 0.48 },
  { kind: 'cylinder', cx: 2.95, cz: 19.05, radius: 0.36, topY: 1.48 },
  { kind: 'cylinder', cx: -2.85, cz: 19.0, radius: 0.46, topY: 0.56 },
  // Built-in East wall curved aquariums (protrude ~0.9m into hall)
  { kind: 'rbox', cx: 7.1, cz: -11.5, halfW: 0.75, halfD: 2.3, radius: 0.55, topY: 3.6 },
  { kind: 'rbox', cx: 7.1, cz: 11.5, halfW: 0.75, halfD: 2.3, radius: 0.55, topY: 3.6 },
  // Curved wall bench
  { kind: 'rbox', cx: 6.6, cz: -3.5, halfW: 0.52, halfD: 2.1, radius: 0.35, topY: 0.44 },
  // 4 Frutiger Aero standing floor lamps flanking gallery aisles
  { kind: 'cylinder', cx: -5.85, cz: 8.4, radius: 0.34, topY: 2.35 },
  { kind: 'cylinder', cx: -5.85, cz: -0.4, radius: 0.34, topY: 2.35 },
  { kind: 'cylinder', cx: 5.85, cz: 8.2, radius: 0.34, topY: 2.35 },
  { kind: 'cylinder', cx: 5.85, cz: -0.4, radius: 0.34, topY: 2.35 },
];

export interface PlayerBodyState {
  x: number;
  y: number; // feet elevation above main floor (0)
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  pitch: number;
  grounded: boolean;
  crouching: boolean;
  eyeOffset: number;
  walkPhase: number;
  stepDist: number;
}

export function createInitialPlayerState(): PlayerBodyState {
  return {
    x: 0,
    y: 0,
    z: 12.6,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw: 0, // facing -Z (down central gallery toward skylight tree & hills)
    pitch: -0.03,
    grounded: true,
    crouching: false,
    eyeOffset: EYE_STAND_HEIGHT,
    walkPhase: 0,
    stepDist: 0,
  };
}

export function surfaceTypeAt(x: number, z: number): SurfaceType {
  // Round grass carpet rug island at (-2.0, -12.6), radius 3.4
  const grassDx = x - -2.0;
  const grassDz = z - -12.6;
  if (grassDx * grassDx + grassDz * grassDz <= 3.35 * 3.35) {
    return 'grass';
  }
  return 'floor';
}

export function groundHeightAt(x: number, z: number, playerY = 0): number {
  let h = 0;

  // Grass carpet rug slight step-up (+0.04m)
  const grassDx = x - -2.0;
  const grassDz = z - -12.6;
  if (grassDx * grassDx + grassDz * grassDz <= 3.35 * 3.35) {
    h = Math.max(h, 0.04);
  }

  // Jumpable low furniture tops (planter rim, sofa, benches, coffee table)
  for (const c of HALL_COLLIDERS) {
    if (c.topY > 0.85) continue; // tables/walls not stepped onto unless jumped cleanly above
    if (playerY < c.topY - 0.14) continue;
    if (c.kind === 'cylinder') {
      const dx = x - c.cx;
      const dz = z - c.cz;
      if (dx * dx + dz * dz <= c.radius * c.radius) {
        h = Math.max(h, c.topY);
      }
    } else {
      const innerW = Math.max(0.01, c.halfW - c.radius);
      const innerD = Math.max(0.01, c.halfD - c.radius);
      const dx = Math.max(0, Math.abs(x - c.cx) - innerW);
      const dz = Math.max(0, Math.abs(z - c.cz) - innerD);
      if (dx * dx + dz * dz <= c.radius * c.radius) {
        h = Math.max(h, c.topY);
      }
    }
  }

  return h;
}

export function resolveHallCollisions(
  x: number,
  z: number,
  y: number,
  radius = PLAYER_RADIUS
): { x: number; z: number } {
  let px = x;
  let pz = z;

  // 1. Inside rounded hall perimeter (interior rounded-rectangle clamp)
  const innerW = HALL_BOUNDS.halfW - HALL_BOUNDS.cornerRadius - radius;
  const innerD = HALL_BOUNDS.halfD - HALL_BOUNDS.cornerRadius - radius;
  const maxR = HALL_BOUNDS.cornerRadius - radius;

  if (Math.abs(px) > innerW && Math.abs(pz) > innerD) {
    const sx = Math.sign(px) * innerW;
    const sz = Math.sign(pz) * innerD;
    const dx = px - sx;
    const dz = pz - sz;
    const dist = Math.hypot(dx, dz);
    if (dist > maxR && dist > 1e-6) {
      px = sx + (dx / dist) * maxR;
      pz = sz + (dz / dist) * maxR;
    }
  } else {
    const clampW = HALL_BOUNDS.halfW - radius;
    const clampD = HALL_BOUNDS.halfD - radius;
    if (px < -clampW) px = -clampW;
    if (px > clampW) px = clampW;
    if (pz < -clampD) pz = -clampD;
    if (pz > clampD) pz = clampD;
  }

  // 2. Push smoothly out of colliders whose topY is above steppable feet height
  for (let pass = 0; pass < 2; pass++) {
    for (const c of HALL_COLLIDERS) {
      if (y >= c.topY - 0.14) continue; // standing on top!
      if (c.kind === 'cylinder') {
        const dx = px - c.cx;
        const dz = pz - c.cz;
        const minD = c.radius + radius;
        const d2 = dx * dx + dz * dz;
        if (d2 < minD * minD) {
          const d = Math.sqrt(d2);
          if (d > 1e-6) {
            px = c.cx + (dx / d) * minD;
            pz = c.cz + (dz / d) * minD;
          } else {
            pz = c.cz + minD;
          }
        }
      } else {
        const innerBoxW = Math.max(0.01, c.halfW - c.radius);
        const innerBoxD = Math.max(0.01, c.halfD - c.radius);
        const clampedX = Math.max(c.cx - innerBoxW, Math.min(c.cx + innerBoxW, px));
        const clampedZ = Math.max(c.cz - innerBoxD, Math.min(c.cz + innerBoxD, pz));
        const dx = px - clampedX;
        const dz = pz - clampedZ;
        const minD = c.radius + radius;
        const d2 = dx * dx + dz * dz;
        if (d2 < minD * minD) {
          const d = Math.sqrt(d2);
          if (d > 1e-6) {
            px = clampedX + (dx / d) * minD;
            pz = clampedZ + (dz / d) * minD;
          } else {
            // Inside core rect: push along shallowest axis
            const ox = c.halfW + radius - Math.abs(px - c.cx);
            const oz = c.halfD + radius - Math.abs(pz - c.cz);
            if (ox < oz) {
              px = c.cx + Math.sign(px - c.cx || 1) * (c.halfW + radius);
            } else {
              pz = c.cz + Math.sign(pz - c.cz || 1) * (c.halfD + radius);
            }
          }
        }
      }
    }
  }

  return { x: px, z: pz };
}

export interface MoveInput {
  forward: number; // -1..1
  strafe: number; // -1..1
  sprint: boolean;
  crouch: boolean;
  jumpJustPressed: boolean;
}

export function stepPlayerPhysics(
  state: PlayerBodyState,
  input: MoveInput,
  dt: number
): { stepped: boolean; surface: SurfaceType; landed: boolean } {
  const clampedDt = Math.min(dt, 0.05);
  state.crouching = input.crouch;

  // Horizontal basis from yaw (yaw = 0 faces -Z)
  const sinY = Math.sin(state.yaw);
  const cosY = Math.cos(state.yaw);
  const fwdX = -sinY;
  const fwdZ = -cosY;
  const rightX = cosY;
  const rightZ = -sinY;

  let wishX = fwdX * input.forward + rightX * input.strafe;
  let wishZ = fwdZ * input.forward + rightZ * input.strafe;
  const wishLen = Math.hypot(wishX, wishZ);
  if (wishLen > 1) {
    wishX /= wishLen;
    wishZ /= wishLen;
  }

  const maxSpeed = input.crouch ? 2.6 : input.sprint ? 7.2 : 4.5;
  const targetVx = wishX * maxSpeed;
  const targetVz = wishZ * maxSpeed;

  const accel = state.grounded ? (wishLen > 0.05 ? 14 : 11) : 4.5;
  const alpha = 1 - Math.exp(-accel * clampedDt);
  state.vx += (targetVx - state.vx) * alpha;
  state.vz += (targetVz - state.vz) * alpha;

  if (input.jumpJustPressed && state.grounded) {
    state.vy = JUMP_VELOCITY;
    state.grounded = false;
  }

  state.vy -= GRAVITY * clampedDt;

  const prevX = state.x;
  const prevZ = state.z;
  const nextX = state.x + state.vx * clampedDt;
  const nextZ = state.z + state.vz * clampedDt;
  const nextY = state.y + state.vy * clampedDt;

  const resolved = resolveHallCollisions(nextX, nextZ, Math.max(state.y, nextY));
  state.x = resolved.x;
  state.z = resolved.z;

  const floorY = groundHeightAt(state.x, state.z, state.y);
  let landed = false;
  if (nextY <= floorY) {
    if (!state.grounded && state.vy < -2.2) landed = true;
    state.y = floorY;
    state.vy = 0;
    state.grounded = true;
  } else {
    state.y = nextY;
    state.grounded = false;
  }

  const targetEye = input.crouch ? EYE_CROUCH_HEIGHT : EYE_STAND_HEIGHT;
  state.eyeOffset += (targetEye - state.eyeOffset) * (1 - Math.exp(-12 * clampedDt));

  const movedDist = Math.hypot(state.x - prevX, state.z - prevZ);
  let stepped = false;
  if (state.grounded && movedDist > 0.001) {
    state.walkPhase += movedDist * 3.1;
    state.stepDist += movedDist;
    const stride = input.sprint ? 1.55 : 1.28;
    if (state.stepDist >= stride) {
      state.stepDist = 0;
      stepped = true;
    }
  } else {
    state.stepDist *= 0.85;
  }

  return {
    stepped,
    surface: surfaceTypeAt(state.x, state.z),
    landed,
  };
}

export interface TourWaypoint {
  x: number;
  z: number;
  lookX: number;
  lookY: number;
  lookZ: number;
  label: string;
}

export const GUIDED_TOUR_WAYPOINTS: TourWaypoint[] = [
  { x: 0, z: 12.2, lookX: 0, lookY: 1.8, lookZ: -6, label: 'Welcome to The Retro Computer Hall' },
  { x: -1.3, z: 7.6, lookX: -3.4, lookY: 1.05, lookZ: 7.6, label: '1986 Macintosh Plus — System 6.0.8' },
  { x: -1.3, z: 4.2, lookX: -3.4, lookY: 1.05, lookZ: 4.2, label: '2000 iMac G3 Ruby — Mac OS X Panther' },
  { x: -1.3, z: 0.8, lookX: -3.4, lookY: 1.05, lookZ: 0.8, label: '2002 iMac G4 Lamp — Mac OS X Puma' },
  { x: 1.3, z: 2.2, lookX: 3.4, lookY: 1.05, lookZ: 2.2, label: '1995 GoldStar 486 — Windows 95' },
  { x: 1.3, z: 4.2, lookX: 3.4, lookY: 1.05, lookZ: 4.2, label: '1994 486 DX2-66 — MS-DOS 6.22 and Windows 3.1' },
  { x: 1.3, z: 6.2, lookX: 3.4, lookY: 1.05, lookZ: 6.2, label: '1991 386DX PC — MS-DOS 6.22' },
  { x: -0.2, z: -8.6, lookX: -2.2, lookY: 1.1, lookZ: -13.2, label: 'Frutiger Aero Lounge & MSN Sculptures' },
  { x: 2.2, z: -9.5, lookX: 6.8, lookY: 1.8, lookZ: -11.5, label: 'Reef Aquariums & Eco-Vista' },
];
