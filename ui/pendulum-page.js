// ui/pendulum-page.js
// Page logic only: reads inputs, runs physics, calls shared helpers.
// Needs physics/pendulum.js and ui/common.js to load first.

(function () {
  const P = window.Pendulum;
  const C = window.Common;
  const { $, num, COLORS: K } = C;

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
    C.renderCards("summary", [
      ["Measured period T (s)", Tm === null ? "—" : Tm.toFixed(3)],
      ["Small-angle period T₀ (s)", T0.toFixed(3)],
      ["Period ratio T / T₀", Tm === null ? "—" : (Tm / T0).toFixed(4)],
      ["Critical damping 2√(g/L) (1/s)", bCrit.toFixed(3)],
      ["Amplitude half-life (s)", isFinite(halfLife) ? halfLife.toFixed(2) : "no decay"],
      ["Energy change over run (%)", (100 * (E[E.length - 1] - E[0]) / E[0]).toFixed(3)],
    ]);

    // Four moments: t = 0, T/4, T/2, 3T/4
    const Tu = Tm === null ? T0 : Tm;
    const labels = ["t = 0", "T/4", "T/2", "3T/4"];
    const fracs = [0, 0.25, 0.5, 0.75];
    const idx = fracs.map((f) => Math.min(t.length - 1, Math.round((f * Tu) / P.DT)));

    $("moments").innerHTML = labels.map((lab, k) =>
      `<div class="moment"><div class="lbl">${lab} (${t[idx[k]].toFixed(2)} s)</div>
       <svg id="mom-${k}" class="pend-svg" viewBox="-2 -2 4 3"></svg></div>`).join("");
    idx.forEach((i, k) => {
      C.drawPendulum(`mom-${k}`, L, theta[i], omega[i], `θ = ${(theta[i] * 180 / Math.PI).toFixed(1)}°`);
    });
    C.renderTable("moments-table",
      ["Moment", "Time (s)", "Angle (°)", "Velocity (m/s)"],
      idx.map((i, k) => [labels[k], t[i].toFixed(3), (theta[i] * 180 / Math.PI).toFixed(2), (L * omega[i]).toFixed(3)]));

    // Initial state preview
    C.drawPendulum("pendulum-initial", L, th0, 0, `θ₀ = ${th0Deg.toFixed(1)}°`);

    // Plots
    const tArr = Array.from(t);
    const tDeg = Array.from(theta, (x) => x * 180 / Math.PI);
    const kin = Array.from(omega, (w) => 0.5 * (L * w) ** 2);
    const pot = Array.from(theta, (th) => g * L * (1 - Math.cos(th)));

    Plotly.react("plot-angle",
      [{ x: tArr, y: tDeg, type: "scatter", mode: "lines", line: { color: K.blue }, name: "Angle" }],
      C.plotLayout("Swing angle against time", "Time t (s)", "Angle θ (°)"), { responsive: true });

    Plotly.react("plot-energy", [
      { x: tArr, y: kin, type: "scatter", mode: "lines", line: { color: K.red }, name: "Kinetic" },
      { x: tArr, y: pot, type: "scatter", mode: "lines", line: { color: K.green }, name: "Potential" },
      { x: tArr, y: Array.from(E), type: "scatter", mode: "lines", line: { color: "#0F172A", width: 2 }, name: "Total" },
    ], C.plotLayout("Energy per kg against time", "Time t (s)", "Energy (J/kg)"), { responsive: true });

    Plotly.react("plot-phase",
      [{ x: tDeg, y: Array.from(omega), mode: "markers", marker: { size: 3, color: tArr, colorscale: "Plasma" }, name: "Phase" }],
      C.plotLayout("Phase portrait (θ̇ against θ)", "Angle θ (°)", "Angular velocity θ̇ (rad/s)"), { responsive: true });

    const angs = Array.from({ length: 90 }, (_, i) => i + 1);
    Plotly.react("plot-period", [
      { x: angs, y: angs.map((a) => P.seriesPeriod(L, g, a * Math.PI / 180)), type: "scatter", mode: "lines", line: { color: K.blue }, name: "Series period" },
      { x: [th0Deg], y: [Ts], type: "scatter", mode: "markers", marker: { color: K.red, size: 10 }, name: "Current angle" },
    ], C.plotLayout("Period against starting angle", "Starting angle θ₀ (°)", "Period T (s)"), { responsive: true });

    // Checks
    const drift = 100 * (Math.max(...E) - Math.min(...E)) / E[0];
    const errPeriod = Tm === null ? null : 100 * Math.abs(Tm - Ts) / Ts;
    const rows = [];
    rows.push(["Energy drift, undamped (%)",
      b === 0 ? drift.toFixed(4) : "not used",
      b === 0 ? (drift < 0.5 ? "PASS" : "REVIEW") : "n/a"]);
    if (b > 0) {
      const v2 = Array.from(omega, (w) => (L * w) ** 2);
      const diss = P.trapezoid(Array.from(v2, (x) => b * x), tArr);
      const errD = 100 * Math.abs((E[0] - E[E.length - 1]) - diss) / E[0];
      rows.push(["Damping work–energy error (% of E₀)", errD.toFixed(4), errD < 1 ? "PASS" : "REVIEW"]);
    }
    rows.push(["Period vs series error (%)",
      errPeriod === null ? "—" : errPeriod.toFixed(4),
      errPeriod !== null && errPeriod < 1 ? "PASS" : "REVIEW"]);
    C.renderTable("checks", ["Check", "Error", "Verdict"], rows);
  }

  C.onInputs(["L", "g", "th", "b", "tend"], run);
  run();
})();