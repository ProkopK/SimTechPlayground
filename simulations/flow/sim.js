// @ts-check
/**
 * Wind tunnel: air flows from left to right around obstacles. Behind a cylinder, vortices
 * detach alternately from the top and bottom: the Kármán vortex street. Draw your own
 * obstacles with the mouse or a finger (right mouse button or the eraser toggle erases).
 *
 * Method: Lattice Boltzmann (D2Q9, BGK collision). Instead of solving the Navier–Stokes
 * equations directly, each grid cell stores how many fluid "particles" move in each of
 * 9 directions. Every step they (1) stream to the neighboring cell and (2) collide, i.e.
 * relax towards the local equilibrium. Density and velocity follow from these populations.
 * A Smagorinsky turbulence model adds viscosity where the flow is strongly sheared, which
 * keeps low viscosities (high Reynolds numbers) stable.
 *
 * Boundaries: inlet on the left (equilibrium with the wind speed), outlet on the right (zero
 * gradient), free-slip walls at the top and bottom (air slides along them without friction).
 * Two kinds of smoke show the flow: particles that drift with it, and dye stripes injected at
 * the inlet (semi-Lagrangian MacCormack advection, little blur).
 *
 * All quantities are in lattice units: cell size 1, time step 1, speeds in cells per step.
 */
import { blueWhiteRed, drawGrid, smoke, viridis } from "../../src/lib";

const W = 250; // world size: the channel is 2.5 times as long as it is high (as is the grid)
const H = 100;

// The 9 lattice directions (x right, y down), their weights, and helpers.
const EX = [0, 1, 0, -1, 0, 1, -1, -1, 1];
const EY = [0, 0, 1, 0, -1, 1, 1, -1, -1];
const WEIGHT = [4 / 9, 1 / 9, 1 / 9, 1 / 9, 1 / 9, 1 / 36, 1 / 36, 1 / 36, 1 / 36];
const OPPOSITE = [0, 3, 4, 1, 2, 7, 8, 5, 6]; // reversed direction (bounce-back at obstacles)
const MIRROR_Y = [0, 1, 4, 3, 2, 8, 7, 6, 5]; // y component flipped (free-slip at top/bottom)

const REF_NY = 64; // grid height the viscosity slider refers to (same Reynolds number at every resolution)
// The method only works well for speeds well below the lattice speed of sound c_s = 1/√3 ≈ 0.58.
// In a narrow gap the flow can get much faster than the wind; there the speed used for the
// collision is capped. Not exact physics, but it keeps the simulation stable and in real time.
const MAX_SPEED = 0.3;
// Smagorinsky turbulence model (LES): eddies smaller than one cell can't be resolved, so cells
// with strong shear get extra viscosity. C_s ≈ 0.1–0.2 is the usual range; this is 18·√2·C_s².
const SMAGORINSKY = 18 * Math.SQRT2 * 0.15 * 0.15;
const TRACERS = 800; // smoke particles
const DYE_EVERY = 4; // advect the smoke stripes only every 4th step (with 4× the time step), it's expensive
const STRIPES = 10; // smoke stripes at the inlet
const FORCE_SMOOTHING = 0.01; // exponential moving average for the forces
// Forces are shown relative to the dynamic pressure at this wind speed, so more wind = longer arrows.
const FORCE_REF_WIND = 0.1;
const ARROW_SCALE = 0.5; // arrow length in world units per force unit
const ARROW_MAX = 80;
const DRAG_COLOR = "#3b82f6"; // close to the chart's line colors
const LIFT_COLOR = "#f76707";

/**
 * @typedef {object} State
 * @property {number} nx
 * @property {number} ny
 * @property {Float32Array} f       populations after collision, layout f[q·N + cell]
 * @property {Float32Array} fNext   second buffer for the next step
 * @property {Uint8Array} solid     1 = obstacle cell
 * @property {Float32Array} rho     density per cell
 * @property {Float32Array} ux      velocity per cell (x)
 * @property {Float32Array} uy      velocity per cell (y)
 * @property {Float64Array} fin     scratch: incoming populations of one cell
 * @property {Float32Array} dye     smoke stripe concentration 0..1
 * @property {Float32Array} dyeTmp  buffers for the MacCormack advection
 * @property {Float32Array} dyeNext
 * @property {Float32Array} show    scratch buffer for drawing (NaN = obstacle)
 * @property {Float32Array} tracers particle positions in cell units [x0, y0, x1, y1, ...]
 * @property {number} size          vertical extent of the obstacles in cells (for Re), 0 = none
 * @property {number} cx            center of the obstacles in cells (where the arrows start)
 * @property {number} cy
 * @property {Int32Array} links    fluid cell → obstacle links as 9·cell + direction (for the force)
 * @property {boolean} wallsChanged recompute size, center and links in the next step
 * @property {number} fx            force on the obstacles (smoothed, lattice units)
 * @property {number} fy
 * @property {number} steps
 * @property {{ x: number, y: number } | null} brush  last pointer position while drawing (cells)
 */

