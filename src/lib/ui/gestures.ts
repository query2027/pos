import { useEffect, useSyncExternalStore } from "react";
import { haptic, motionReduced } from "./perf";
import { setNavIntent, velocityTracker } from "./motion";
import { springTiming, springTo } from "./spring";

export interface GesturePrefs {
  edgeBack: boolean;
  tabSwipe: boolean;
  rowSwipe: boolean;
  longPress: boolean;
}
const KEY = "pos.gestures.v1";
const DEFAULTS: GesturePrefs = {
  edgeBack: true,
  tabSwipe: true,
  rowSwipe: true,
  longPress: true,
};

function read(): GesturePrefs {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || "{}");
    return {
      ...DEFAULTS,
      ...(v && typeof v === "object" ? pickBooleans(v) : {}),
    };
  } catch {
    return DEFAULTS;
  }
}
function pickBooleans(v: Record<string, unknown>): Partial<GesturePrefs> {
  const out: Partial<GesturePrefs> = {};
  for (const k of Object.keys(DEFAULTS) as (keyof GesturePrefs)[]) if (typeof v[k] === "boolean") out[k] = v[k];
  return out;
}

let prefs: GesturePrefs = typeof window === "undefined" ? DEFAULTS : read();
const listeners = new Set<() => void>();

export const getGestures = () => prefs;
export function setGestures(patch: Partial<GesturePrefs>): GesturePrefs {
  prefs = { ...prefs, ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(prefs));
  } catch {}
  listeners.forEach((l) => l());
  return prefs;
}
export function useGestures(): GesturePrefs {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => prefs,
    () => prefs,
  );
}

const BLOCKERS = ".sheet-root, .qs-root, .tour-root, .lightbox, .row-menu-root";
const NO_TAB_SWIPE =
  "input, textarea, select, [contenteditable='true'], .tabbar, .fab, .bulk-bar, .composer, .seg, .chips, [data-swipe-row], .qr, canvas, video, [data-no-swipe], [data-swipe-dismiss]";

export const isTouchDevice = () => typeof window !== "undefined" && ("ontouchstart" in window || navigator.maxTouchPoints > 0);

function isStandalone() {
  return matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}
function browserOwnsEdgeSwipe() {
  const ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.platform));
  return ios && !isStandalone();
}

function inHorizontalScroller(el: Element | null): boolean {
  for (let n = el; n && n !== document.body; n = n.parentElement) {
    if (n.scrollWidth > n.clientWidth + 2) {
      const o = getComputedStyle(n).overflowX;
      if (o === "auto" || o === "scroll") return true;
    }
  }
  return false;
}

function rafSetter(name: string, full: number) {
  const root = document.documentElement;
  let frame = 0;
  let value = 0;
  const paint = () => {
    frame = 0;
    root.style.setProperty(name, `${value.toFixed(1)}px`);
    root.style.setProperty(`${name}-p`, Math.min(1, Math.abs(value) / full).toFixed(3));
  };
  return {
    set(v: number) {
      value = v;
      if (!frame) frame = requestAnimationFrame(paint);
    },
    clear() {
      cancelAnimationFrame(frame);
      frame = 0;
      root.style.removeProperty(name);
      root.style.removeProperty(`${name}-p`);
    },
  };
}

const EDGE = 26;

const backButton = () => document.querySelector<HTMLButtonElement>(".page [data-back]");

/**
 * True when a touch at `x` belongs to the edge swipe-back gesture, so row and card swipes can leave it
 * alone instead of moving together with the page.
 */
export function inEdgeZone(x: number): boolean {
  return x <= EDGE && prefs.edgeBack && isTouchDevice() && !browserOwnsEdgeSwipe() && !!backButton() && !document.querySelector(BLOCKERS);
}

export function useEdgeSwipeBack() {
  const { edgeBack } = useGestures();
  useEffect(() => {
    if (!edgeBack || !isTouchDevice() || browserOwnsEdgeSwipe()) return;
    const root = document.documentElement;
    const edge = rafSetter("--edge", 90);
    const vt = velocityTracker();
    let startX = 0,
      startY = 0,
      t0 = 0,
      dx = 0,
      tracking = false,
      locked = false,
      armed = false,
      timer: ReturnType<typeof setTimeout> | undefined;

    const reset = () => {
      delete root.dataset.edge;
      root.removeAttribute("data-edge-armed");
      root.style.removeProperty("--edge-settle");
      edge.clear();
    };
    const onStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) return;
      const x = e.touches[0].clientX;
      if (x > EDGE || document.querySelector(BLOCKERS) || !backButton()) return;
      startX = x;
      startY = e.touches[0].clientY;
      t0 = performance.now();
      dx = 0;
      tracking = true;
      locked = false;
      armed = false;
      vt.reset();
      vt.track(0);
    };
    const onMove = (e: TouchEvent) => {
      if (!tracking) return;
      const mx = e.touches[0].clientX - startX;
      const my = e.touches[0].clientY - startY;
      if (!locked) {
        if (Math.abs(mx) < 8 && Math.abs(my) < 8) return;
        if (mx <= 0 || Math.abs(my) > Math.abs(mx)) {
          tracking = false;
          return;
        }
        locked = true;
        clearTimeout(timer);
        root.dataset.edge = "dragging";
      }
      if (e.cancelable) e.preventDefault();
      dx = Math.max(0, mx);
      const w = window.innerWidth;
      const nowArmed = dx > w * 0.33;
      if (nowArmed !== armed) {
        armed = nowArmed;
        root.toggleAttribute("data-edge-armed", armed);
        if (armed) haptic("nav");
      }
      vt.track(dx);
      edge.set(dx);
    };
    const onEnd = () => {
      if (!tracking) return;
      tracking = false;
      if (!locked) return;
      const v = dx / Math.max(1, performance.now() - t0);
      const go = armed || (v > 0.6 && dx > 50);
      root.dataset.edge = "settling";
      root.removeAttribute("data-edge-armed");
      const w = window.innerWidth;
      // The page keeps the finger's speed as it settles. The snappy spring covers ~90% of the way in about
      // 200 ms, which lines up with the back navigation below; the full curve is used (never squeezed into a
      // shorter duration) so the start speed really matches the finger.
      const settle = springTo(dx, go ? w : 0, vt.velocity(), "snappy");
      root.style.setProperty("--edge-settle", springTiming(settle));
      edge.set(go ? w : 0);
      clearTimeout(timer);
      timer = setTimeout(
        () => {
          if (go) {
            haptic("nav");
            setNavIntent("swiped");
            backButton()?.click();
          }
          requestAnimationFrame(reset);
        },
        motionReduced() ? 0 : go ? 200 : Math.max(320, Math.min(settle.duration, 560)),
      );
    };

    addEventListener("touchstart", onStart, { passive: true });
    addEventListener("touchmove", onMove, { passive: false });
    addEventListener("touchend", onEnd, { passive: true });
    addEventListener("touchcancel", onEnd, { passive: true });
    return () => {
      removeEventListener("touchstart", onStart);
      removeEventListener("touchmove", onMove);
      removeEventListener("touchend", onEnd);
      removeEventListener("touchcancel", onEnd);
      clearTimeout(timer);
      reset();
    };
  }, [edgeBack]);
}

