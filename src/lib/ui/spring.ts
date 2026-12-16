// Velocity-aware spring physics for gesture releases.
//
// A damped harmonic oscillator is simulated once per (preset, velocity) pair and sampled into a CSS
// `linear()` easing, so a release keeps the speed of the finger instead of restarting from rest the way a
// fixed cubic-bezier does. Results are cached; browsers without `linear()` get the closest cubic-bezier.

export type SpringPreset = "snappy" | "bouncy" | "gentle" | "glide";

interface Params {
  stiffness: number;
  damping: number;
  mass: number;
}

// Damping ratio in brackets: < 1 overshoots, 1 settles without overshoot.
const PRESETS: Record<SpringPreset, Params> = {
  snappy: { stiffness: 420, damping: 36, mass: 1 }, // ζ ≈ 0.88: quick, barely overshoots
  bouncy: { stiffness: 340, damping: 24, mass: 1 }, // ζ ≈ 0.65: playful settle
  gentle: { stiffness: 180, damping: 24, mass: 1 }, // ζ ≈ 0.89: soft and slower
  glide: { stiffness: 260, damping: 34, mass: 1 }, // ζ ≈ 1.05: carries momentum, no overshoot
};

const FALLBACK: Record<SpringPreset, string> = {
  snappy: "cubic-bezier(0.25, 0.9, 0.3, 1)",
  bouncy: "cubic-bezier(0.34, 1.4, 0.64, 1)",
  gentle: "cubic-bezier(0.32, 0.72, 0, 1)",
  glide: "cubic-bezier(0.2, 0.75, 0.3, 1)",
};

export interface Spring {
  /** CSS easing function. */
  easing: string;
  /** Duration in ms until the spring is visually at rest. */
  duration: number;
}

let linearOk: boolean | null = null;
function supportsLinear(): boolean {
  if (linearOk === null) {
    try {
      linearOk = typeof CSS !== "undefined" && typeof CSS.supports === "function" && CSS.supports("transition-timing-function", "linear(0, 1)");
    } catch {
      linearOk = false;
    }
  }
  return linearOk;
}

const cache = new Map<string, Spring>();
const FRAME = 1000 / 60;
const MAX_MS = 1400;

function simulate(p: Params, v0: number): Spring {
  let x = 0;
  let v = v0;
  const dt = 1 / 1000;
  const samples: number[] = [0];
  let t = 0;
  let nextSample = FRAME;
  while (t < MAX_MS) {
    // Semi-implicit Euler at 1 ms steps is stable for these stiffness values.
    const a = (-p.stiffness * (x - 1) - p.damping * v) / p.mass;
    v += a * dt;
    x += v * dt;
    t += 1;
    if (t >= nextSample) {
      samples.push(x);
      nextSample += FRAME;
    }
    if (Math.abs(x - 1) < 0.0015 && Math.abs(v) < 0.04) break;
  }
  // linear() spaces its points evenly, so the duration must be the sample count times the frame length
  // (the final resting point lands one frame after the last sample).
  const duration = Math.round(samples.length * FRAME);
  samples.push(1);
  const points = samples.map((s) => +s.toFixed(4)).join(", ");
  return { easing: `linear(${points})`, duration };
}

/**
 * A spring easing for a transition. `velocity` is normalised: units of the whole travel per second,
 * so 2 means "already moving at twice the distance per second towards the target".
 */
export function spring(preset: SpringPreset = "snappy", velocity = 0): Spring {
  const v = Number.isFinite(velocity) ? Math.max(-24, Math.min(24, Math.round(velocity * 4) / 4)) : 0;
  const key = `${preset}:${v}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const sim = simulate(PRESETS[preset], v);
  const out = supportsLinear() ? sim : { easing: FALLBACK[preset], duration: Math.round(Math.max(240, Math.min(560, sim.duration * 0.7))) };
  if (cache.size > 200) cache.clear();
  cache.set(key, out);
  return out;
}

/**
 * Spring from `from` to `to` (any unit, usually px) carrying a release velocity in units per ms,
 * the value `velocityTracker().velocity()` returns.
 */
export function springTo(from: number, to: number, velocityPerMs: number, preset: SpringPreset = "snappy"): Spring {
  const distance = to - from;
  if (Math.abs(distance) < 0.5 || !Number.isFinite(velocityPerMs)) return spring(preset, 0);
  return spring(preset, (velocityPerMs * 1000) / distance);
}

/** `420ms linear(...)`: duration and easing, for a CSS custom property used inside a `transition`. */
export function springTiming(s: Spring): string {
  return `${s.duration}ms ${s.easing}`;
}

/** `transform 420ms linear(...)` style shorthand. */
export function springTransition(property: string, s: Spring): string {
  return `${property} ${springTiming(s)}`;
}
