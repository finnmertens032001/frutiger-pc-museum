/**
 * The outline of the 1998 iMac, as numbers: a rounded-square cross-section that shrinks from the
 * front face to the rear tip. Taken from the side, front and plan drawings (38.6 x 40.1 x 44.7 cm).
 * No three.js here, so the proportions are unit-tested.
 */
export const G3_W = 0.386;
export const G3_D = 0.447;
/** Height of the body itself; the flip-out foot lifts the front to the full 40.1 cm. */
export const G3_BODY_H = 0.37;
/** The body leans back on its foot by this much (radians). */
export const G3_TILT = 0.085;
/** Visible picture area of the 15" tube (4:3). */
export const G3_SCREEN_W = 0.28;
export const G3_SCREEN_H = 0.21;

const TIP_Y = 0.16;

function sstep(a: number, b: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

export interface Ring {
  /** Distance along the depth: +D/2 at the front face, -D/2 at the rear tip. */
  z: number;
  /** Half width and half height of the cross-section. */
  a: number;
  b: number;
  /** Height of the cross-section's centre above the body's underside datum. */
  cy: number;
  /** Superellipse exponent: higher is squarer. */
  n: number;
  /** Height of the line where the Bondi blue upper shell meets the ice lower shell. */
  seam: number;
}

/** The cross-section at s, where 0 is the front face and 1 the rear tip. */
export function ringAt(s: number): Ring {
  const t = Math.max(0, Math.min(1, s));
  const top = TIP_Y + (0.025 + G3_BODY_H - TIP_Y) * Math.pow(1 - Math.pow(t, 2.2), 0.62);
  const bottom = TIP_Y - (TIP_Y - 0.025) * Math.pow(1 - Math.pow(t, 7), 0.5);
  const a = (G3_W / 2) * (1 - 0.3 * sstep(0.1, 0.95, t)) * Math.pow(1 - Math.pow(t, 10), 0.5);
  return {
    z: G3_D / 2 - t * G3_D,
    a: Math.max(a, 0.0005),
    b: Math.max((top - bottom) / 2, 0.0005),
    cy: (top + bottom) / 2,
    n: 5.6 - 2.9 * Math.pow(t, 0.7),
    seam: 0.105 + 0.05 * t,
  };
}

/** A point of a superellipse: th = 0 is the right side, pi/2 the top. */
export function superPoint(a: number, b: number, n: number, th: number): [number, number] {
  const c = Math.cos(th);
  const s = Math.sin(th);
  const e = 2 / n;
  return [a * Math.sign(c) * Math.pow(Math.abs(c), e), b * Math.sign(s) * Math.pow(Math.abs(s), e)];
}

/** A point on the body's skin. */
export function skin(s: number, th: number): [number, number, number] {
  const r = ringAt(s);
  const [x, y] = superPoint(r.a, r.b, r.n, th);
  return [x, r.cy + y, r.z];
}

/** The angle at which a cross-section crosses the seam between the two shells (clamped to the section). */
export function seamAngle(r: Ring): number {
  const d = (r.seam - r.cy) / r.b;
  const v = Math.sign(d) * Math.pow(Math.min(1, Math.abs(d)), r.n / 2);
  return Math.asin(Math.max(-0.9995, Math.min(0.9995, v)));
}
