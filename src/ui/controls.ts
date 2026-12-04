/**
 * Builds the control panel from a simulation's `params` and `presets` using lil-gui:
 * range → slider, select → dropdown, boolean → toggle, button → button.
 */
import GUI, { type Controller } from "lil-gui";
import { t, text } from "../i18n";
import type { Runner } from "../runner/runner";
import { el } from "./dom";

export function createControls(
  container: HTMLElement,
  toolbarContainer: HTMLElement,
  runner: Runner,
  extraButtons: HTMLElement[] = [],
) {
  const { sim, values } = runner;
  const root = el("div", { class: "sim-controls" });
  container.append(root);

  // Pause/resume and reset as small icon buttons floating over the simulation.
  const pauseBtn = el("button", { class: "btn btn--icon" });
  const resetBtn = iconButton("↺", t("sim.reset"));
  // ︎ asks for the plain text glyph instead of a colored emoji.
  const updatePause = () =>
    setIcon(pauseBtn, runner.paused ? "▶︎" : "⏸︎", t(runner.paused ? "sim.resume" : "sim.pause"));
  pauseBtn.addEventListener("click", () => {
    runner.paused = !runner.paused;
    updatePause();
  });
  resetBtn.addEventListener("click", () => runner.reset());
  updatePause();
  const toolbar = el("div", { class: "sim-toolbar" }, pauseBtn, resetBtn, ...extraButtons);
  toolbarContainer.append(toolbar);

  const gui = new GUI({ container: root, title: t("sim.controls") });
  const refresh = () => gui.controllersRecursive().forEach((c) => c.updateDisplay());

  if (sim.presets) {
    const choice = { preset: runner.preset ?? "" }; // keeps the choice when the controls are rebuilt
    const options: Record<string, string> = { "–": "" };
    for (const [key, preset] of Object.entries(sim.presets)) options[text(preset.label)] = key;
    gui
      .add(choice, "preset", options)
      .name(t("sim.preset"))
      .onChange((key: string) => {
        if (!key) return;
        runner.applyPreset(key);
        refresh();
      });
  }

  for (const [key, param] of Object.entries(sim.params ?? {})) {
    const label = text(param.label);
    switch (param.type) {
      case "range":
        sliderWheel(
          gui
            .add(values, key, param.min, param.max, param.step)
            .name(label)
            .onChange((v: number) => runner.setValue(key, v)),
          param.min,
          param.max,
          param.step,
        );
        break;
      case "select": {
        // lil-gui wants { label: value } for labelled options, or a plain array.
        const options = Array.isArray(param.options)
          ? param.options
          : Object.fromEntries(Object.entries(param.options).map(([value, l]) => [text(l), value]));
        gui
          .add(values, key, options)
          .name(label)
          .onChange((v: unknown) => runner.setValue(key, v));
        break;
      }
      case "boolean":
        gui
          .add(values, key)
          .name(label)
          .onChange((v: boolean) => runner.setValue(key, v));
        break;
      case "button":
        gui
          .add({ run: () => (runner.runAction(key), refresh()) }, "run")
          .name(label);
        break;
    }
  }

  const speed = { speed: runner.speed };
  const maxSpeed = sim.maxSpeed ?? 5;
  sliderWheel(
    gui
      .add(speed, "speed", 0.1, maxSpeed, 0.1)
      .name(`${t("sim.speed")} ×`)
      .onChange((v: number) => (runner.speed = v)),
    0.1,
    maxSpeed,
    0.1,
  );

  return {
    dispose() {
      gui.destroy();
      root.remove();
      toolbar.remove();
    },
  };
}

/** Wheel notches needed to sweep a slider from min to max. */
const WHEEL_NOTCHES = 25;
/** Pixels of (touchpad) scrolling that count as one notch. */
const WHEEL_PIXELS_PER_NOTCH = 50;

/**
 * Replaces lil-gui's wheel handling on a slider. lil-gui moves by `step × deltaY`, and
 * browsers report ~50–120 px per mouse wheel notch, so one notch jumped from min to max.
 * Here one notch (or 50 px of touchpad scrolling) moves ~1/25 of the range, snapped to `step`.
 */
function sliderWheel(controller: Controller, min: number, max: number, step?: number) {
  const range = max - min;
  const notch = step ? step * Math.max(1, Math.round(range / step / WHEEL_NOTCHES)) : range / WHEEL_NOTCHES;
  let pixels = 0;
  // Capture phase on an ancestor, so lil-gui's own listener on the widget never sees the event.
  controller.domElement.addEventListener(
    "wheel",
    (e) => {
      if (!(e.target as Element).closest(".lil-widget")) return;
      e.preventDefault();
      e.stopPropagation();
      const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : -e.deltaY;
      // deltaMode 0 = pixels; lines/pages are always whole notches.
      pixels += e.deltaMode === 0 ? delta : Math.sign(delta) * WHEEL_PIXELS_PER_NOTCH;
      if (Math.abs(pixels) < WHEEL_PIXELS_PER_NOTCH) return;
      const direction = Math.sign(pixels);
      pixels = 0;
      let value = (controller.getValue() as number) + direction * notch;
      if (step) value = min + Math.round((value - min) / step) * step;
      value = Math.min(max, Math.max(min, value));
      controller.setValue(Number(value.toPrecision(12))); // drop float noise like 0.30000000000000004
    },
    { capture: true, passive: false },
  );
}

/** A small round button showing only an icon; the label is its tooltip and accessible name. */
export function iconButton(icon: string, label: string): HTMLButtonElement {
  const button = el("button", { class: "btn btn--icon" });
  setIcon(button, icon, label);
  return button;
}

export function setIcon(button: HTMLElement, icon: string, label: string) {
  button.textContent = icon;
  button.title = label;
  button.setAttribute("aria-label", label);
}
