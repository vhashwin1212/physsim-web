// ui/pendulum-page.js
// Page logic: read inputs, run the physics, draw the plots and tables.
// Depends on physics/pendulum.js (window.Pendulum) and Plotly.

(function () {
  const P = window.Pendulum;
  const $ = (id) => document.getElementById(id);
  const num = (id) => parseFloat($(id).value);

  // Plotly colours, matching the Python page's palette
  const C = { blue: "#2563EB", green: "#16A34A", red: "#DC2626", orange: "#EA580C", grey: "#64748B" };
  const plotLayout = (title, xt, yt) => ({
    title: { text: title, font: { size: 14 } },
    xaxis: { title: xt, gridcolor: "#E2E8F0" },
    yaxis: { title: yt, gridcolor: "#E2E8F0" },
    margin: { t: 40, r: 20, b: 50, l: 60 },
    legend: { orientation: "h", y: -0.2 },
    height: 320,
  });

  // Draw a pendulum at angle th (rad) with velocity-arrow scaled by speed.
  function drawPendulum(svgId, L, th, omega, label) {
    const svg = $(svgId);
    const x = L * Math.sin(th), y = -L * Math.cos(th);
    const v = L * omega;
    const vMax = Math.max(Math.abs(v), 1e-9);
    const len = 0.6 * L * Math.min(Math.abs(v) / 2, 1) * Math.sign(v || 1);
    const dx = Math.cos(th), dy = Math.sin(th);
    const tipX = x + len * dx, tipY = y + len * dy;
    svg.innerHTML = `
      <line x1="0" y1="0" x2="${x}" y2="${y}" stroke="#334155" stroke-width="0.03"/>
      <circle cx="0" cy="0" r="0.05" fill="#334155"/>
      <circle cx="${x}" cy="${y}" r="0.1" fill="#2563EB"/>
      <line x1="${x}" y1="${y}" x2="${tipX}" y2="${tipY}" stroke="#16A34A" stroke-width="0.04"/>
      <text x="-1.9" y="-1.7" font-size="0.18" fill="#334155">${label}</text>`;
    svg.setAttribute("viewBox", `${-1.7 * L} ${-1.5 * L} ${3.4 * L} ${2 * L}`);
  }

  function readInputs() {
    return {
      L: num("L"), g: num("g") * P.G_EARTH,
      th0Deg: num("th"), b: num("b"), tEnd: num("tend"),
    };
  }

  function run() {
    const { L, g, th0Deg, b, tEnd } = readInputs();
    if (!(L > 0 && g > 0 && th0Deg > 0 && tEnd > 0)) {
      $("status").innerHTML = `<p class="bad">Enter positive values for L, g, angle and time.</p>`;
      return;
    }
    const th0 = th0Deg * Math.PI / 180;
    const { t, theta, omega } = P.simulatePendulum(L, g, th0, b, tEnd);
    const E = P.energyPerKg(L, g, theta, omega);
    const Tm = P.measurePeriod(t, theta);
    const T0 = P.smallAnglePeriod(L, g);
    const Ts = P.seriesPeriod(L, g, th0);
    const bCrit = P.CRITICAL_DAMPING(L, g);
    const regime = b === 0 ? "Undamped" : (b < bCrit ? "Underdamped" : "Overdamped or critical");
    const halfLife = b > 0 ? (2 * Math.LN2 / b) : Infinity;

    // Status
    $("status").innerHTML = Tm === null
      ? `<p class="bad">No complete swing found. Increase the time to simulate.</p>`
      : `<p class="good">Oscillating. Measured period T = ${Tm.toFixed(3)} s. Damping regime: ${regime}.</p>`;
    if (th0Deg > 15) {
      $("status").innerHTML += `<p class="warn">Starting angle above 15°: the small-angle formula is less accurate.</p>`;
    }

    // Summary cards
    const cards = [
      ["Measured period T (s)", Tm === null ? "—" : Tm.toFixed(3)],
      ["Small-angle period T₀ (s)", T0.toFixed(3)],
      ["Period ratio T / T₀", Tm === null ? "—" : (Tm / T0).toFixed(4)],
      ["Critical damping 2√(g/L) (1/s)", bCrit.toFixed(3)],
      ["Amplitude half-life (s)", isFinite(halfLife) ? halfLife.toFixed(2) : "no decay"],
      ["Energy change over run (%)", (100 * (E[E.length - 1] - E[0]) / E[0]).toFixed(3)],
    ];
    $("summary").innerHTML = cards.map(([k, v]) =>
      `<div class="card-mini"><div class="k">${k}</div><div class="v">${v}</div></div>`).join("");

    // Four moments: t = 0, T/4, T/2, 3T/4 (uses measured period, else T0)
    const Tu = Tm === null ? T0 : Tm;
    const nearest = (tt) => {
      const i = Math.min(t.length - 1, Math.max(0, Math.round(tt / P.DT)));
      return i;
    };
    const momentsHtml = [0, 0.25, 0.5, 0.75].map((f, k) => {
      const i = nearest(f * Tu);
      const div = `<div class="moment"><div class="lbl">t = ${["0", "T/4", "T/2", "3T/4"][k]} (${t[i].toFixed(2)} s)</div><svg id="mom-${k}" class="pend-svg" viewBox="-2 -2 4 3"></svg></div>`;
      return div;
    }).join("");
    $("moments").innerHTML = momentsHtml;
    [0, 0.25, 0.5, 0.75].forEach((f, k) => {
      const i = nearest(f * Tu);
      drawPendulum(`mom-${k}`, L, theta[i], omega[i], `θ = ${(theta[i] * 180 / Math.PI).toFixed(1)}°`);
    });
    const rows = [0, 0.25, 0.5, 0.75].map((f, k) => {
      const i = nearest(f * Tu);
      return `<tr><td>${["t = 0", "T/4", "T/2", "3T/4"][k]}</td><td>${t[i].toFixed(3)}</td><td>${(theta[i] * 180 / Math.PI).toFixed(2)}</td><td>${(L * omega[i]).toFixed(3)}</td></tr>`;
    }).join("");
    $("moments-table").innerHTML = `<table><thead><tr><th>Moment</th><th>Time (s)</th><th>Angle (°)</th><th>Velocity (m/s)</th></tr></thead><tbody>${rows}</tbody></table>`;

    // Initial state preview (t = 0)
    drawPendulum("pendulum-initial", L, th0, 0, `θ₀ = ${th0Deg.toFixed(1)}°`);

    // Plots
    const tDeg = Array.from(theta, (x) => x * 180 / Math.PI);
    Plotly.react("plot-angle", [{ x: Array.from(t), y: tDeg, type: "scatter", mode: "lines", line: { color: C.blue }, name: "Angle" }],
      { ...plotLayout("Swing angle against time", "Time t (s)", "Angle θ (°)"), yaxis: { title: "Angle θ (°)", gridcolor: "#E2E8F0" } }, { responsive: true });

    Plotly.react("plot-energy", [
      { x: Array.from(t), y: Array.from(E, (e, i) => 0.5 * (L * omega[i]) ** 2), type: "scatter", mode: "lines", line: { color: C.red }, name: "Kinetic" },
      { x: Array.from(t), y: Array.from(E, (e, i) => g * L * (1 - Math.cos(theta[i]))), type: "scatter", mode: "lines", line: { color: C.green }, name: "Potential" },
      { x: Array.from(t), y: Array.from(E), type: "scatter", mode: "lines", line: { color: "#E2E8F0", width: 2 }, name: "Total" },
    ], plotLayout("Energy per kg against time", "Time t (s)", "Energy (J/kg)"), { responsive: true });

    Plotly.react("plot-phase", [{ x: tDeg, y: Array.from(omega), mode: "markers", marker: { size: 3, color: Array.from(t), colorscale: "Plasma" }, name: "Phase" }],
      plotLayout("Phase portrait (θ̇ against θ)", "Angle θ (°)", "Angular velocity θ̇ (rad/s)"), { responsive: true });

    // Period against starting angle
    const angs = Array.from({ length: 90 }, (_, i) => i + 1);
    Plotly.react("plot-period", [
      { x: angs, y: angs.map((a) => P.seriesPeriod(L, g, a * Math.PI / 180)), type: "scatter", mode: "lines", line: { color: C.blue }, name: "Series period" },
      { x: [th0Deg], y: [Ts], type: "scatter", mode: "markers", marker: { color: C.red, size: 10 }, name: "Current angle" },
    ], plotLayout("Period against starting angle", "Starting angle θ₀ (°)", "Period T (s)"), { responsive: true });

    // Checks
    const Eend = E[E.length - 1];
    const drift = 100 * (Math.max(...E) - Math.min(...E)) / E[0];
    const errPeriod = Tm === null ? null : 100 * Math.abs(Tm - Ts) / Ts;
    let checkRows = [["Energy drift, undamped (%)", b === 0 ? drift.toFixed(4) : "not used", b === 0 ? (drift < 0.5 ? "PASS" : "REVIEW") : "n/a"]];
    if (b > 0) {
      const v2 = Array.from(omega, (w) => (L * w) ** 2);
      const diss = P.trapezoid(Array.from(v2, (x) => b * x), Array.from(t));
      const lost = E[0] - Eend;
      const errD = 100 * Math.abs(lost - diss) / E[0];
      checkRows.push(["Damping work–energy error (% of E₀)", errD.toFixed(4), errD < 1 ? "PASS" : "REVIEW"]);
    }
    checkRows.push(["Period vs series error (%)", errPeriod === null ? "—" : errPeriod.toFixed(4), errPeriod !== null && errPeriod < 1 ? "PASS" : "REVIEW"]);
    $("checks").innerHTML = `<table><thead><tr><th>Check</th><th>Error</th><th>Verdict</th></tr></thead><tbody>${checkRows.map(r => `<tr><td>${r[0]}</td><td>${r[1]}</td><td>${r[2]}</td></tr>`).join("")}</tbody></table>`;
  }

  // Re-run whenever any input changes
  ["L", "g", "th", "b", "tend"].forEach((id) => $(id).addEventListener("input", run));
  run();
})();