import { useEffect, useRef, type RefObject } from "react";
import { haptic } from "./perf";
import { inEdgeZone, isTouchDevice, useGestures } from "./gestures";
import { velocityTracker } from "./motion";
import { springTo, springTransition } from "./spring";

/**
 * Swipe a dismissible card sideways to throw it away, like a notification. The card follows the finger
 * with a slight rotation, flings off with the release velocity past a threshold (then calls `onDismiss`,
 * exactly as the close button would), and springs back otherwise. Touch only; the close button remains.
 */
export function useSwipeDismiss<T extends HTMLElement>(ref: RefObject<T | null>, onDismiss?: () => void) {
  const { rowSwipe } = useGestures();
  const cb = useRef(onDismiss);
  useEffect(() => {
    cb.current = onDismiss;
  }, [onDismiss]);
  const enabled = !!onDismiss && rowSwipe;

  useEffect(() => {
    const el = ref.current;
    if (!el || !enabled || !isTouchDevice()) return;
    const vt = velocityTracker();
    let id = -1;
    let x0 = 0;
    let y0 = 0;
    let dx = 0;
    let locked = false;
    let gone = false;
    let swallowUntil = 0;
    let restore: ReturnType<typeof setTimeout> | undefined;

    const paint = (x: number, transition: string) => {
      const w = el.offsetWidth || 320;
      const p = Math.min(1, Math.abs(x) / w);
      el.style.transition = transition;
      el.style.transform = x ? `translate3d(${x.toFixed(1)}px, 0, 0) rotate(${((x / w) * 3.5).toFixed(2)}deg)` : "";
      el.style.opacity = x ? (1 - p * 0.7).toFixed(3) : "";
    };

    const down = (e: PointerEvent) => {
      // A touch in the left edge strip belongs to swipe-back, so the card and the page never move together.
      if (e.pointerType === "mouse" || !e.isPrimary || gone || inEdgeZone(e.clientX)) return;
      id = e.pointerId;
      x0 = e.clientX;
      y0 = e.clientY;
      dx = 0;
      locked = false;
      vt.reset();
      vt.track(0);
    };
    const move = (e: PointerEvent) => {
      if (e.pointerId !== id) return;
      const mx = e.clientX - x0;
      const my = e.clientY - y0;
      if (!locked) {
        if (Math.abs(mx) < 10 && Math.abs(my) < 10) return;
        if (Math.abs(mx) < Math.abs(my) * 1.4) {
          id = -1;
          return;
        }
        locked = true;
        try {
          el.setPointerCapture(e.pointerId);
        } catch {}
        el.setAttribute("data-swiping", "");
      }
      dx = mx;
      vt.track(mx);
      paint(mx, "none");
    };
    const up = (e: PointerEvent) => {
      if (e.pointerId !== id) return;
      id = -1;
      if (!locked) return;
      locked = false;
      swallowUntil = performance.now() + 400;
      el.removeAttribute("data-swiping");
      const v = vt.velocity();
      const w = el.offsetWidth || 320;
      const fling = e.type !== "pointercancel" && (Math.abs(dx) > w * 0.38 || (Math.abs(v) > 0.55 && Math.abs(dx) > 36 && Math.sign(v) === Math.sign(dx)));
      if (fling) {
        gone = true;
        const to = Math.sign(dx) * (w + 48);
        const s = springTo(dx, to, v, "glide");
        paint(to, `${springTransition("transform", s)}, opacity ${Math.min(s.duration, 300)}ms ease-out`);
        haptic("tap");
        setTimeout(() => cb.current?.(), Math.min(240, s.duration));
        // If the screen keeps the card (the dismissal failed or is async), bring it back.
        clearTimeout(restore);
        restore = setTimeout(() => {
          if (!el.isConnected) return;
          gone = false;
          paint(0, `${springTransition("transform", springTo(to, 0, 0, "bouncy"))}, opacity 0.3s ease`);
        }, 1400);
      } else {
        const s = springTo(dx, 0, v, "bouncy");
        paint(0, `${springTransition("transform", s)}, opacity 0.25s ease`);
      }
    };
    const click = (e: MouseEvent) => {
      if (performance.now() < swallowUntil) {
        e.preventDefault();
        e.stopPropagation();
      }
    };

    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    el.addEventListener("click", click, true);
    return () => {
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      el.removeEventListener("click", click, true);
      clearTimeout(restore);
      el.removeAttribute("data-swiping");
      el.style.removeProperty("transition");
      el.style.removeProperty("transform");
      el.style.removeProperty("opacity");
    };
  }, [ref, enabled]);
}
