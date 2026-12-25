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
    const { L, g, th0Deg, b, tEnd } = readInputs();
    if (!(Number.isFinite(L) && L > 0 && Number.isFinite(th0Deg))) return;
    const th0 = th0Deg * Math.PI / 180;
    C.drawPendulum("pendulum-initial", L, th0, 0, `θ₀ = ${th0Deg.toFixed(1)}°`);
    C.renderTable("initial-parameters", ["Input parameter", "Value"], [
      ["String length L", `${L.toFixed(2)} m`],
      ["Release angle θ₀", `${th0Deg.toFixed(1)}°`],
      ["Gravity", Number.isFinite(g) ? `${(g / P.G_EARTH).toFixed(2)} × gEarth (${g.toFixed(2)} m/s²)` : "—"],
      ["Damping b", Number.isFinite(b) ? `${b.toFixed(2)} 1/s` : "—"],
      ["Duration", Number.isFinite(tEnd) ? `${tEnd.toFixed(1)} s` : "—"],
    ]);
  }


  // UX Pilot 3D carousel, populated with SVG snapshots from the actual RK4 trajectory.
  let carouselMount = null;
  let logoMount = null;
  let explorerPlayTimer = null, explorerDynamicTimer = null, explorerDynamicToken = 0;

  async function pendulumSnapshot(angle, time, speed) {
    const cx = 120, cy = 42, radius = 110;
    const x = cx + radius * Math.sin(angle), y = cy + radius * Math.cos(angle);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="1600" viewBox="0 0 240 300">
      <defs>
        <marker id="velocityArrow" markerWidth="7" markerHeight="7" refX="5" refY="3" orient="auto"><path d="M0 0 L6 3 L0 6 Z" fill="#34d399"/></marker>
        <linearGradient id="rope" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#7dd3fc"/><stop offset="1" stop-color="#38bdf8"/></linearGradient>
        <radialGradient id="bob"><stop stop-color="#fff1b8"/><stop offset=".55" stop-color="#fbbf24"/><stop offset="1" stop-color="#d97706"/></radialGradient>
        <filter id="glow"><feGaussianBlur stdDeviation="5" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
      </defs>
      <rect width="240" height="300" rx="8" fill="#0B1120"/>
      <rect x="8" y="7" width="224" height="25" rx="7" fill="#111827" stroke="#334155"/>
      <text x="120" y="24" text-anchor="middle" fill="#F8FAFC" font-size="18" font-weight="700" font-family="Arial, sans-serif">t = ${time.toFixed(3)} s</text>
      <path d="M${cx-28} ${cy+radius} A${radius} ${radius} 0 0 0 ${cx+28} ${cy+radius}" fill="none" stroke="#64748b" stroke-width="1.6" stroke-dasharray="3 4" opacity=".55"/>
      <path d="M${cx} ${cy} L${x} ${y}" stroke="url(#rope)" stroke-width="3.5" stroke-linecap="round"/>
      <circle cx="${cx}" cy="${cy}" r="5" fill="#e2e8f0"/>
      <circle cx="${x}" cy="${y}" r="18" fill="#f59e0b" opacity=".18" filter="url(#glow)"/>
      <circle cx="${x}" cy="${y}" r="13" fill="url(#bob)" stroke="#fff7ed" stroke-width="1.5"/>
      ${Math.abs(speed) > 0.005 ? `<line x1="${x}" y1="${y}" x2="${x + 42 * Math.sign(speed) * Math.cos(angle)}" y2="${y - 42 * Math.sign(speed) * Math.sin(angle)}" stroke="#34d399" stroke-width="3" stroke-linecap="round" marker-end="url(#velocityArrow)"/>` : ""}
      <rect x="8" y="235" width="224" height="57" rx="8" fill="#111827" stroke="#334155"/>
      <text x="120" y="254" text-anchor="middle" fill="#7DD3FC" font-size="18" font-weight="700" font-family="Arial, sans-serif">θ = ${(angle * 180 / Math.PI).toFixed(2)}°</text>
      <text x="120" y="271" text-anchor="middle" fill="#F8FAFC" font-size="16" font-weight="700" font-family="Arial, sans-serif">Speed: ${Math.abs(speed).toFixed(3)} m/s</text>
      <text x="120" y="285" text-anchor="middle" fill="#34D399" font-size="12" font-weight="700" font-family="Arial, sans-serif">${Math.abs(speed) <= 0.005 ? "At rest · turning point" : speed > 0 ? "Moving counter-clockwise" : "Moving clockwise"}</text>
    </svg>`;
    // The exported carousel accepts raster image assets; rasterize each SVG frame.
    const image = new Image();
    image.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
    await new Promise((resolve, reject) => {
      image.onload = resolve;
      image.onerror = () => reject(new Error("Pendulum snapshot could not be rasterized"));
    });
    const canvas = document.createElement("canvas");
    canvas.width = 1280; canvas.height = 1600;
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

  // Keep the time explorer independent of a possibly stale/mismatched physics bundle.
  // Binary search also avoids assuming that samples always use the global DT constant.
  function interpolatePendulumState(times, angles, velocities, requestedTime) {
    const last = times.length - 1;
    if (last < 1) throw new Error("The simulation needs at least two time samples.");
    const endTime = Number(times[last]);
    const time = Math.max(Number(times[0]), Math.min(endTime, Number(requestedTime) || 0));
    let low = 0, high = last;
    while (low + 1 < high) {
      const mid = (low + high) >> 1;
      if (Number(times[mid]) <= time) low = mid;
      else high = mid;
    }
    const span = Number(times[low + 1]) - Number(times[low]);
    const fraction = span > 0 ? (time - Number(times[low])) / span : 0;
    return {
      time,
      theta: Number(angles[low]) + fraction * (Number(angles[low + 1]) - Number(angles[low])),
      omega: Number(velocities[low]) + fraction * (Number(velocities[low + 1]) - Number(velocities[low]))
    };
  }

  function renderTimeExplorer(t, theta, omega, L, g, damping) {
    if (explorerPlayTimer) { clearInterval(explorerPlayTimer); explorerPlayTimer = null; }
    if (explorerDynamicTimer) { clearTimeout(explorerDynamicTimer); explorerDynamicTimer = null; }
    explorerDynamicToken++;
    const panel = $("tab-moments");
    let root = $("time-explorer");
    if (!root) {
      root = document.createElement("section");
      root.id = "time-explorer";
      root.className = "time-explorer";
      root.innerHTML = `
        <div class="time-explorer-head"><div><span class="section-kicker">UX PILOT · 3D CAROUSEL</span><h3>Pendulum through time</h3><p>Select any instant to inspect its exact position, velocity, acceleration and energy.</p></div><span class="time-readout" id="time-readout">0.000 s</span></div>

        <div class="instant-state-layout">
          <div class="instant-visual"><div class="instant-visual-heading">LIVE POSITION &amp; VELOCITY</div><svg id="instant-pendulum-svg" viewBox="0 0 320 290" role="img" aria-label="Pendulum position and velocity at selected time"></svg><p id="instant-direction" class="instant-direction">At a turning point · instantaneously at rest</p></div>
          <div class="instant-metrics">
            <div><span>Angular displacement θ</span><strong id="instant-angle">—</strong></div>
            <div><span>Angular velocity ω</span><strong id="instant-omega">—</strong></div>
            <div><span>Tangential speed |v|</span><strong id="instant-speed">—</strong></div>
            <div><span>Angular acceleration α</span><strong id="instant-alpha">—</strong></div>
            <div><span>Kinetic energy / kg</span><strong id="instant-ke">—</strong></div>
            <div><span>Potential energy / kg</span><strong id="instant-pe">—</strong></div>
            <div class="instant-total"><span>Total energy / kg</span><strong id="instant-energy">—</strong></div>
          </div>
        </div>
        <div class="carousel-divider"><span>TRAJECTORY OVERVIEW</span><small>Choose a representative point; the live state above follows the exact selected time.</small></div>
        <div class="uxp-carousel-host" id="uxp-carousel-host" aria-label="Three-dimensional pendulum trajectory carousel"></div>
        <div class="time-controls"><label class="time-slider-label" for="time-index">SELECT TIME (s) <input id="time-index" type="range" min="0" max="1" step="0.001" value="0"><div class="uxp-slider-window time-uxp-slider-window"><div id="uxp-carousel-slider" class="uxp-slider-host" aria-label="Time pixel slider"></div></div></label><input id="time-exact" type="number" min="0" step="0.001" value="0" aria-label="Exact time in seconds"><button type="button" id="time-play" class="time-play">▶ Play</button></div>
        <p class="time-caption" id="time-caption" aria-live="polite">Initial release · zero angular velocity</p>`;
      panel.insertBefore(root, panel.firstChild);
    }
    const slider = $("time-index"), exact = $("time-exact");
    const samples = Array.from({ length: 16 }, (_, n) => Math.round(n * (t.length - 1) / 15));
    const assetsPromise = Promise.all(samples.map(async (i) => ({ slot: "pictures", use: "image", data: await pendulumSnapshot(theta[i], t[i], L * omega[i]) })));
    const labels = samples.map((i) => t[i].toFixed(2) + " s");
    const maxTime = t[t.length - 1];
    slider.min = "0";
    slider.max = String(maxTime);
    slider.step = "0.001";
    slider.value = "0";
    exact.min = "0";
    exact.max = String(maxTime);
    const timeUxpHost = $("uxp-carousel-slider");
    if (timeUxpHost && !timeUxpHost.dataset.timeSliderMounted) {
      timeUxpHost.dataset.timeSliderMounted = "pending";
      Promise.all([
        import(new URL("uxpilot/controls/effect.js", document.baseURI).href),
        fetch(new URL("uxpilot/controls/slider.json", document.baseURI)).then((r) => r.json())
      ]).then(async ([{ mount }, config]) => {
        const intervals = 100;
        config.settings = {
          ...config.settings, component: "slider", min: 0, max: intervals,
          ticks: 65, value: 0, label: "Select time",
          theme: document.documentElement.dataset.theme || "dark",
          colours: "custom", colour1: "#38BDF8", colour2: "#10B981", colour3: "#F59E0B"
        };
        await mount(timeUxpHost, config);
        timeUxpHost.addEventListener("uxp-effect:slider", (event) => {
          const idx = Math.max(0, Math.min(intervals, Number(event.detail?.value) || 0));
          const maxT = Number(slider.max) || maxTime;
          select((idx / intervals) * maxT);
        });
        timeUxpHost.closest(".uxp-slider-window")?.classList.add("uxp-mounted");
        slider.style.display = "none";
        timeUxpHost.dataset.timeSliderMounted = "true";
      }).catch((err) => {
        console.warn("Carousel UX Pilot slider could not mount; using native range:", err);
        timeUxpHost.dataset.timeSliderMounted = "failed";
      });
    }
    exact.step = "0.001";
    let current = 0, carouselAssets = [], carouselSettings = null, pendingCarouselState = null, carouselUpdating = false;
    function select(time) {
      current = Math.max(0, Math.min(t[t.length - 1], Number(time) || 0));
      const state = interpolatePendulumState(t, theta, omega, current);
      slider.value = String(current);
      exact.value = current.toFixed(3);
      const velocity = L * state.omega;
      const alpha = -(g / L) * Math.sin(state.theta) - damping * state.omega;
      const speed = Math.abs(velocity);
      const direction = Math.abs(state.omega) <= 0.005 ? "At a turning point · instantaneously at rest" : (state.omega > 0 ? "Moving counter-clockwise" : "Moving clockwise");
      const x = 160 + 130 * Math.sin(state.theta), y = 34 + 130 * Math.cos(state.theta);
      const arrowScale = Math.min(48, 13 + speed * 15), sign = Math.sign(state.omega);
      const vx = sign * Math.cos(state.theta), vy = -sign * Math.sin(state.theta);
      const ke = 0.5 * speed * speed, pe = g * L * (1 - Math.cos(state.theta));
      $("instant-pendulum-svg").innerHTML =
        '<defs><marker id="instantVelocityArrow" markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto"><path d="M0 0 L8 4 L0 8 Z" fill="#35E59A"/></marker></defs>' +
        '<path d="M30 34 A130 130 0 0 0 290 34" fill="none" stroke="#64748b" stroke-width="2" stroke-dasharray="5 6"/>' +
        '<line x1="160" y1="34" x2="160" y2="170" stroke="#64748b" stroke-dasharray="4 5" opacity=".7"/>' +
        '<line x1="160" y1="34" x2="' + x + '" y2="' + y + '" stroke="#7dd3fc" stroke-width="5" stroke-linecap="round"/>' +
        '<circle cx="160" cy="34" r="7" fill="#e2e8f0"/><circle cx="' + x + '" cy="' + y + '" r="23" fill="#f59e0b" opacity=".18"/>' +
        '<circle cx="' + x + '" cy="' + y + '" r="16" fill="#fbbf24" stroke="#fff7ed" stroke-width="2"/>' +
        (speed > 0.005 ? '<line x1="' + x + '" y1="' + y + '" x2="' + (x + vx * arrowScale) + '" y2="' + (y + vy * arrowScale) + '" stroke="#35E59A" stroke-width="4" stroke-linecap="round" marker-end="url(#instantVelocityArrow)"/>' : '') +
        '<text x="160" y="242" text-anchor="middle" fill="#E2E8F0" font-size="12">' + (state.theta * 180 / Math.PI).toFixed(2) + '°</text>';
      $("instant-direction").textContent = direction;
      $("instant-angle").textContent = (state.theta * 180 / Math.PI).toFixed(2) + "°";
      $("instant-omega").textContent = state.omega.toFixed(4) + " rad/s";
      $("instant-speed").textContent = speed.toFixed(4) + " m/s";
      $("instant-alpha").textContent = alpha.toFixed(4) + " rad/s²";
      $("instant-ke").textContent = ke.toFixed(4) + " J/kg";
      $("instant-pe").textContent = pe.toFixed(4) + " J/kg";
      $("instant-energy").textContent = (ke + pe).toFixed(4) + " J/kg";
      $("time-readout").textContent = current.toFixed(3) + " s";
      $("time-caption").textContent = "t = " + current.toFixed(3) + " s · θ = " + (state.theta * 180 / Math.PI).toFixed(2) + "° · speed = " + speed.toFixed(3) + " m/s · " + direction;
      let frame = 0;
      for (let i = 0; i < samples.length; i++) {
        if (current <= t[samples[i]]) { frame = i; break; }
        frame = i;
      }
      if (carouselMount) carouselMount.show({ card: frame });
      // Keep only the newest requested state while an image/card update is in flight.
      // This is a throttle queue, not a debounce: playback must keep advancing.
      pendingCarouselState = { frame, theta: state.theta, time: current, velocity };
      if (carouselMount && carouselSettings && carouselAssets.length && !carouselUpdating) {
        carouselUpdating = true;
        (async () => {
          try {
            while (pendingCarouselState && carouselMount) {
              const selected = pendingCarouselState;
              pendingCarouselState = null;
              const image = await pendulumSnapshot(selected.theta, selected.time, selected.velocity);
              const nextAssets = carouselAssets.slice();
              nextAssets[selected.frame] = { slot: "pictures", use: "image", data: image };
              await carouselMount.update({ settings: carouselSettings, assets: nextAssets });
              carouselAssets = nextAssets;
              carouselMount.show({ card: selected.frame });
            }
          } catch (error) {
            console.error("Could not refresh the selected carousel frame:", error);
          } finally {
            carouselUpdating = false;
          }
        })();
      }
    }
    slider.oninput = () => select(Number(slider.value));
    exact.onchange = () => select(Number(exact.value));
    $("time-play").onclick = () => {
      if (explorerPlayTimer) { clearInterval(explorerPlayTimer); explorerPlayTimer = null; $("time-play").textContent = "▶ Play"; }
      else {
        if (current >= t[t.length - 1]) select(0);
        $("time-play").textContent = "Ⅱ Pause";
        explorerPlayTimer = setInterval(() => {
          if (current >= t[t.length - 1]) { clearInterval(explorerPlayTimer); explorerPlayTimer = null; $("time-play").textContent = "▶ Play"; return; }
          select(Math.min(t[t.length - 1], current + 0.04));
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
        carouselAssets = assets;
        // Keep the exported UX Pilot carousel geometry and motion intact.
        // Only adapt its palette and content labels for PhysSim.
        config.settings = {
          ...config.settings,
          count: assets.length,
          // Keep the UX Pilot orbit, but make the neighbouring time snapshots
          // readable instead of burying them under the export's heavy depth haze.
          frontSize: 112,
          depth: 78,
          // Restore the original surrounding-card hierarchy; keep the main card clear.
          blur: 28,
          focus: 16,
          haze: 26,
          page: "#0B1120",
          ink: "#E2E8F0",
          title: "Pendulum motion",
          caption: "Simulation"
        };
        carouselSettings = config.settings;
        config.playback = { playing: false, timeSeconds: 0 };
        config.assets = assets;
        if (carouselMount) await carouselMount.update({ settings: config.settings, assets });
        else carouselMount = await mount($("uxp-carousel-host"), config);
        const host = $("uxp-carousel-host");
        if (!host.dataset.timeSyncBound) {
          host.addEventListener("uxp-carousel", (event) => {
            const picture = Number(event.detail?.picture);
            if (!Number.isInteger(picture) || picture < 0 || picture >= samples.length) return;
            select(t[samples[picture]]);
          });
          host.dataset.timeSyncBound = "true";
        }
        select(current);
      } catch (error) {
        console.error("UX Pilot carousel could not mount:", error);
        $("uxp-carousel-host").textContent = "The 3D carousel could not be loaded. The time slider remains available.";
      }
    })();
  }

  let shipMount = null;
  let analysisModeMount = null;
  window.addEventListener("physim:themechange", (event) => {
    const theme = event.detail?.theme;
    [shipMount, analysisModeMount].forEach((mount) => {
      if (mount && theme) mount.update({ settings: { theme } }).catch((error) => {
        console.warn("UX Pilot component theme refresh failed:", error);
      });
    });
  });
  async function mountUxPilotShip() {
    const host = $("uxp-ship-host");
    const fallback = $("simulate-btn");
    if (!host || shipMount) return;
    try {
      const [{ mount }, response] = await Promise.all([
        import(new URL("uxpilot/controls/effect.js", document.baseURI).href),
        fetch(new URL("uxpilot/controls/ship.json", document.baseURI))
      ]);
      if (!response.ok) throw new Error("Ship button settings could not be loaded");
      const config = await response.json();
      config.settings = {
        ...config.settings, component: "ship", label: "Simulate",
        theme: document.documentElement.dataset.theme || "dark",
        colours: "custom", colour1: "#38BDF8", colour2: "#10B981", colour3: "#F59E0B"
      };
      host.addEventListener("uxp-effect:ship", () => {
        run();
        if (!$("results").hidden) $("results").scrollIntoView({ behavior: "smooth", block: "start" });
      });
      shipMount = await mount(host, config);
      if (fallback) fallback.classList.add("uxp-fallback-hidden");
    } catch (error) {
      console.error("UX Pilot Ship Button could not mount; using the native Simulate button:", error);
    }
  }

  async function mountAnalysisModeSwitch() {
    const host = $("analysis-mode-host");
    if (!host || analysisModeMount || $("analysis").hidden) return;
    const panels = ["tab-moments", "tab-energy", "tab-period", "tab-checks", "tab-equations"];
    try {
      const [{ mount }, response] = await Promise.all([
        import(new URL("uxpilot/controls/effect.js", document.baseURI).href),
        fetch(new URL("uxpilot/controls/mode.json", document.baseURI))
      ]);
      if (!response.ok) throw new Error("Analysis mode settings could not be loaded");
      const config = await response.json();
      config.settings = {
        ...config.settings, component: "mode",
        options: ["Moments", "Energy", "Period", "Checks", "Equations"],
        value: 0, label: "Explore results",
        theme: document.documentElement.dataset.theme || "dark",
        colours: "custom", colour1: "#38BDF8", colour2: "#10B981", colour3: "#F59E0B"
      };
      host.addEventListener("uxp-effect:mode", (event) => {
        const index = Math.max(0, Math.min(panels.length - 1, Number(event.detail?.index) || 0));
        const tab = document.querySelector('.analysis-tab[data-panel="' + panels[index] + '"]');
        tab?.click();
      });
      analysisModeMount = await mount(host, config);
      const nativeTabs = document.querySelector(".analysis-tabs");
      if (nativeTabs) {
        nativeTabs.hidden = true;
        nativeTabs.classList.add("uxp-fallback-hidden");
      }
    } catch (error) {
      console.error("UX Pilot analysis mode switch could not mount; using the native tabs:", error);
    }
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
      ["Snapshot", "Time (s)", "Angle θ (°)", "Signed tangential velocity vₜ (m/s)"],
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
    renderTimeExplorer(t, theta, omega, L, g, b);
    window.requestAnimationFrame(() => C.positionPillThumb && C.positionPillThumb("analysis-tabs", "analysis-thumb"));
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
  mountUxPilotShip();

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
  const syncAnalysisThumb = () => C.positionPillThumb && C.positionPillThumb("analysis-tabs", "analysis-thumb");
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
    syncAnalysisThumb();
  }));
  window.addEventListener("resize", syncAnalysisThumb);
  window.requestAnimationFrame(syncAnalysisThumb);
  document.querySelectorAll("details").forEach((section) => section.addEventListener("toggle", () => {
    if (section.open && window.Plotly) section.querySelectorAll(".plot").forEach((plot) => { if (plot.data) Plotly.Plots.resize(plot); });
  }));
})();