const LEAN = 46;
const lean = (dx: number) => Math.sign(dx) * LEAN * (1 - 1 / (Math.abs(dx) / 160 + 1));

export function useTabSwipe(enabled: boolean, tabs: string[], current: number, go: (to: string) => void) {
  const { tabSwipe } = useGestures();
  const key = tabs.join("|");
  useEffect(() => {
    if (!enabled || !tabSwipe || current < 0 || !isTouchDevice()) return;
    const root = document.documentElement;
    const drag = rafSetter("--tab-drag", LEAN);
    const vt = velocityTracker();
    let shown = 0;
    let startX = 0,
      startY = 0,
      t0 = 0,
      dx = 0,
      tracking = false,
      locked = false,
      end = false,
      timer: ReturnType<typeof setTimeout> | undefined;

    const onStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) return;
      const x = e.touches[0].clientX;
      const target = e.target as Element | null;
      if (x < EDGE + 6 || x > window.innerWidth - EDGE - 6) return;
      if (document.querySelector(BLOCKERS) || target?.closest(NO_TAB_SWIPE) || inHorizontalScroller(target)) return;
      if (document.documentElement.dataset.pull) return;
      startX = x;
      startY = e.touches[0].clientY;
      t0 = performance.now();
      dx = 0;
      shown = 0;
      tracking = true;
      locked = false;
      vt.reset();
      vt.track(0);
    };
    const onMove = (e: TouchEvent) => {
      if (!tracking) return;
      const mx = e.touches[0].clientX - startX;
      const my = e.touches[0].clientY - startY;
      if (!locked) {
        if (Math.abs(mx) < 14 && Math.abs(my) < 14) return;
        if (Math.abs(mx) < Math.abs(my) * 1.8) {
          tracking = false;
          return;
        }
        const next = current + (mx < 0 ? 1 : -1);
        end = next < 0 || next >= tabs.length;
        locked = true;
        clearTimeout(timer);
        root.dataset.tabDrag = end ? "end" : mx < 0 ? "next" : "prev";
      }
      dx = mx;
      shown = end ? lean(dx) * 0.3 : lean(dx);
      vt.track(shown);
      drag.set(shown);
    };
    const onEnd = () => {
      if (!tracking) return;
      tracking = false;
      if (!locked) return;
      const v = Math.abs(dx) / Math.max(1, performance.now() - t0);
      const next = current + (dx < 0 ? 1 : -1);
      const go_ = !end && next >= 0 && next < tabs.length && (Math.abs(dx) > 96 || (v > 0.55 && Math.abs(dx) > 48));
      // The lean springs back carrying the finger's speed (a flick snaps, a slow drag eases home).
      const settle = springTo(shown, 0, vt.velocity(), go_ ? "snappy" : "bouncy");
      root.style.setProperty("--tab-settle", springTiming(settle));
      root.dataset.tabDrag = "settling";
      drag.set(0);
      clearTimeout(timer);
      timer = setTimeout(
        () => {
          delete root.dataset.tabDrag;
          root.style.removeProperty("--tab-settle");
          drag.clear();
        },
        motionReduced() ? 0 : Math.max(300, settle.duration),
      );
      if (go_) {
        haptic("nav");
        setNavIntent(dx < 0 ? "tab-next" : "tab-prev");
        go(tabs[next]);
      }
    };

    addEventListener("touchstart", onStart, { passive: true });
    addEventListener("touchmove", onMove, { passive: true });
    addEventListener("touchend", onEnd, { passive: true });
    addEventListener("touchcancel", onEnd, { passive: true });
    return () => {
      removeEventListener("touchstart", onStart);
      removeEventListener("touchmove", onMove);
      removeEventListener("touchend", onEnd);
      removeEventListener("touchcancel", onEnd);
      clearTimeout(timer);
      delete root.dataset.tabDrag;
      root.style.removeProperty("--tab-settle");
      drag.clear();
    };
  }, [enabled, tabSwipe, key, current, go]);
}
