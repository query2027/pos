type NavIntent = "back" | "swiped" | "tab-next" | "tab-prev";
export type Enter = "push" | "fade" | NavIntent;

const INTENT_MS = 1200;
let intent: { kind: NavIntent; at: number } | null = null;
let firstScreen = true;

export function setNavIntent(kind: NavIntent) {
  intent = { kind, at: performance.now() };
}

export function setBackIntent() {
  if (intent?.kind === "swiped" && performance.now() - intent.at < INTENT_MS) return;
  setNavIntent("back");
}

export function arrival(push: boolean, pop: boolean): Enter {
  const fresh = intent && performance.now() - intent.at < INTENT_MS ? intent.kind : null;
  if (firstScreen) {
    firstScreen = false;
    return "fade";
  }
  if (fresh) return fresh;
  if (pop) return "back";
  return push ? "push" : "fade";
}

export function velocityTracker() {
  let samples: { v: number; t: number }[] = [];
  return {
    reset() {
      samples = [];
    },
    track(value: number) {
      const t = performance.now();
      samples.push({ v: value, t });
      while (samples.length > 2 && t - samples[0].t > 100) samples.shift();
    },
    velocity(): number {
      if (samples.length < 2) return 0;
      const a = samples[0];
      const b = samples[samples.length - 1];
      if (performance.now() - b.t > 80) return 0;
      return (b.v - a.v) / Math.max(1, b.t - a.t);
    },
  };
}

export function rubberBand(d: number, limit: number, k = 0.55): number {
  const s = Math.sign(d);
  const a = Math.abs(d);
  return s * (1 - 1 / ((a * k) / limit + 1)) * limit;
}

export function releaseDuration(distance: number, velocity: number, min = 180, max = 420): number {
  const v = Math.abs(velocity);
  if (v < 0.05) return max;
  return Math.round(Math.min(max, Math.max(min, (Math.abs(distance) / v) * 2)));
}

export function initTouchPress() {
  if (typeof document === "undefined") return;
  document.addEventListener("touchstart", () => {}, { passive: true });
}

// Desktop only: hero cards follow the pointer with a soft highlight (read from --mx / --my in CSS).
export function initPointerGlow() {
  if (typeof matchMedia !== "function" || !matchMedia("(hover: hover) and (pointer: fine)").matches) return;
  let frame = 0;
  let last: PointerEvent | null = null;
  const apply = () => {
    frame = 0;
    const e = last;
    const el = (e?.target as Element | null)?.closest?.(".hero") as HTMLElement | null;
    if (!e || !el) return;
    const r = el.getBoundingClientRect();
    el.style.setProperty("--mx", `${Math.round(e.clientX - r.left)}px`);
    el.style.setProperty("--my", `${Math.round(e.clientY - r.top)}px`);
  };
  document.addEventListener(
    "pointermove",
    (e) => {
      last = e;
      if (!frame) frame = requestAnimationFrame(apply);
    },
    { passive: true },
  );
}
