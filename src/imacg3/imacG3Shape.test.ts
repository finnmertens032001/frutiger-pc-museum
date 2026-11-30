import { describe, expect, test } from 'vitest';
import { G3_BODY_H, G3_D, G3_W, ringAt, seamAngle, skin } from './imacG3Shape';

describe('iMac G3 outline', () => {
  test('the front is 38.6 cm wide and the body 44.7 cm deep', () => {
    const f = ringAt(0);
    expect(f.a * 2).toBeCloseTo(G3_W, 3);
    expect(ringAt(0).z - ringAt(1).z).toBeCloseTo(G3_D, 5);
    expect(f.b * 2).toBeCloseTo(G3_BODY_H, 3);
  });

  test('it tapers to the rear like a teardrop, with no step', () => {
    let prev = ringAt(0);
    for (let s = 0.02; s <= 1; s += 0.02) {
      const r = ringAt(s);
      expect(r.a).toBeLessThanOrEqual(prev.a + 1e-9);
      expect(r.b).toBeLessThanOrEqual(prev.b + 1e-9);
      expect(prev.a - r.a).toBeLessThan(0.03);
      prev = r;
    }
    // half way back it is still most of its width; the rear is a blunt rounded end
    expect(ringAt(0.5).a / ringAt(0).a).toBeGreaterThan(0.8);
    expect(ringAt(0.9).a / ringAt(0).a).toBeGreaterThan(0.45);
    expect(ringAt(1).a).toBeLessThan(0.002);
  });

  test('the ice lower shell is a low band at the front and half the height at the rear tip', () => {
    const f = ringAt(0.1);
    expect((f.seam - (f.cy - f.b)) / (2 * f.b)).toBeLessThan(0.3);
    const r = ringAt(0.97);
    const part = (r.seam - (r.cy - r.b)) / (2 * r.b);
    expect(part).toBeGreaterThan(0.35);
    expect(part).toBeLessThan(0.65);
    expect(seamAngle(f)).toBeLessThan(0);
  });

  test('the top of the skin is the top of the cross-section', () => {
    const [x, y, z] = skin(0.3, Math.PI / 2);
    const r = ringAt(0.3);
    expect(x).toBeCloseTo(0, 6);
    expect(y).toBeCloseTo(r.cy + r.b, 6);
    expect(z).toBeCloseTo(r.z, 6);
  });
});