/** A scenario: an obstacle plus wind and viscosity that show it at its best. */
function scenario(/** @type {string} */ de, /** @type {string} */ en, /** @type {string} */ shape, /** @type {number} */ wind, /** @type {number} */ viscosity) {
  return {
    label: { de, en },
    params: { wind, viscosity },
    state: (/** @type {import("../../src/types").Values} */ p) => createState(p, shape),
  };
}

/** @type {import("../../src/types").Simulation2D<State>} */
export default {
  renderer: "2d",
  world: { width: W, height: H },
  stepsPerSecond: 240,
  maxSpeed: 3,
  maxStepsPerFrame: 12,

  params: {
    wind: {
      type: "range", min: 0.02, max: 0.15, step: 0.005, value: 0.1,
      label: { de: "Windgeschwindigkeit", en: "Wind speed" },
    },
    viscosity: {
      type: "range", min: 0.004, max: 0.1, step: 0.001, value: 0.012,
      label: { de: "Viskosität (Zähigkeit)", en: "Viscosity" },
    },
    view: {
      type: "select",
      options: {
        vorticity: { de: "Wirbelstärke", en: "Vorticity" },
        smoke: { de: "Rauchfäden", en: "Smoke lines" },
        speed: { de: "Geschwindigkeit", en: "Speed" },
        pressure: { de: "Druck", en: "Pressure" },
      },
      value: "vorticity",
      label: { de: "Darstellung", en: "View" },
    },
    particles: { type: "boolean", value: true, label: { de: "Rauchteilchen", en: "Smoke particles" } },
    forces: { type: "boolean", value: false, label: { de: "Kräfte anzeigen", en: "Show forces" } },
    erase: { type: "boolean", value: false, label: { de: "Radiergummi", en: "Eraser" } },
    clear: {
      type: "button",
      label: { de: "Hindernisse entfernen", en: "Remove obstacles" },
      action: (s) => {
        for (let i = 0; i < s.solid.length; i++) if (s.solid[i]) setWall(s, i, false);
      },
    },
    resolution: {
      type: "select",
      options: { 150: "150 × 60", 200: "200 × 80", 300: "300 × 120" },
      value: "200", mobileValue: "150", resetOnChange: true,
      label: { de: "Auflösung (Zellen)", en: "Resolution (cells)" },
    },
  },

  presets: {
    karman: scenario("Zylinder: Kármánsche Wirbelstraße", "Cylinder: Kármán vortex street", "cylinder", 0.1, 0.012),
    laminar: scenario("Zylinder: laminar", "Cylinder: laminar", "cylinder", 0.06, 0.1),
    turbulent: scenario("Platte: turbulente Wirbel", "Plate: turbulent eddies", "plate", 0.13, 0.004),
    airfoil: scenario("Tragflügel", "Airfoil", "airfoil", 0.1, 0.008),
    car: scenario("Auto", "Car", "car", 0.1, 0.005),
    empty: scenario("Leerer Kanal: selbst zeichnen", "Empty tunnel: draw your own", "none", 0.1, 0.012),
  },

  metrics: {
    reynolds: {
      label: { de: "Reynolds-Zahl Re", en: "Reynolds number Re" },
      value: (s, p) => (s.size > 0 ? (p.wind * s.size) / latticeViscosity(s, p) : null),
      digits: 0,
      plot: false,
    },
    forces: {
      type: "lines",
      label: { de: "Kräfte auf das Hindernis", en: "Forces on the obstacle" },
      lines: {
        drag: { label: { de: "Luftwiderstand", en: "Drag" }, value: (s) => (s.size > 0 ? s.fx * forceScale(s) : null) },
        lift: { label: { de: "Auftrieb", en: "Lift" }, value: (s) => (s.size > 0 ? -s.fy * forceScale(s) : null) }, // y points down
      },
      digits: 1,
    },
  },

  init: (params) => createState(params, "cylinder"),

  step(s, params) {
    const u0 = params.wind;
    const omega = 1 / (0.5 + 3 * latticeViscosity(s, params)); // 1 / τ
    if (!Number.isFinite(streamAndCollide(s, omega))) {
      resetFlow(s, u0); // numerical blow-up (should not happen): start the flow over, keep the obstacles
      return;
    }
    setInflow(s, u0);

    if (s.wallsChanged) {
      measureObstacles(s);
      s.wallsChanged = false;
    }
    if (s.size > 0) measureForce(s);

    s.steps++;
    if (params.particles) advectTracers(s);
    if (s.steps % DYE_EVERY === 0) advectDye(s);
  },

  onPointer(s, params, e) {
    if (e.type === "up" || e.buttons === 0) {
      s.brush = null;
      return;
    }
    const wall = !(params.erase || e.buttons & 2);
    // Convert world to cell coordinates and paint along the line from the last position.
    const x = (e.x / W) * s.nx;
    const y = (e.y / H) * s.ny;
    const from = s.brush ?? { x, y };
    const steps = Math.max(1, Math.ceil(Math.hypot(x - from.x, y - from.y)));
    for (let k = 1; k <= steps; k++) {
      const t = k / steps;
      paintDisk(s, from.x + t * (x - from.x), from.y + t * (y - from.y), Math.max(1.5, s.ny / 30), wall);
    }
    s.brush = { x, y };
  },

  draw(ctx, s, params, view) {
    const { nx, ny, solid, rho, ux, uy, dye, show } = s;
    const N = nx * ny;
    const u0 = params.wind;
    let cmap = blueWhiteRed;
    let max = 1;
    let min = -1;
    let dark = false; // dark background: light particles and obstacles
    if (params.view === "smoke") {
      for (let i = 0; i < N; i++) show[i] = solid[i] ? NaN : dye[i];
      cmap = smoke;
      min = 0;
      dark = true;
    } else if (params.view === "speed") {
      for (let i = 0; i < N; i++) show[i] = solid[i] ? NaN : Math.hypot(ux[i], uy[i]);
      cmap = viridis;
      min = 0;
      max = 1.6 * u0;
      dark = true;
    } else if (params.view === "pressure") {
      // Pressure p = c_s² ρ relative to its mean, compared with the dynamic pressure ½ ρ u₀².
      let sum = 0;
      let cells = 0;
      for (let i = 0; i < N; i++) {
        if (solid[i]) continue;
        sum += rho[i];
        cells++;
      }
      const mean = sum / Math.max(1, cells);
      for (let i = 0; i < N; i++) show[i] = solid[i] ? NaN : (rho[i] - mean) / 3;
      max = u0 * u0;
      min = -max;
    } else {
      // Vorticity ω = ∂u_y/∂x − ∂u_x/∂y (central differences, one-sided at the edges): how
      // strongly the fluid spins. With y pointing down, ω > 0 (red) means clockwise.
      for (let y = 0; y < ny; y++) {
        const up = (y > 0 ? y - 1 : y) * nx;
        const down = (y < ny - 1 ? y + 1 : y) * nx;
        const dy = y > 0 && y < ny - 1 ? 0.5 : 1;
        for (let x = 0; x < nx; x++) {
          const i = y * nx + x;
          if (solid[i]) {
            show[i] = NaN;
            continue;
          }
          const xl = x > 0 ? x - 1 : x;
          const xr = x < nx - 1 ? x + 1 : x;
          const dx = x > 0 && x < nx - 1 ? 0.5 : 1;
          show[i] = (uy[y * nx + xr] - uy[y * nx + xl]) * dx - (ux[down + x] - ux[up + x]) * dy;
        }
      }
      max = (24 * u0) / ny; // vortices scale with the obstacle, i.e. with the grid
      min = -max;
    }
    if (params.view === "speed" || params.view === "pressure") {
      // The inlet column holds the fixed boundary values (wind speed, density 1), which would
      // show as a stripe of different color. Draw it like its neighbor instead.
      for (let y = 0; y < ny; y++) show[y * nx] = show[y * nx + 1];
    }
    drawGrid(ctx, show, nx, ny, cmap, { min, max, width: W, height: H, nanColor: dark ? "#c8ccd2" : "#3a3f47" });

    if (params.particles) {
      const sx = W / nx;
      const sy = H / ny;
      const size = 0.6 * sx;
      ctx.fillStyle = dark ? "rgba(255, 255, 255, 0.8)" : "rgba(20, 24, 30, 0.7)";
      for (let k = 0; k < TRACERS; k++) ctx.fillRect(s.tracers[2 * k] * sx, s.tracers[2 * k + 1] * sy, size, size);
    }

    // Force arrows from the center of the obstacles: drag along the wind, lift across it.
    if (s.size > 0 && params.forces) {
      const x0 = ((s.cx + 0.5) * W) / nx;
      const y0 = ((s.cy + 0.5) * H) / ny;
      const length = (/** @type {number} */ force) => Math.max(-ARROW_MAX, Math.min(ARROW_MAX, ARROW_SCALE * force * forceScale(s)));
      drawArrow(ctx, x0, y0, x0 + length(s.fx), y0, DRAG_COLOR, view.pixelsPerUnit);
      drawArrow(ctx, x0, y0, x0, y0 + length(s.fy), LIFT_COLOR, view.pixelsPerUnit);
    }
  },
};

