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

  function updateInitialPreview() {
    const { L, th0Deg } = readInputs();
    if (!(Number.isFinite(L) && L > 0 && Number.isFinite(th0Deg))) return;
    const th0 = th0Deg * Math.PI / 180;
    C.drawPendulum("pendulum-initial", L, th0, 0, `θ₀ = ${th0Deg.toFixed(1)}°`);
  }


  // 3D time explorer: a real carousel driven by the computed RK4 trajectory.
  function renderTimeExplorer(t, theta, omega, L) {
    const panel = $("tab-moments");
    let root = $("time-explorer");
    if (!root) {
      root = document.createElement("section");
      root.id = "time-explorer";
      root.className = "time-explorer";
      root.innerHTML = `
        <div class="time-explorer-head"><div><span class="section-kicker">INTERACTIVE TIMELINE</span><h3>Pendulum through time</h3><p>Drag the pixel slider or select a card to inspect the actual simulated state.</p></div><span class="time-readout" id="time-readout">0.000 s</span></div>
        <div class="time-carousel" id="time-carousel" tabindex="0" aria-label="Pendulum time carousel"></div>
        <div class="time-controls"><label class="time-slider-label" for="time-index">TIME <input id="time-index" type="range" min="0" max="1" value="0"></label><input id="time-exact" type="number" min="0" step="0.001" value="0" aria-label="Exact time in seconds"><button type="button" id="time-play" class="time-play">▶ Play</button></div>
        <p class="time-caption" id="time-caption" aria-live="polite">Initial release · zero angular velocity</p>`;
      panel.insertBefore(root, panel.firstChild);
    }
    const slider = $("time-index"), exact = $("time-exact"), carousel = $("time-carousel");
    slider.max = String(t.length - 1);
    exact.max = String(t[t.length - 1]);
    let current = 0, playTimer = null;
    function select(index) {
      current = Math.max(0, Math.min(t.length - 1, Math.round(index)));
      slider.value = String(current);
      exact.value = t[current].toFixed(3);
      $("time-readout").textContent = t[current].toFixed(3) + " s";
      const offsets = [-2, -1, 0, 1, 2];
      carousel.innerHTML = offsets.map((offset) => {
        const i = Math.max(0, Math.min(t.length - 1, current + offset * 250));
        const angle = (theta[i] * 180 / Math.PI).toFixed(1);
        const speed = (L * omega[i]).toFixed(3);
        return `<button type="button" class="time-card ${offset === 0 ? "is-front" : ""}" data-index="${i}" style="${offset === 0 ? "" : `transform:translateZ(${-Math.abs(offset) * 65}px) scale(${1 - Math.abs(offset) * .105}) rotateY(${offset * -8}deg);opacity:${1 - Math.abs(offset) * .15};filter:blur(${Math.abs(offset) * .65}px)`}">
          <span class="time-card-label">${t[i].toFixed(2)} s</span>
          <svg id="time-pend-${offset + 2}" class="pend-svg" viewBox="-2 -2 4 3"></svg>
          <span class="time-card-data">θ ${angle}° · v ${speed} m/s</span>
        </button>`;
      }).join("");
      offsets.forEach((offset) => {
        const i = Math.max(0, Math.min(t.length - 1, current + offset * 250));
        C.drawPendulum("time-pend-" + (offset + 2), L, theta[i], omega[i], "");
      });
      carousel.querySelectorAll(".time-card").forEach((card) => card.addEventListener("click", () => select(Number(card.dataset.index))));
      $("time-caption").textContent = "t = " + t[current].toFixed(3) + " s · angle " + (theta[current] * 180 / Math.PI).toFixed(2) + "° · angular velocity " + omega[current].toFixed(3) + " rad/s";
    }
    slider.oninput = () => select(Number(slider.value));
    exact.onchange = () => select(Number(exact.value) / P.DT);
    carousel.onkeydown = (event) => {
      if (event.key === "ArrowLeft") { event.preventDefault(); select(current - 250); }
      if (event.key === "ArrowRight") { event.preventDefault(); select(current + 250); }
    };
    $("time-play").onclick = () => {
      if (playTimer) {
        clearInterval(playTimer); playTimer = null; $("time-play").textContent = "▶ Play";
      } else {
        if (current >= t.length - 1) select(0);
        $("time-play").textContent = "Ⅱ Pause";
        playTimer = setInterval(() => {
          if (current >= t.length - 1) {
            clearInterval(playTimer); playTimer = null; $("time-play").textContent = "▶ Play"; return;
          }
          select(current + 40);
        }, 40);
      }
    };
    select(current);
  }

  function run() {
    const { L, g, th0Deg, b, tEnd } = readInputs();
    if (!(L > 0 && g > 0 && th0Deg > 0 && tEnd > 0 && b >= 0)) {
      $("status").innerHTML = `<p class="bad">Enter valid positive values for L, g, angle and time, and a non-negative damping value.</p>`;
      return;
    }
    // Reveal result panels only after a valid simulation is requested.
    $("results").hidden = false;
    $("analysis").hidden = false;

    const th0 = th0Deg * Math.PI / 180;
    const { t, theta, omega } = P.simulatePendulum(L, g, th0, b, tEnd);
    const E = P.energyPerKg(L, g, theta, omega);
    const Tm = P.measurePeriod(t, theta);
    const T0 = P.smallAnglePeriod(L, g);
    const Ts = P.seriesPeriod(L, g, th0);
    const bCrit = P.CRITICAL_DAMPING(L, g);
    const zeta = b / bCrit;
    const regime = b === 0 ? "Undamped" :
      (Math.abs(zeta - 1) <= 0.001 ? "Critically damped" :
        (zeta < 1 ? "Underdamped" : "Overdamped"));
    const halfLife = b > 0 ? (2 * Math.LN2 / b) : Infinity;

    $("status").innerHTML = Tm === null
      ? `<p class="bad">No complete oscillation found. This is expected for critical or overdamped motion; for underdamped motion, increase the simulation time.</p><p class="section-note">Damping regime: ${regime} (damping ratio ζ = ${zeta.toFixed(3)}).</p>`
      : `<p class="good">Oscillating. Measured period T = ${Tm.toFixed(3)} s. Damping regime: ${regime} (ζ = ${zeta.toFixed(3)}).</p>`;
    if (th0Deg > 15) {
      $("status").innerHTML += `<p class="warn">Starting angle above 15°: the small-angle formula is less accurate.</p>`;
    }

    const drift = 100 * (Math.max(...E) - Math.min(...E)) / E[0];

    C.renderCards("summary", [
      ["Measured period T (s)", Tm === null ? "—" : Tm.toFixed(3)],
      ["Small-angle period T₀ (s)", T0.toFixed(3)],
      ["Period ratio T / T₀", Tm === null ? "—" : (Tm / T0).toFixed(4)],
      ["Critical damping b꜀ (1/s)", bCrit.toFixed(3)],
      ["Damping ratio ζ = b / b꜀", zeta.toFixed(3)],
      ["Amplitude half-life (s)", isFinite(halfLife) ? halfLife.toFixed(2) : "no decay"],
      ["Energy change over run (%)", (100 * (E[E.length - 1] - E[0]) / E[0]).toFixed(3)],
      ["Energy drift, undamped (%)", b === 0 ? drift.toFixed(4) : "not used"],
    ]);

    // Four equally spaced reference times. For non-oscillatory regimes these
    // are snapshots over the undamped small-angle period, not cycle quarters.
    const Tu = Tm === null ? T0 : Tm;
    const labels = Tm === null
      ? ["Initial", "T₀/4", "T₀/2", "3T₀/4"]
      : ["t = 0", "T/4", "T/2", "3T/4"];
    const fracs = [0, 0.25, 0.5, 0.75];
    const idx = fracs.map((f) => Math.min(t.length - 1, Math.round((f * Tu) / P.DT)));

    $("moments").innerHTML = labels.map((lab, k) =>
      `<div class="moment"><div class="lbl">${lab} (${t[idx[k]].toFixed(2)} s)</div>
       <svg id="mom-${k}" class="pend-svg" viewBox="-2 -2 4 3"></svg></div>`).join("");
    idx.forEach((i, k) => {
      C.drawPendulum(`mom-${k}`, L, theta[i], omega[i], `θ = ${(theta[i] * 180 / Math.PI).toFixed(1)}°`);
    });
    C.renderTable("moments-table",
      ["Snapshot", "Time (s)", "Angle (°)", "Velocity (m/s)"],
      idx.map((i, k) => [labels[k], t[i].toFixed(3), (theta[i] * 180 / Math.PI).toFixed(2), (L * omega[i]).toFixed(3)]));

    C.drawPendulum("pendulum-initial", L, th0, 0, `θ₀ = ${th0Deg.toFixed(1)}°`);
    C.renderTable("initial-parameters", ["Input parameter", "Value"], [
      ["String length L", `${L.toFixed(2)} m`],
      ["Release angle θ₀", `${th0Deg.toFixed(1)}°`],
      ["Gravity", `${(g / P.G_EARTH).toFixed(2)} × gEarth (${g.toFixed(2)} m/s²)`],
      ["Damping b", `${b.toFixed(2)} 1/s`],
      ["Duration", `${tEnd.toFixed(1)} s`],
    ]);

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
      { x: tArr, y: Array.from(E), type: "scatter", mode: "lines", line: { color: K.grey, width: 2 }, name: "Total" },
    ], C.plotLayout("Energy per kg against time", "Time t (s)", "Energy (J/kg)"), { responsive: true });

    Plotly.react("plot-phase",
      [{ x: tDeg, y: Array.from(omega), mode: "markers", marker: { size: 3, color: tArr, colorscale: "Plasma" }, name: "Phase" }],
      C.plotLayout("Phase portrait (θ̇ against θ)", "Angle θ (°)", "Angular velocity θ̇ (rad/s)"), { responsive: true });

    const angs = Array.from({ length: 90 }, (_, i) => i + 1);
    Plotly.react("plot-period", [
      { x: angs, y: angs.map((a) => P.seriesPeriod(L, g, a * Math.PI / 180)), type: "scatter", mode: "lines", line: { color: K.blue }, name: "Series period" },
      { x: [th0Deg], y: [Ts], type: "scatter", mode: "markers", marker: { color: K.red, size: 10 }, name: "Current angle" },
    ], C.plotLayout("Period against starting angle (undamped approximation)", "Starting angle θ₀ (°)", "Period T (s)"), { responsive: true });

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
      errPeriod === null ? "not oscillating" : errPeriod.toFixed(4),
      errPeriod !== null && errPeriod < 1 ? "PASS" : (errPeriod === null ? "n/a" : "REVIEW")]);
    C.renderTable("checks", ["Check", "Error", "Verdict"], rows);
    renderTimeExplorer(t, theta, omega, L);
  }

  // Keep the initial-state preview live while hiding stale simulation results.
  ["L", "g", "th", "b", "tend"].forEach((id) => {
    $(id).addEventListener("input", () => {
      updateInitialPreview();
      $("results").hidden = true;
      $("analysis").hidden = true;
    });
    $(id).addEventListener("change", () => {
      updateInitialPreview();
      $("results").hidden = true;
      $("analysis").hidden = true;
    });
  });
  $("preset").addEventListener("change", updateInitialPreview);
  updateInitialPreview();

  $("simulate-btn").addEventListener("click", () => {
    const button = $("simulate-btn");
    button.classList.remove("launching"); void button.offsetWidth; button.classList.add("launching");
    window.setTimeout(() => button.classList.remove("launching"), 950);
    run();
    if (!$("results").hidden) $("results").scrollIntoView({ behavior: "smooth", block: "start" });
  });

  // Match the original PhysSim analysis workspace: five named tabs.
  const tabGroups = {
    "tab-moments": ["moments-section"],
    "tab-energy": ["time-analysis"],
    "tab-period": ["period-analysis"],
    "tab-checks": ["checks-section"],
    "tab-equations": ["equations"],
  };
  Object.entries(tabGroups).forEach(([panelId, ids]) => {
    const panel = document.getElementById(panelId);
    ids.forEach((id) => { const node = document.getElementById(id); if (node && panel) panel.appendChild(node); });
  });
  document.querySelectorAll(".analysis-tab").forEach((tab) => tab.addEventListener("click", () => {
    document.querySelectorAll(".analysis-tab").forEach((item) => {
      const active = item === tab;
      item.classList.toggle("active", active);
      item.setAttribute("aria-selected", String(active));
    });
    document.querySelectorAll(".analysis-panel").forEach((panel) => {
      const active = panel.id === tab.dataset.panel;
      panel.classList.toggle("active", active);
      panel.hidden = !active;
      if (active && window.Plotly) panel.querySelectorAll(".plot").forEach((plot) => {
        if (plot.data) Plotly.Plots.resize(plot);
      });
    });
  }));
  document.querySelectorAll("details").forEach((section) => section.addEventListener("toggle", () => {
    if (section.open && window.Plotly) section.querySelectorAll(".plot").forEach((plot) => { if (plot.data) Plotly.Plots.resize(plot); });
  }));
})();