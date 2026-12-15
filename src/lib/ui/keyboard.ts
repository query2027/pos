const EDITABLE = /^(INPUT|TEXTAREA)$/;
const NOT_TYPED = /^(checkbox|radio|range|color|file|button|submit|reset|image|hidden)$/i;

function isTypingTarget(el: Element | null): el is HTMLElement {
  if (!(el instanceof HTMLElement)) return false;
  if (el.isContentEditable) return true;
  if (!EDITABLE.test(el.tagName)) return false;
  return !(el instanceof HTMLInputElement && NOT_TYPED.test(el.type));
}

let started = false;

export function initKeyboard() {
  if (started || typeof window === "undefined") return;
  started = true;
  const root = document.documentElement;
  const vv = window.visualViewport;
  const touch = matchMedia("(pointer: coarse)");
  let frame = 0;

  const update = () => {
    frame = 0;
    const height = vv ? vv.height : window.innerHeight;
    const top = vv ? vv.offsetTop : 0;
    const typing = touch.matches && isTypingTarget(document.activeElement);
    const covered = Math.max(0, window.innerHeight - height - top);
    const kb = typing && covered > 60 ? Math.round(covered) : 0;
    root.style.setProperty("--vvh", `${Math.round(height)}px`);
    root.style.setProperty("--vv-top", `${Math.round(top)}px`);
    root.style.setProperty("--kb", `${kb}px`);
    if (typing) root.dataset.kb = "open";
    else delete root.dataset.kb;
  };
  const schedule = () => {
    if (!frame) frame = requestAnimationFrame(update);
  };

  vv?.addEventListener("resize", schedule);
  vv?.addEventListener("scroll", schedule);
  window.addEventListener("resize", schedule);
  window.addEventListener("orientationchange", () => setTimeout(schedule, 350));

  document.addEventListener("focusin", (e) => {
    schedule();
    const el = e.target as Element | null;
    if (!touch.matches || !isTypingTarget(el)) return;
    window.setTimeout(() => revealField(el), 320);
  });
  document.addEventListener("focusout", () => {
    window.setTimeout(schedule, 60);
  });

  document.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" || e.defaultPrevented || e.isComposing || !touch.matches) return;
    const el = e.target as HTMLElement | null;
    if (!(el instanceof HTMLInputElement) || NOT_TYPED.test(el.type) || !el.closest(".field") || el.closest("form")) return;
    const scope = el.closest(".sheet, main, [role='dialog']") ?? document.body;
    const fields = [...scope.querySelectorAll<HTMLElement>("input, textarea, select")].filter(
      (f) => isTypingTarget(f) && !f.matches(":disabled, [readonly]") && f.getClientRects().length > 0 && getComputedStyle(f).visibility === "visible",
    );
    const next = fields[fields.indexOf(el) + 1];
    e.preventDefault();
    if (next) next.focus();
    else el.blur();
  });

  update();
}

function revealField(el: HTMLElement) {
  if (!el.isConnected || document.activeElement !== el) return;
  const vv = window.visualViewport;
  const top = vv ? vv.offsetTop : 0;
  const bottom = top + (vv ? vv.height : window.innerHeight);
  const r = el.getBoundingClientRect();
  const margin = 24;
  if (r.top >= top + 64 && r.bottom <= bottom - margin) return;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.dataset.motion;
  el.scrollIntoView({ block: "center", behavior: reduce ? "auto" : "smooth" });
}
