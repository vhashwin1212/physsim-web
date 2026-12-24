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


  // UX Pilot 3D carousel, populated with SVG snapshots from the actual RK4 trajectory.
  let carouselMount = null;
  let logoMount = null;

  async function pendulumSnapshot(angle, time, speed) {
    const cx = 120, cy = 42, radius = 184;
    const x = cx + radius * Math.sin(angle), y = cy + radius * Math.cos(angle);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="800" viewBox="0 0 240 300">
      <defs>
        <marker id="velocityArrow" markerWidth="7" markerHeight="7" refX="5" refY="3" orient="auto"><path d="M0 0 L6 3 L0 6 Z" fill="#34d399"/></marker>
        <linearGradient id="rope" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#7dd3fc"/><stop offset="1" stop-color="#38bdf8"/></linearGradient>
        <radialGradient id="bob"><stop stop-color="#fff1b8"/><stop offset=".55" stop-color="#fbbf24"/><stop offset="1" stop-color="#d97706"/></radialGradient>
        <filter id="glow"><feGaussianBlur stdDeviation="5" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
      </defs>
      <rect width="240" height="300" rx="8" fill="#0B1120"/>
      <path d="M${cx-28} ${cy+radius} A${radius} ${radius} 0 0 0 ${cx+28} ${cy+radius}" fill="none" stroke="#64748b" stroke-width="1.6" stroke-dasharray="3 4" opacity=".55"/>
      <path d="M${cx} ${cy} L${x} ${y}" stroke="url(#rope)" stroke-width="3.5" stroke-linecap="round"/>
      <circle cx="${cx}" cy="${cy}" r="5" fill="#e2e8f0"/>
      <circle cx="${x}" cy="${y}" r="18" fill="#f59e0b" opacity=".18" filter="url(#glow)"/>
      <circle cx="${x}" cy="${y}" r="13" fill="url(#bob)" stroke="#fff7ed" stroke-width="1.5"/>
      ${Math.abs(speed) > 0.005 ? `<line x1="${x}" y1="${y}" x2="${x + 42 * Math.sign(speed) * Math.cos(angle)}" y2="${y - 42 * Math.sign(speed) * Math.sin(angle)}" stroke="#34d399" stroke-width="3" stroke-linecap="round" marker-end="url(#velocityArrow)"/>` : ""}
      <rect x="10" y="258" width="220" height="32" rx="8" fill="#111827" stroke="#334155"/>
      <text x="120" y="271" text-anchor="middle" fill="#E2E8F0" font-size="9" font-family="Arial">Speed: ${Math.abs(speed).toFixed(3)} m/s</text>
      <text x="120" y="283" text-anchor="middle" fill="#34d399" font-size="9" font-family="Arial">${Math.abs(speed) <= 0.005 ? "Direction: instantaneously at rest" : `Direction: ${speed > 0 ? "+θ (increasing angle)" : "−θ (decreasing angle)"}`}</text>
    </svg>`;
    // The exported carousel accepts raster image assets; rasterize each SVG frame.
    const image = new Image();
    image.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
    await new Promise((resolve, reject) => {
      image.onload = resolve;
      image.onerror = () => reject(new Error("Pendulum snapshot could not be rasterized"));
    });
    const canvas = document.createElement("canvas");
    canvas.width = 640; canvas.height = 800;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas 2D is unavailable for carousel snapshots");
    context.drawImage(image, 0, 0);
    return canvas.toDataURL("image/png");
  }

  async function mountPendulumLogo() {
    const host = $("logo-effect");
    if (!host || logoMount) return;
    try {
      const [{ mount }, response] = await Promise.all([
        import(new URL("uxpilot/logo%20reveal/effect.js", document.baseURI).href),
        fetch(new URL("uxpilot/logo%20reveal/settings.json", document.baseURI))
      ]);
      if (!response.ok) throw new Error("Logo settings could not be loaded");
      const config = await response.json();
      const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><path d="M50 10 A39 39 0 0 1 88 49" fill="none" stroke="#38BDF8" stroke-width="2" stroke-dasharray="3 4" opacity=".8"/><circle cx="50" cy="10" r="5" fill="#E2E8F0" stroke="#38BDF8" stroke-width="2"/><g class="pendulum-logo-arm"><path d="M50 10 L50 72" stroke="#38BDF8" stroke-width="3.5" stroke-linecap="round"/><circle cx="50" cy="76" r="11" fill="#F59E0B" stroke="#FFF7ED" stroke-width="2"/><circle cx="46" cy="72" r="3" fill="#FFF7ED" opacity=".75"/></g></svg>';
      host.innerHTML = '<div class="logo-static-mark" aria-hidden="true">' + svg + '</div><div class="logo-effect-canvas" aria-hidden="true"></div>';
      const effectHost = host.querySelector(".logo-effect-canvas");
      config.settings = {
        ...config.settings, glowColor: "#38BDF8", innerColor: "#10263A",
        middleColor: "#38BDF8", outerColor: "#F8FAFC", mark: "logo",
        logoScale: 1, glow: 3, glowRadius: 0.18, lineContrast: 1,
        stripes: 88, depth: 0.2, transparentBackground: true, loop: true
      };
      config.assets = [{ slot: "logo", use: "image", data: "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg) }];
      logoMount = await mount(effectHost, config);
    } catch (error) {
      console.error("PhysSim logo reveal could not mount:", error);
      host.classList.add("logo-effect-failed");
    }
  }

  function renderTimeExplorer(t, theta, omega, L) {
    const panel = $("tab-moments");
    let root = $("time-explorer");
    if (!root) {
      root = document.createElement("section");
      root.id = "time-explorer";
      root.className = "time-explorer";
      root.innerHTML = `
        <div class="time-explorer-head"><div><span class="section-kicker">UX PILOT · 3D CAROUSEL</span><h3>Pendulum through time</h3><p>Each frame is generated from the numerical trajectory calculated by the RK4 solver.</p></div><span class="time-readout" id="time-readout">0.000 s</span></div>
        <div class="uxp-carousel-host" id="uxp-carousel-host" aria-label="Three-dimensional pendulum time carousel"></div>
        <div class="time-controls"><label class="time-slider-label" for="time-index">TIME <input id="time-index" type="range" min="0" max="1" value="0"></label><input id="time-exact" type="number" min="0" step="0.001" value="0" aria-label="Exact time in seconds"><button type="button" id="time-play" class="time-play">▶ Play</button></div>
        <p class="time-caption" id="time-caption" aria-live="polite">Initial release · zero angular velocity</p>`;
      panel.insertBefore(root, panel.firstChild);
    }
    const slider = $("time-index"), exact = $("time-exact");
    const samples = Array.from({ length: 16 }, (_, n) => Math.round(n * (t.length - 1) / 15));
    const assetsPromise = Promise.all(samples.map(async (i) => ({ slot: "pictures", use: "image", data: await pendulumSnapshot(theta[i], t[i], L * omega[i]) })));
    const labels = samples.map((i) => t[i].toFixed(2) + " s");
    slider.max = String(t.length - 1);
    exact.max = String(t[t.length - 1]);
    let current = 0, playTimer = null;
    function select(index) {
      current = Math.max(0, Math.min(t.length - 1, Math.round(index)));
      slider.value = String(current);
      exact.value = t[current].toFixed(3);
      $("time-readout").textContent = t[current].toFixed(3) + " s";
      const velocity = L * omega[current];
      const direction = Math.abs(velocity) <= 0.005 ? "instantaneously at rest" : (velocity > 0 ? "toward +θ (increasing angle)" : "toward −θ (decreasing angle)");
      $("time-caption").textContent = "t = " + t[current].toFixed(3) + " s · angle " + (theta[current] * 180 / Math.PI).toFixed(2) + "° · speed " + Math.abs(velocity).toFixed(3) + " m/s · " + direction;
      if (carouselMount) {
        const frame = Math.round(current / Math.max(1, t.length - 1) * (samples.length - 1));
        carouselMount.show({ card: frame });
      }
    }
    slider.oninput = () => select(Number(slider.value));
    exact.onchange = () => select(Math.round(Number(exact.value) / P.DT));
    $("time-play").onclick = () => {
      if (playTimer) { clearInterval(playTimer); playTimer = null; $("time-play").textContent = "▶ Play"; }
      else {
        if (current >= t.length - 1) select(0);
        $("time-play").textContent = "Ⅱ Pause";
        playTimer = setInterval(() => {
          if (current >= t.length - 1) { clearInterval(playTimer); playTimer = null; $("time-play").textContent = "▶ Play"; return; }
          select(current + 40);
        }, 40);
      }
    };
    select(0);
    (async () => {
      try {
        const [{ mount }, response] = await Promise.all([
          import(new URL("uxpilot/carousel/effect.js", document.baseURI).href),
          fetch(new URL("uxpilot/carousel/settings.json", document.baseURI))
        ]);
        if (!response.ok) throw new Error("Carousel settings could not be loaded");
        const config = await response.json();
        const assets = await assetsPromise;
        // Keep the exported UX Pilot carousel geometry and motion intact.
        // Only adapt its palette and content labels for PhysSim.
        config.settings = {
          ...config.settings,
          page: "#0B1120",
          ink: "#E2E8F0",
          title: "Pendulum motion",
          caption: "Simulation"
        };
        config.playback = { playing: false, timeSeconds: 0 };
        config.assets = assets;
        if (carouselMount) await carouselMount.update({ settings: config.settings, assets });
        else carouselMount = await mount($("uxp-carousel-host"), config);
        select(current);
      } catch (error) {
        console.error("UX Pilot carousel could not mount:", error);
        $("uxp-carousel-host").textContent = "The 3D carousel could not be loaded. The time slider remains available.";
      }
    })();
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
  mountPendulumLogo();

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