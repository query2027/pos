import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { warmApi } from "./lib/api";
import { applyPerf } from "./lib/ui/perf";
import { applyDisplay } from "./lib/ui/display";
import { initKeyboard } from "./lib/ui/keyboard";
import { loadDictionary, setDictionaryLoader } from "./lib/i18n";
import { initSounds } from "./lib/ui/sound";
import { initChrome } from "./lib/ui/chrome";
import { initPointerGlow, initTouchPress } from "./lib/ui/motion";
import { initPressPhysics } from "./lib/ui/press";
import { startAppUpdates } from "./lib/sync/appUpdate";
import "./styles/global.css";

applyPerf();
applyDisplay();
initKeyboard();
initSounds();
initPointerGlow();
initChrome();
initTouchPress();
initPressPhysics();
warmApi();

setDictionaryLoader(() => import("./i18n/hi.json").then((m) => m.default as Record<string, string>));

function render() {
  createRoot(document.getElementById("root")!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
void loadDictionary().then(render, render);

startAppUpdates();