// ---------------------------------------------------------------------------
// Lattice Boltzmann
// ---------------------------------------------------------------------------

/** Viscosity in lattice units; the slider refers to a grid of REF_NY cells. */
function latticeViscosity(/** @type {State} */ s, /** @type {import("../../src/types").Values} */ p) {
  return (p.viscosity * s.ny) / REF_NY;
}

/**
 * One time step. For every fluid cell: pull the populations streaming in from the
 * neighbors (bounce back from obstacles, reflect at top/bottom walls), compute density
 * and velocity, then relax towards equilibrium with rate ω.
 *
 * Boundary cells use the general loop in `updateBoundaryCell`, which shows the method most
 * clearly. The ~95% interior cells use `updateInteriorCell`: the same computation written
 * out for all 9 directions, which runs about 2.5× faster in JavaScript.
 *
 * Returns the total mass (NaN/Infinity signals a blow-up).
 */
function streamAndCollide(/** @type {State} */ s, /** @type {number} */ omega) {
  const { nx, ny, f, fNext, solid, rho, ux, uy } = s;
  let mass = 0;
  for (let y = 0; y < ny; y++) {
    const edgeRow = y === 0 || y === ny - 1;
    for (let x = 0; x < nx; x++) {
      const i = y * nx + x;
      if (solid[i]) {
        ux[i] = 0;
        uy[i] = 0;
      } else if (edgeRow || x === 0 || x === nx - 1) {
        updateBoundaryCell(s, x, y, omega);
      } else {
        updateInteriorCell(f, fNext, solid, rho, ux, uy, nx * ny, nx, i, omega);
      }
    }
  }
  s.f = fNext;
  s.fNext = f;
  // Summed here rather than returned per cell: a number returned from a function that isn't
  // inlined is boxed on the heap, i.e. one allocation per cell and step, and the garbage
  // collector pauses make the animation stutter.
  for (let i = 0; i < nx * ny; i++) mass += rho[i];
  return mass;
}

