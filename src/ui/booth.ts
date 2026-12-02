/**
 * Booth mode for fairs and projectors: cycles through the simulations marked with
 * `"booth": true` in meta.json, in fullscreen, with a title overlay. Any interaction pauses
 * the cycle; after BOOTH_IDLE_MS without interaction it moves on to the next simulation.
 * Leaving fullscreen (✕ button, Esc) ends booth mode (see `createFullscreen` in simPage).
 */
import { BOOTH_DWELL_MS, BOOTH_IDLE_MS } from "../config";
import { t, text } from "../i18n";
import { simulations } from "../registry";
import { parseRoute, simHref } from "../router";
import { el } from "./dom";

export const boothSims = simulations.filter((s) => s.meta.booth);

const INTERACTIONS = ["pointerdown", "keydown", "wheel"] as const;
const overlay = el("div", { class: "booth-overlay" });
let active = false;
let timer: number | undefined;

export function isBoothActive(): boolean {
  return active;
}

/** Must be called from a user gesture (click), which browsers require for fullscreen. */
export function startBooth() {
  if (active || boothSims.length === 0) return;
  active = true;
  // The whole page goes fullscreen, so it stays fullscreen while the simulations change.
  document.documentElement.requestFullscreen?.().catch(() => {}); // the CSS fullscreen still applies
  for (const type of INTERACTIONS) window.addEventListener(type, onInteraction, { capture: true, passive: true });
  document.body.append(overlay);
  showNext();
}

export function stopBooth() {
  if (!active) return;
  active = false;
  clearTimeout(timer);
  for (const type of INTERACTIONS) window.removeEventListener(type, onInteraction, { capture: true });
  overlay.remove();
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
}

/** Navigates to the booth simulation after the current one and schedules the next change. */
function showNext() {
  const route = parseRoute(location.hash);
  const current = route.page === "sim" ? boothSims.findIndex((s) => s.id === route.id) : -1;
  const entry = boothSims[(current + 1) % boothSims.length];
  const href = simHref(entry.id);
  // With a single booth simulation the hash doesn't change; remount anyway to restart it.
  if (location.hash === href) window.dispatchEvent(new HashChangeEvent("hashchange"));
  else location.hash = href;

  overlay.replaceChildren(el("strong", {}, text(entry.meta.title)), el("span", {}, t("booth.hint")));
  overlay.hidden = false;
  clearTimeout(timer);
  timer = window.setTimeout(showNext, BOOTH_DWELL_MS);
}

/** A visitor took over: pause cycling until nobody has touched anything for a while. */
function onInteraction() {
  overlay.hidden = true;
  clearTimeout(timer);
  timer = window.setTimeout(showNext, BOOTH_IDLE_MS);
}
