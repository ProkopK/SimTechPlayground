/**
 * Booth mode for fairs and projectors: cycles through the simulations marked with
 * `"booth": true` in meta.json, in fullscreen, with an overlay showing the title and a QR code
 * to open the simulation on a phone. Any interaction pauses the cycle; after BOOTH_IDLE_MS
 * without interaction it moves on to the next simulation.
 * Leaving fullscreen (✕ button, Esc) ends booth mode (see `createFullscreen` in simPage).
 */
import { BOOTH_DWELL_MS, BOOTH_IDLE_MS, SITE_URL } from "../config";
import { t, text } from "../i18n";
import { simulations, type SimEntry } from "../registry";
import { parseRoute, simHref } from "../router";
import { el } from "./dom";

export const boothSims = simulations.filter((s) => s.meta.booth);

const INTERACTIONS = ["pointerdown", "keydown", "wheel"] as const;
const overlay = el("div", { class: "booth-overlay" });
let active = false;
let timer: number | undefined;
let shown: SimEntry | undefined;
/** QR code renderer, loaded with the first start so the landing page stays small. */
let renderQr: ((data: string) => string) | undefined;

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
  if (!renderQr) {
    import("uqr")
      .then(({ renderSVG }) => {
        renderQr = (data) => renderSVG(data, { border: 2 });
        renderOverlay();
      })
      .catch(console.error); // the overlay still works without the QR code
  }
  show(0); // start with the current simulation, if it is a booth simulation
}

export function stopBooth() {
  if (!active) return;
  active = false;
  clearTimeout(timer);
  for (const type of INTERACTIONS) window.removeEventListener(type, onInteraction, { capture: true });
  overlay.remove();
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
}

/** Navigates `step` booth simulations forward (or back, if negative; 0 stays) and schedules the next change. */
function show(step = 1) {
  const route = parseRoute(location.hash);
  const current = route.page === "sim" ? boothSims.findIndex((s) => s.id === route.id) : -1;
  const n = boothSims.length;
  // From a page outside the cycle (current = -1), both directions start at an end of the list.
  const index = current === -1 ? (step >= 0 ? 0 : n - 1) : (((current + step) % n) + n) % n;
  shown = boothSims[index];
  const href = simHref(shown.id);
  // With a single booth simulation the hash doesn't change; remount anyway to restart it.
  if (location.hash === href) window.dispatchEvent(new HashChangeEvent("hashchange"));
  else location.hash = href;

  renderOverlay();
  overlay.hidden = false;
  clearTimeout(timer);
  timer = window.setTimeout(show, BOOTH_DWELL_MS);
}

function renderOverlay() {
  if (!shown) return;
  const info = el("div", { class: "booth-overlay__text" }, el("strong", {}, text(shown.meta.title)), el("span", {}, t("booth.hint")));
  if (!renderQr) return overlay.replaceChildren(info);
  // The SVG comes from our own URL constant, so innerHTML is safe here.
  const code = el("div", { class: "booth-overlay__qr" });
  code.innerHTML = renderQr(SITE_URL + simHref(shown.id));
  overlay.replaceChildren(info, el("figure", {}, code, el("figcaption", {}, t("booth.qr"))));
}

/**
 * ←/→ act as a remote control for booth staff: switch simulation and keep cycling.
 * Anything else means a visitor took over: pause cycling until nobody has touched anything for a while.
 */
function onInteraction(e: Event) {
  const typing = e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement || e.target instanceof HTMLTextAreaElement;
  if (e instanceof KeyboardEvent && !typing && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
    show(e.key === "ArrowRight" ? 1 : -1);
    return;
  }
  overlay.hidden = true;
  clearTimeout(timer);
  timer = window.setTimeout(show, BOOTH_IDLE_MS);
}
