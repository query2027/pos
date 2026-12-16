import { test } from "node:test";
import assert from "node:assert/strict";
import { spring, springTiming, springTo, springTransition } from "../../src/lib/ui/spring.ts";

// Pretend to be a browser with CSS linear() support (checked lazily on the first spring() call).
(globalThis as { CSS?: unknown }).CSS = { supports: () => true };

const FRAME = 1000 / 60;
const points = (easing: string) => easing.slice("linear(".length, -1).split(", ").map(Number);

test("spring() returns a linear() easing that starts at 0 and ends at rest", () => {
  const s = spring("snappy", 0);
  assert.match(s.easing, /^linear\(0, .*, 1\)$/);
  const p = points(s.easing);
  assert.ok(p.every(Number.isFinite));
  assert.equal(p[0], 0);
  assert.equal(p.at(-1), 1);
});

test("duration matches the evenly spaced sample points", () => {
  for (const preset of ["snappy", "bouncy", "gentle", "glide"] as const) {
    const s = spring(preset, 3);
    const p = points(s.easing);
    assert.equal(s.duration, Math.round((p.length - 1) * FRAME), preset);
  }
});

test("presets overshoot as designed", () => {
  const max = (preset: Parameters<typeof spring>[0]) => Math.max(...points(spring(preset, 0).easing));
  assert.ok(max("bouncy") > 1.03 && max("bouncy") < 1.1, `bouncy ${max("bouncy")}`);
  assert.ok(max("snappy") < 1.01, `snappy ${max("snappy")}`);
  assert.ok(max("glide") <= 1.001, `glide ${max("glide")}`);
});

test("release velocity carries into the first frame", () => {
  const first = (v: number) => points(spring("snappy", v).easing)[1];
  assert.ok(first(8) > first(2));
  assert.ok(first(2) > first(0));
  // Moving away from the target first: the curve dips below 0 before coming back.
  assert.ok(Math.min(...points(spring("gentle", -3).easing)) < 0);
});

test("velocity is clamped and invalid input falls back to rest", () => {
  assert.deepEqual(spring("snappy", 1000), spring("snappy", 24));
  assert.deepEqual(spring("snappy", Number.NaN), spring("snappy", 0));
  assert.deepEqual(springTo(0, 100, Number.NaN), spring("snappy", 0));
});

test("springTo() normalises px/ms velocity by the distance", () => {
  // 0.5 px/ms over 100 px is 5 travels per second (rounded to the nearest 0.25).
  assert.deepEqual(springTo(0, 100, 0.5, "bouncy"), spring("bouncy", 5));
  assert.deepEqual(springTo(100, 0, -0.5, "bouncy"), spring("bouncy", 5));
  // Almost no distance to travel: settle from rest.
  assert.deepEqual(springTo(50, 50.2, 3), spring("snappy", 0));
});

test("transition helpers format duration and easing", () => {
  const s = spring("glide", 0);
  assert.equal(springTiming(s), `${s.duration}ms ${s.easing}`);
  assert.equal(springTransition("transform", s), `transform ${s.duration}ms ${s.easing}`);
});
