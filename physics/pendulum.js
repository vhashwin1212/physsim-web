// physics/pendulum.js
// Pure physics: no DOM access. Port of pages/pendulum.py.
// Convention: theta is measured from the downward vertical; positive theta and omega are counter-clockwise.

const G_EARTH = 9.81;
const DT = 0.001; // RK4 time step (s), same as the Python version

/**
 * Solve θ'' = −(g/L) sin θ − b θ' with RK4 at a fixed step.
 * Returns { t, theta, omega } as plain arrays.
 */
function simulatePendulum(L, g, th0, damping, tEnd) {
  const n = Math.round(tEnd / DT);
  const t = new Float64Array(n + 1);
  const theta = new Float64Array(n + 1);
  const omega = new Float64Array(n + 1);
  theta[0] = th0;

  const acc = (th, om) => -(g / L) * Math.sin(th) - damping * om;

  for (let i = 0; i <= n; i++) t[i] = i * DT;

  for (let i = 0; i < n; i++) {
    const th = theta[i];
    const om = omega[i];

    const k1t = om;
    const k1w = acc(th, om);
    const k2t = om + 0.5 * DT * k1w;
    const k2w = acc(th + 0.5 * DT * k1t, om + 0.5 * DT * k1w);
    const k3t = om + 0.5 * DT * k2w;
    const k3w = acc(th + 0.5 * DT * k2t, om + 0.5 * DT * k2w);
    const k4t = om + DT * k3w;
    const k4w = acc(th + DT * k3t, om + DT * k3w);

    theta[i + 1] = th + (DT / 6) * (k1t + 2 * k2t + 2 * k3t + k4t);
    omega[i + 1] = om + (DT / 6) * (k1w + 2 * k2w + 2 * k3w + k4w);
  }
  return { t, theta, omega };
}

/**
 * Measured period: mean time between upward zero-crossings of θ.
 * Returns null if fewer than two crossings occur.
 */
function measurePeriod(t, theta) {
  const crossings = [];
  for (let i = 0; i < theta.length - 1; i++) {
    if (theta[i] < 0 && theta[i + 1] >= 0) crossings.push(i);
  }
  if (crossings.length < 2) return null;
  let sum = 0;
  for (let k = 1; k < crossings.length; k++) {
    sum += t[crossings[k]] - t[crossings[k - 1]];
  }
  return sum / (crossings.length - 1);
}

/** Small-angle period T₀ = 2π√(L/g). */
function smallAnglePeriod(L, g) {
  return 2 * Math.PI * Math.sqrt(L / g);
}

/** Series approximation T ≈ T₀(1 + θ²/16 + 11θ⁴/3072), θ in radians. */
function seriesPeriod(L, g, th0Rad) {
  const T0 = smallAnglePeriod(L, g);
  return T0 * (1 + (th0Rad ** 2) / 16 + (11 * th0Rad ** 4) / 3072);
}

/** Total energy per kg at each sample: ½v² + g·h, with v = Lω, h = L(1 − cos θ). */
function energyPerKg(L, g, theta, omega) {
  const E = new Float64Array(theta.length);
  for (let i = 0; i < theta.length; i++) {
    const v = L * omega[i];
    const h = L * (1 - Math.cos(theta[i]));
    E[i] = 0.5 * v * v + g * h;
  }
  return E;
}

/** Trapezoidal integral ∫ y dx over sample arrays. */
function trapezoid(y, x) {
  let s = 0;
  for (let i = 0; i < y.length - 1; i++) {
    s += 0.5 * (y[i] + y[i + 1]) * (x[i + 1] - x[i]);
  }
  return s;
}

function stateAtTime(t, theta, omega, time) {
  const clamped = Math.max(t[0], Math.min(t[t.length - 1], Number(time) || 0));
  const i = Math.min(t.length - 2, Math.max(0, Math.floor(clamped / DT)));
  const f = (clamped - t[i]) / (t[i + 1] - t[i]);
  return { time: clamped, theta: theta[i] + f * (theta[i + 1] - theta[i]), omega: omega[i] + f * (omega[i + 1] - omega[i]) };
}
const CRITICAL_DAMPING = (L, g) => 2 * Math.sqrt(g / L);

// Expose for the page script and the test page (plain browser globals).
window.Pendulum = {
  G_EARTH, DT,
  simulatePendulum, measurePeriod, smallAnglePeriod,
  seriesPeriod, energyPerKg, trapezoid, stateAtTime, CRITICAL_DAMPING,
};
