import { syncSystemBars } from "./chrome";

type ThemePref = "auto" | "light" | "dark";
type TextPref = "default" | "large" | "larger";
export interface DisplayPrefs {
  theme: ThemePref;
  text: TextPref;
  contrast: boolean;
  reduceMotion: boolean;
}

const KEY = "pos.display";
const DEFAULTS: DisplayPrefs = {
  theme: "auto",
  text: "default",
  contrast: false,
  reduceMotion: false,
};

export function getDisplay(): DisplayPrefs {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || "{}") as Partial<DisplayPrefs>;
    return {
      theme: raw.theme === "light" || raw.theme === "dark" ? raw.theme : "auto",
      text: raw.text === "large" || raw.text === "larger" ? raw.text : "default",
      contrast: raw.contrast === true,
      reduceMotion: raw.reduceMotion === true,
    };
  } catch {
    return { ...DEFAULTS };
  }
}

export function applyDisplay(p: DisplayPrefs = getDisplay()) {
  const d = document.documentElement.dataset;
  if (p.theme === "auto") delete d.theme;
  else d.theme = p.theme;
  const scheme = p.theme === "auto" ? "light dark" : p.theme;
  document.querySelector('meta[name="color-scheme"]')?.setAttribute("content", scheme);
  if (p.text === "default") delete d.text;
  else d.text = p.text;
  if (p.contrast) d.contrast = "more";
  else delete d.contrast;
  if (p.reduceMotion) d.motion = "reduce";
  else delete d.motion;
  requestAnimationFrame(syncSystemBars);
}

export function setDisplay(patch: Partial<DisplayPrefs>): DisplayPrefs {
  const next = { ...getDisplay(), ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {}
  applyDisplay(next);
  return next;
}
