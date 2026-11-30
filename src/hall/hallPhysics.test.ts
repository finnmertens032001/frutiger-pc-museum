import { test } from 'vitest';
import assert from 'node:assert/strict';
import {
  createInitialPlayerState,
  groundHeightAt,
  resolveHallCollisions,
  stepPlayerPhysics,
  surfaceTypeAt,
} from './hallPhysics';

test('Player spawns on clear open center path facing North (-Z)', () => {
  const p = createInitialPlayerState();
  assert.equal(p.x, 0);
  assert.equal(p.yaw, 0);
  const resolved = resolveHallCollisions(p.x, p.z, p.y);
  assert.equal(resolved.x, p.x);
  assert.equal(resolved.z, p.z);
});

test('Sliding collision keeps player outside rounded Apple table & curved corners', () => {
  const pushedTable = resolveHallCollisions(-3.4, 4.2, 0);
  assert.ok(Math.abs(pushedTable.x - -3.4) >= 0.72);

  const cornerClamp = resolveHallCollisions(-12, -25, 0);
  assert.ok(cornerClamp.x > -7.5);
  assert.ok(cornerClamp.z > -19.5);
});

test('Surface detection distinguishes floor and grass carpet island', () => {
  assert.equal(surfaceTypeAt(0, 6), 'floor');
  assert.equal(surfaceTypeAt(3.6, -13.2), 'floor');
  assert.equal(surfaceTypeAt(-2.0, -12.6), 'grass');
  assert.equal(groundHeightAt(3.6, -13.2, 0), 0);
  assert.ok(groundHeightAt(-2.0, -12.6, 0) > 0);
});

test('Jump, gravity, crouch, and walking physics progress smoothly', () => {
  const p = createInitialPlayerState();
  stepPlayerPhysics(
    p,
    { forward: 1, strafe: 0, sprint: false, crouch: false, jumpJustPressed: true },
    0.016
  );
  assert.equal(p.grounded, false);
  assert.ok(p.y > 0);
  assert.ok(p.z < 12.6);

  // Simulate falling back down
  for (let i = 0; i < 60; i++) {
    stepPlayerPhysics(
      p,
      { forward: 0, strafe: 0, sprint: false, crouch: true, jumpJustPressed: false },
      0.016
    );
  }
  assert.equal(p.grounded, true);
  assert.equal(p.y, 0);
  assert.ok(p.eyeOffset < 1.25);
});

test('Central skylight area is open floor while twin South columns and lounge furniture collide', () => {
  const center = resolveHallCollisions(0, -5.8, 0);
  assert.equal(center.x, 0);
  assert.equal(center.z, -5.8);

  const leftCol = resolveHallCollisions(-4.4, 16.2, 0);
  assert.ok(Math.hypot(leftCol.x - -4.4, leftCol.z - 16.2) >= 1.25);

  const rightCol = resolveHallCollisions(4.4, 16.2, 0);
  assert.ok(Math.hypot(rightCol.x - 4.4, rightCol.z - 16.2) >= 1.25);

  const couch = resolveHallCollisions(0, 18.88, 0);
  assert.ok(couch.z < 18.88);
  assert.ok(groundHeightAt(0, 18.88, 0.48) >= 0.45);

  const dispenser = resolveHallCollisions(2.95, 19.05, 0);
  assert.ok(Math.hypot(dispenser.x - 2.95, dispenser.z - 19.05) >= 0.7);

  const floorLamp = resolveHallCollisions(-5.85, 8.4, 0);
  assert.ok(Math.hypot(floorLamp.x - -5.85, floorLamp.z - 8.4) >= 0.7);
});
