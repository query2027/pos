import { useEffect } from "react";
import { useLocation } from "react-router";

const root = () => document.documentElement;

export function useChromeAutoHide() {
  const { pathname } = useLocation();
  useEffect(() => {
    root().dataset.chrome = "shown";
  }, [pathname]);
  useEffect(() => {
    let last = scrollY;
    let acc = 0;
    let raf = 0;
    const set = (v: "shown" | "hidden") => {
      if (root().dataset.chrome !== v) root().dataset.chrome = v;
    };
    const run = () => {
      raf = 0;
      const y = scrollY;
      const dy = y - last;
      last = y;
      if (root().dataset.kb === "open") return;
      const nearEnd = innerHeight + y >= document.documentElement.scrollHeight - 24;
      if (y < 80 || nearEnd) {
        acc = 0;
        return set("shown");
      }
      acc = Math.sign(dy) === Math.sign(acc) ? acc + dy : dy;
      if (acc > 36) set("hidden");
      else if (acc < -12) set("shown");
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(run);
    };
    addEventListener("scroll", onScroll, { passive: true });
    return () => {
      removeEventListener("scroll", onScroll);
      cancelAnimationFrame(raf);
      root().dataset.chrome = "shown";
    };
  }, []);
}

export function syncSystemBars() {
  const bg = getComputedStyle(root()).getPropertyValue("--bg").trim() || "#f2f2f7";
  let tags = document.querySelectorAll('meta[name="theme-color"]');
  if (!tags.length) {
    const m = document.createElement("meta");
    m.name = "theme-color";
    document.head.appendChild(m);
    tags = document.querySelectorAll('meta[name="theme-color"]');
  }
  tags.forEach((m, i) => {
    if (i > 0) return m.remove();
    m.removeAttribute("media");
    if (m.getAttribute("content") !== bg) m.setAttribute("content", bg);
  });
}

export type ImmersivePref = "auto" | "on" | "off";
const KEY = "pos.immersive";
export const immersiveSupported = () => typeof document !== "undefined" && !!document.documentElement.requestFullscreen && /Android/i.test(navigator.userAgent);

const isStandalone = () =>
  typeof matchMedia !== "undefined" &&
  (matchMedia("(display-mode: standalone)").matches ||
    matchMedia("(display-mode: fullscreen)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true);

export function getImmersivePref(): ImmersivePref {
  try {
    const v = localStorage.getItem(KEY);
    return v === "1" || v === "on" ? "on" : v === "0" || v === "off" ? "off" : "auto";
  } catch {
    return "auto";
  }
}

const TWA_KEY = "pos.twa";
function isTwa(): boolean {
  if (typeof document === "undefined") return false;
  try {
    if (sessionStorage.getItem(TWA_KEY) === "1") return true;
    const yes = document.referrer.startsWith("android-app://") || new URLSearchParams(location.search).get("source") === "twa";
    if (yes) sessionStorage.setItem(TWA_KEY, "1");
    return yes;
  } catch {
    return document.referrer.startsWith("android-app://");
  }
}

function getImmersive(): boolean {
  return immersiveSupported() && getImmersivePref() === "on";
}

async function enter() {
  if (document.fullscreenElement) return;
  try {
    await document.documentElement.requestFullscreen({ navigationUI: "hide" });
  } catch {}
}

let armed = false;
function arm() {
  if (armed) return;
  armed = true;
  const onTap = () => {
    if (!getImmersive()) return;
    void enter();
  };
  addEventListener("pointerup", onTap, { passive: true });
}

function refreshImmersive() {
  if (!immersiveSupported()) return;
  const on = getImmersive();
  root().dataset.immersive = on ? "on" : "off";
  if (on) arm();
  else if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
}

export function setImmersivePref(p: ImmersivePref) {
  try {
    localStorage.setItem(KEY, p);
  } catch {}
  refreshImmersive();
  if (getImmersive()) void enter();
}

export function initChrome() {
  if (isStandalone()) root().dataset.standalone = "";
  if (isTwa()) root().dataset.twa = "";
  refreshImmersive();
  syncSystemBars();
  const resync = () => requestAnimationFrame(syncSystemBars);
  matchMedia("(prefers-color-scheme: dark)").addEventListener?.("change", resync);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") resync();
  });
}