/**
 * Force on the obstacles (momentum exchange), smoothed over time: every population that
 * bounced back from an obstacle in the last step pushed it with momentum 2·e·f. Measured
 * against the fluid at rest (weight w_q), so the uniform background pressure doesn't count,
 * only pressure differences and friction (matters for bodies touching the tunnel walls).
 * Uses the populations before streaming, which streamAndCollide left in s.fNext.
 */
function measureForce(/** @type {State} */ s) {
  const { links, fNext: f } = s;
  const N = s.nx * s.ny;
  let fx = 0;
  let fy = 0;
  for (let k = 0; k < links.length; k++) {
    const i = (links[k] / 9) | 0;
    const q = links[k] - 9 * i;
    const back = f[OPPOSITE[q] * N + i]; // left i towards the obstacle, came back as q
    fx -= 2 * (back - WEIGHT[q]) * EX[q];
    fy -= 2 * (back - WEIGHT[q]) * EY[q];
  }
  s.fx += FORCE_SMOOTHING * (fx - s.fx);
  s.fy += FORCE_SMOOTHING * (fy - s.fy);
}

/** Scale (vx, vy) down to MAX_SPEED if faster; returns the factor. */
function speedLimit(/** @type {number} */ vx, /** @type {number} */ vy) {
  const u2 = vx * vx + vy * vy;
  return u2 > MAX_SPEED * MAX_SPEED ? MAX_SPEED / Math.sqrt(u2) : 1;
}

function updateBoundaryCell(/** @type {State} */ s, /** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ omega) {
  const { nx, ny, f, fNext, solid, fin } = s;
  const N = nx * ny;
  const i = y * nx + x;
  let rho = 0;
  let mx = 0;
  let my = 0;
  let pxx = 0; // momentum flux Σ e_a e_b f
  let pyy = 0;
  let pxy = 0;
  for (let q = 0; q < 9; q++) {
    // Clamping x at the ends gives a zero-gradient outflow (the inflow is set afterwards).
    const sx = Math.min(nx - 1, Math.max(0, x - EX[q]));
    const sy = y - EY[q];
    // Free-slip wall: what would come from outside the tunnel is the mirrored population
    // from the same row, reflected like light at a mirror (keeps its x velocity).
    const wall = sy < 0 || sy >= ny;
    const j = (wall ? y : sy) * nx + sx;
    let v;
    if (solid[j]) v = f[OPPOSITE[q] * N + i]; // bounce back from obstacle
    else if (wall) v = f[MIRROR_Y[q] * N + j];
    else v = f[q * N + j]; // normal streaming
    fin[q] = v;
    rho += v;
    mx += EX[q] * v;
    my += EY[q] * v;
    pxx += EX[q] * EX[q] * v;
    pyy += EY[q] * EY[q] * v;
    pxy += EX[q] * EY[q] * v;
  }
  const limit = speedLimit(mx / rho, my / rho);
  const vx = (limit * mx) / rho;
  const vy = (limit * my) / rho;
  s.rho[i] = rho;
  s.ux[i] = vx;
  s.uy[i] = vy;
  const om = turbulentOmega(omega, rho, vx, vy, pxx, pyy, pxy);
  const usq = 1.5 * (vx * vx + vy * vy);
  for (let q = 0; q < 9; q++) {
    const eu = 3 * (EX[q] * vx + EY[q] * vy);
    const feq = WEIGHT[q] * rho * (1 + eu + 0.5 * eu * eu - usq);
    fNext[q * N + i] = fin[q] + om * (feq - fin[q]);
  }
}

/**
 * Smagorinsky model: the relaxation rate ω of one cell, lowered (more viscosity) where the
 * non-equilibrium momentum flux Π = Σ e e (f − f_eq), i.e. the shear, is strong.
 * pxx, pyy, pxy are the full sums Σ e_a e_b f; the equilibrium part is ρ/3 δ_ab + ρ u_a u_b.
 */
function turbulentOmega(
  /** @type {number} */ omega, /** @type {number} */ rho, /** @type {number} */ vx, /** @type {number} */ vy,
  /** @type {number} */ pxx, /** @type {number} */ pyy, /** @type {number} */ pxy,
) {
  const nxx = pxx - rho / 3 - rho * vx * vx;
  const nyy = pyy - rho / 3 - rho * vy * vy;
  const nxy = pxy - rho * vx * vy;
  const pi = Math.sqrt(nxx * nxx + nyy * nyy + 2 * nxy * nxy);
  const tau0 = 1 / omega;
  return 2 / (tau0 + Math.sqrt(tau0 * tau0 + (SMAGORINSKY * pi) / rho));
}

/** Population q arriving at cell i from neighbor j (bounced back if j is an obstacle). */
function pull(/** @type {Float32Array} */ f, /** @type {Uint8Array} */ solid, /** @type {number} */ N, /** @type {number} */ i, /** @type {number} */ q, /** @type {number} */ j) {
  return solid[j] ? f[OPPOSITE[q] * N + i] : f[q * N + j];
}

/** Same as updateBoundaryCell for a cell whose 8 neighbors all exist, written out per direction. */
function updateInteriorCell(
  /** @type {Float32Array} */ f, /** @type {Float32Array} */ fNext, /** @type {Uint8Array} */ solid,
  /** @type {Float32Array} */ rhoOut, /** @type {Float32Array} */ ux, /** @type {Float32Array} */ uy,
  /** @type {number} */ N, /** @type {number} */ nx, /** @type {number} */ i, /** @type {number} */ omega,
) {
  // Streaming: direction q comes from the neighbor at (x − EX[q], y − EY[q]).
  const f0 = f[i];
  const f1 = pull(f, solid, N, i, 1, i - 1);
  const f2 = pull(f, solid, N, i, 2, i - nx);
  const f3 = pull(f, solid, N, i, 3, i + 1);
  const f4 = pull(f, solid, N, i, 4, i + nx);
  const f5 = pull(f, solid, N, i, 5, i - 1 - nx);
  const f6 = pull(f, solid, N, i, 6, i + 1 - nx);
  const f7 = pull(f, solid, N, i, 7, i + 1 + nx);
  const f8 = pull(f, solid, N, i, 8, i - 1 + nx);
  // Density and velocity
  const rho = f0 + f1 + f2 + f3 + f4 + f5 + f6 + f7 + f8;
  const mx = (f1 - f3 + f5 - f6 - f7 + f8) / rho;
  const my = (f2 - f4 + f5 + f6 - f7 - f8) / rho;
  const limit = speedLimit(mx, my);
  const vx = limit * mx;
  const vy = limit * my;
  rhoOut[i] = rho;
  ux[i] = vx;
  uy[i] = vy;
  const om = turbulentOmega(omega, rho, vx, vy, f1 + f3 + f5 + f6 + f7 + f8, f2 + f4 + f5 + f6 + f7 + f8, f5 - f6 + f7 - f8);
  // Collision: f ← f + ω (f_eq − f), with f_eq = w ρ (1 + 3 e·u + 4.5 (e·u)² − 1.5 u²)
  const usq = 1.5 * (vx * vx + vy * vy);
  const r9 = rho / 9;
  const r36 = rho / 36;
  const eq = (/** @type {number} */ w, /** @type {number} */ eu) => w * (1 + eu + 0.5 * eu * eu - usq);
  fNext[i] = f0 + om * (eq(4 * r9, 0) - f0);
  fNext[N + i] = f1 + om * (eq(r9, 3 * vx) - f1);
  fNext[2 * N + i] = f2 + om * (eq(r9, 3 * vy) - f2);
  fNext[3 * N + i] = f3 + om * (eq(r9, -3 * vx) - f3);
  fNext[4 * N + i] = f4 + om * (eq(r9, -3 * vy) - f4);
  fNext[5 * N + i] = f5 + om * (eq(r36, 3 * (vx + vy)) - f5);
  fNext[6 * N + i] = f6 + om * (eq(r36, 3 * (vy - vx)) - f6);
  fNext[7 * N + i] = f7 + om * (eq(r36, -3 * (vx + vy)) - f7);
  fNext[8 * N + i] = f8 + om * (eq(r36, 3 * (vx - vy)) - f8);
}

/** Set cell i to the equilibrium populations for density 1 and velocity (vx, vy). */
function setEquilibrium(/** @type {State} */ s, /** @type {number} */ i, /** @type {number} */ vx, /** @type {number} */ vy) {
  const N = s.nx * s.ny;
  const usq = 1.5 * (vx * vx + vy * vy);
  for (let q = 0; q < 9; q++) {
    const eu = 3 * (EX[q] * vx + EY[q] * vy);
    s.f[q * N + i] = WEIGHT[q] * (1 + eu + 0.5 * eu * eu - usq);
  }
  s.rho[i] = 1;
  s.ux[i] = vx;
  s.uy[i] = vy;
}

/** Left column: air enters with the wind speed. */
function setInflow(/** @type {State} */ s, /** @type {number} */ u0) {
  for (let y = 0; y < s.ny; y++) setEquilibrium(s, y * s.nx, u0, 0);
}

/**
 * Uniform flow everywhere (at start and to recover from a blow-up), plus a small sideways
 * push in the right three quarters. In a perfectly symmetric flow the vortex street would
 * take a long time to appear; the push breaks the symmetry so it starts within seconds.
 */
function resetFlow(/** @type {State} */ s, /** @type {number} */ u0) {
  for (let i = 0; i < s.nx * s.ny; i++) {
    if (s.solid[i]) continue;
    setEquilibrium(s, i, u0, i % s.nx > s.nx / 4 ? 0.3 * u0 : 0);
  }
  s.dye.fill(0);
  s.fx = 0;
  s.fy = 0;
}

// ---------------------------------------------------------------------------
// Obstacles and scenarios
// ---------------------------------------------------------------------------

/** @returns {State} */
function createState(/** @type {import("../../src/types").Values} */ params, /** @type {string} */ shape) {
  const nx = Number(params.resolution);
  const ny = Math.round((nx * H) / W);
  const N = nx * ny;
  /** @type {State} */
  const s = {
    nx,
    ny,
    f: new Float32Array(9 * N),
    fNext: new Float32Array(9 * N),
    solid: new Uint8Array(N),
    rho: new Float32Array(N).fill(1),
    ux: new Float32Array(N),
    uy: new Float32Array(N),
    fin: new Float64Array(9),
    dye: new Float32Array(N),
    dyeTmp: new Float32Array(N),
    dyeNext: new Float32Array(N),
    show: new Float32Array(N),
    tracers: new Float32Array(2 * TRACERS),
    size: 0,
    cx: 0,
    cy: 0,
    links: new Int32Array(0),
    wallsChanged: true,
    fx: 0,
    fy: 0,
    steps: 0,
    brush: null,
  };
  buildShape(s, shape);
  resetFlow(s, params.wind);
  for (let k = 0; k < TRACERS; k++) {
    s.tracers[2 * k] = Math.random() * nx;
    s.tracers[2 * k + 1] = Math.random() * ny;
  }
  return s;
}

/** Make cell i a wall or fluid (new fluid starts at rest). */
function setWall(/** @type {State} */ s, /** @type {number} */ i, /** @type {boolean} */ wall) {
  if (!!s.solid[i] === wall) return;
  s.solid[i] = wall ? 1 : 0;
  s.dye[i] = 0;
  if (!wall) setEquilibrium(s, i, 0, 0);
  s.wallsChanged = true;
}

/** Draw or erase a disk of walls around (cx, cy) in cell coordinates. Inlet/outlet columns stay free. */
function paintDisk(/** @type {State} */ s, /** @type {number} */ cx, /** @type {number} */ cy, /** @type {number} */ r, /** @type {boolean} */ wall) {
  const { nx, ny } = s;
  for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) {
    if (y < 0 || y >= ny) continue;
    for (let x = Math.max(2, Math.floor(cx - r)); x <= Math.min(nx - 3, Math.ceil(cx + r)); x++) {
      if ((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 <= r * r) setWall(s, y * nx + x, wall);
    }
  }
}

/**
 * Vertical extent of the obstacles in cells (the length scale of the Reynolds number) and
 * their center. Rows that are completely wall (floors) don't count. Also lists the links from
 * fluid cells to obstacles, for the force.
 */
function measureObstacles(/** @type {State} */ s) {
  const { nx, ny, solid } = s;
  /** @type {number[]} */
  const links = [];
  for (let y = 0; y < ny; y++) {
    for (let x = 1; x < nx - 1; x++) { // obstacles never touch the inlet/outlet columns
      const i = y * nx + x;
      if (solid[i]) continue;
      for (let q = 1; q < 9; q++) {
        const sy = y - EY[q];
        const row = sy < 0 || sy >= ny ? y : sy; // at the tunnel walls: the mirrored source, as in updateBoundaryCell
        if (solid[row * nx + x - EX[q]]) links.push(9 * i + q);
      }
    }
  }
  s.links = Int32Array.from(links);

  let rows = 0;
  let cells = 0;
  let sumX = 0;
  let sumY = 0;
  for (let y = 0; y < ny; y++) {
    let count = 0;
    for (let x = 0; x < nx; x++) count += solid[y * nx + x];
    if (count === 0 || count === nx) continue;
    rows++;
    for (let x = 0; x < nx; x++) {
      if (!solid[y * nx + x]) continue;
      cells++;
      sumX += x;
      sumY += y;
    }
  }
  s.size = rows;
  s.cx = cells > 0 ? sumX / cells : 0;
  s.cy = cells > 0 ? sumY / cells : 0;
}

/** Rasterize one of the built-in obstacles (sizes relative to the grid height). */
function buildShape(/** @type {State} */ s, /** @type {string} */ shape) {
  const { nx, ny, solid } = s;
  /** @type {(x: number, y: number) => boolean} */
  let inside = () => false;
  const cx = 0.6 * ny;
  const cy = 0.5 * ny + 0.3; // slightly off-center, so vortex shedding starts sooner

  if (shape === "cylinder") {
    const r = 0.1 * ny;
    inside = (x, y) => (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
  } else if (shape === "plate") {
    const half = 0.13 * ny;
    const thick = Math.max(1, 0.015 * ny);
    inside = (x, y) => Math.abs(x - cx) <= thick && Math.abs(y - cy) <= half;
  } else if (shape === "airfoil") {
    // Symmetric NACA 0015 profile, tilted nose-up by 12° (angle of attack).
    const chord = 0.55 * ny;
    const angle = (12 * Math.PI) / 180;
    const x0 = 0.35 * ny;
    const y0 = 0.45 * ny;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    inside = (x, y) => {
      // Rotate into the airfoil's frame: nose at the origin, chord pointing right and down (y points down).
      const dx = x - x0;
      const dy = y - y0;
      const t = (dx * cos + dy * sin) / chord;
      const n = (dy * cos - dx * sin) / chord;
      if (t < 0 || t > 1) return false;
      const half = 5 * 0.15 * (0.2969 * Math.sqrt(t) - 0.126 * t - 0.3516 * t * t + 0.2843 * t ** 3 - 0.1015 * t ** 4);
      return Math.abs(n) <= half;
    };
  } else if (shape === "car") {
    // Two wheels, body and cabin, just above the tunnel floor (frictionless, like the moving
    // belt in real car wind tunnels). The small gap lets air flow under the car: wheels on the
    // floor would trap an air pocket that pushes the car up and down with every pressure wave.
    const len = 0.95 * ny;
    const x0 = 0.45 * ny;
    const r = 0.075 * ny;
    const wheelY = ny - r - 0.04 * ny;
    const bodyTop = wheelY - 0.13 * ny;
    const bodyBottom = wheelY + 0.25 * r;
    const roof = bodyTop - 0.12 * ny;
    inside = (x, y) => {
      for (const wx of [x0 + 0.2 * len, x0 + 0.8 * len]) if ((x - wx) ** 2 + (y - wheelY) ** 2 <= r * r) return true;
      if (y >= bodyTop && y <= bodyBottom) {
        // Rounded nose and tail: the body narrows towards the top.
        const f = (bodyBottom - y) / (bodyBottom - bodyTop);
        return x >= x0 + 0.04 * len * f * f && x <= x0 + len - 0.02 * len * f;
      }
      if (y >= roof && y < bodyTop) {
        // Cabin: a trapezoid with a sloped windshield facing the wind (left).
        const f = (bodyTop - y) / (bodyTop - roof);
        return x >= x0 + (0.22 + 0.16 * f) * len && x <= x0 + (0.78 - 0.08 * f) * len;
      }
      return false;
    };
  }

  for (let y = 0; y < ny; y++) for (let x = 2; x < nx - 2; x++) solid[y * nx + x] = inside(x + 0.5, y + 0.5) ? 1 : 0;
  s.wallsChanged = true;
}

/** Force in lattice units → shown force: relative to the dynamic pressure at FORCE_REF_WIND, in world units. */
function forceScale(/** @type {State} */ s) {
  return H / (0.5 * FORCE_REF_WIND * FORCE_REF_WIND * s.ny);
}

/** Arrow from (x0, y0) to (x1, y1) with a dark outline, so it's visible on every view. */
function drawArrow(
  /** @type {CanvasRenderingContext2D} */ ctx, /** @type {number} */ x0, /** @type {number} */ y0,
  /** @type {number} */ x1, /** @type {number} */ y1, /** @type {string} */ color, /** @type {number} */ pixelsPerUnit,
) {
  const len = Math.hypot(x1 - x0, y1 - y0);
  if (len * pixelsPerUnit < 6) return; // too short to see
  const dx = (x1 - x0) / len;
  const dy = (y1 - y0) / len;
  const head = Math.min(len, 12 / pixelsPerUnit);
  const bx = x1 - dx * head; // base of the arrow head
  const by = y1 - dy * head;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(bx, by);
  ctx.moveTo(x1, y1);
  ctx.lineTo(bx - dy * head * 0.5, by + dx * head * 0.5);
  ctx.lineTo(bx + dy * head * 0.5, by - dx * head * 0.5);
  ctx.closePath();
  ctx.lineJoin = "round";
  ctx.strokeStyle = "rgba(0, 0, 0, 0.6)";
  ctx.lineWidth = 6 / pixelsPerUnit;
  ctx.stroke();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 3 / pixelsPerUnit;
  ctx.stroke();
  ctx.fill();
}

// ---------------------------------------------------------------------------
// Smoke: particles and dye stripes
// ---------------------------------------------------------------------------

/**
 * Smoke particles drift with the local flow velocity (bilinear interpolation between cells).
 * Particles that leave the channel or get stuck in an obstacle restart at the inflow.
 */
function advectTracers(/** @type {State} */ s) {
  const { nx, ny, ux, uy, solid, tracers } = s;
  for (let k = 0; k < TRACERS; k++) {
    let x = tracers[2 * k];
    let y = tracers[2 * k + 1];
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    if (x0 < 0 || y0 < 0 || x0 >= nx - 1 || y0 >= ny - 1 || solid[y0 * nx + x0]) {
      x = Math.random() * 2;
      y = Math.random() * (ny - 1);
    } else {
      const fx = x - x0;
      const fy = y - y0;
      const i = y0 * nx + x0;
      x += lerp2(ux, i, nx, fx, fy);
      y += lerp2(uy, i, nx, fx, fy);
    }
    tracers[2 * k] = x;
    tracers[2 * k + 1] = y;
  }
}

/**
 * Bilinear interpolation of field u between cell i, its right and lower neighbors (fractions
 * fx, fy). A plain function rather than a closure in the loop, which would allocate per particle.
 */
function lerp2(/** @type {Float32Array} */ u, /** @type {number} */ i, /** @type {number} */ nx, /** @type {number} */ fx, /** @type {number} */ fy) {
  return (1 - fy) * ((1 - fx) * u[i] + fx * u[i + 1]) + fy * ((1 - fx) * u[i + nx] + fx * u[i + nx + 1]);
}

/** Clamp a cell coordinate into the grid, so that floor(p) + 1 is still a valid index. */
function clampCoord(/** @type {number} */ p, /** @type {number} */ n) {
  return p < 0 ? 0 : p > n - 1.001 ? n - 1.001 : p;
}

/** Bilinear interpolation of field a at (px, py) in cell coordinates (clamped to the grid). */
function sample(/** @type {Float32Array} */ a, /** @type {number} */ px, /** @type {number} */ py, /** @type {number} */ nx, /** @type {number} */ ny) {
  px = clampCoord(px, nx);
  py = clampCoord(py, ny);
  const x0 = Math.floor(px);
  const fx = px - x0;
  const y0 = Math.floor(py);
  const fy = py - y0;
  const y1 = y0 + 1;
  const a00 = a[y0 * nx + x0];
  const a10 = a[y0 * nx + x0 + 1];
  const a01 = a[y1 * nx + x0];
  const a11 = a[y1 * nx + x0 + 1];
  return (a00 + (a10 - a00) * fx) * (1 - fy) + (a01 + (a11 - a01) * fx) * fy;
}

/**
 * Move the smoke stripes with the flow (MacCormack): trace back along the velocity, trace that
 * result forward again, and use the difference to correct the error of the first step.
 */
function advectDye(/** @type {State} */ s) {
  const { nx, ny, solid, ux, uy, dye, dyeTmp: tmp, dyeNext: next } = s;
  const dt = DYE_EVERY;
  for (let y = 0; y < ny; y++) {
    for (let x = 0; x < nx; x++) {
      const i = y * nx + x;
      tmp[i] = solid[i] ? 0 : sample(dye, x - ux[i] * dt, y - uy[i] * dt, nx, ny);
    }
  }
  for (let y = 0; y < ny; y++) {
    for (let x = 0; x < nx; x++) {
      const i = y * nx + x;
      if (solid[i]) {
        next[i] = 0;
        continue;
      }
      const back = sample(tmp, x + ux[i] * dt, y + uy[i] * dt, nx, ny);
      const c = tmp[i] + 0.5 * (dye[i] - back);
      // Clamp to the values the first step interpolated between (prevents over/undershoots).
      const x0 = Math.floor(clampCoord(x - ux[i] * dt, nx));
      const y0 = Math.floor(clampCoord(y - uy[i] * dt, ny));
      const y1 = y0 + 1;
      const a = dye[y0 * nx + x0];
      const b = dye[y0 * nx + x0 + 1];
      const d = dye[y1 * nx + x0];
      const e = dye[y1 * nx + x0 + 1];
      const lo = Math.min(a, b, d, e);
      const hi = Math.max(a, b, d, e);
      next[i] = c < lo ? lo : c > hi ? hi : c;
    }
  }
  // Inject smoke stripes at the inlet.
  for (let y = 0; y < ny; y++) {
    const phase = (((y + 0.5) / ny) * STRIPES) % 1;
    next[y * nx] = next[y * nx + 1] = phase > 0.3 && phase < 0.7 ? 1 : 0;
  }
  s.dye = next;
  s.dyeNext = dye;
}
