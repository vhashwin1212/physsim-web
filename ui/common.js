// ui/common.js
// Shared UI helpers for every simulation page.
// Plain browser globals: exposes window.Common.

(function () {
  const $ = (id) => document.getElementById(id);
  const num = (id) => parseFloat($(id).value);

  // Plot colours follow the active PhysSim theme.
  const COLORS = { blue: "#36C5FF", green: "#35E59A", red: "#FF4D6D", orange: "#FFB84D", grey: "#CBD5E1", purple: "#B69CFF" };

  let uxPilotModulePromise = null;
  let themeModeMount = null;
  let themeModeSettings = null;
  const pixelSliderMounts = new Map();
  const pixelSliderBindings = new Map();
  const PIXEL_LABELS = {
    L: "Length L (m)", g: "Gravity", th: "Initial angle", b: "Damping b (1/s)", tend: "Simulation duration (s)"
  };
  function loadUxPilotModule() {
    if (!uxPilotModulePromise) {
      uxPilotModulePromise = import(new URL("uxpilot/controls/effect.js", document.baseURI).href);
    }
    return uxPilotModulePromise;
  }
  async function loadUxPilotSettings(name) {
    const response = await fetch(new URL("uxpilot/controls/" + name + ".json", document.baseURI));
    if (!response.ok) throw new Error("UX Pilot " + name + " settings could not be loaded");
    return response.json();
  }
  async function mountThemeMode(theme) {
    const host = $("theme-mode-host");
    if (!host || themeModeMount) return;
    try {
      const [{ mount }, config] = await Promise.all([loadUxPilotModule(), loadUxPilotSettings("mode")]);
      config.settings = {
        ...config.settings, component: "mode", options: ["Dark", "Light"],
        value: theme === "dark" ? 0 : 1, label: "Appearance", theme,
        colours: "custom", colour1: "#38BDF8", colour2: "#10B981", colour3: "#F59E0B"
      };
      themeModeSettings = config.settings;
      themeModeMount = await mount(host, config);
      host.addEventListener("uxp-effect:mode", (event) => {
        applyTheme(Number(event.detail?.index) === 0 ? "dark" : "light");
      });
      host.closest(".theme-mode-window")?.classList.add("uxp-mounted");
      $("theme-toggle")?.classList.add("uxp-fallback-hidden");
    } catch (error) {
      console.error("UX Pilot appearance switch could not mount; using the native switch:", error);
    }
  }
  async function mountPixelSlider(host, field, id) {
    const min = Number(field.min), max = Number(field.max), step = Number(field.step) || 1;
    const intervals = Math.max(1, Math.round((max - min) / step));
    const current = Math.max(0, Math.min(intervals, Math.round((Number(field.value) - min) / step)));
    const previous = pixelSliderMounts.get(id);
    if (previous) {
      try { previous.dispose?.(); } catch (_) {}
      pixelSliderMounts.delete(id);
      host.replaceChildren();
    }
    const [{ mount }, config] = await Promise.all([loadUxPilotModule(), loadUxPilotSettings("slider")]);
    config.settings = {
      ...config.settings, component: "slider", min: 0, max: intervals,
      ticks: 65, value: current, label: PIXEL_LABELS[id] || id,
      theme: document.documentElement.dataset.theme || "dark",
      colours: "custom", colour1: "#38BDF8", colour2: "#10B981", colour3: "#F59E0B"
    };
    const instance = await mount(host, config);
    pixelSliderMounts.set(id, instance);
    pixelSliderBindings.set(host.id, { field, min, step, intervals });
    if (host.dataset.sliderEventBound !== "true") {
      host.addEventListener("uxp-effect:slider", (event) => {
        const binding = pixelSliderBindings.get(host.id);
        if (!binding) return;
        const index = Math.max(0, Math.min(binding.intervals, Math.round(Number(event.detail?.value) || 0)));
        const value = binding.min + index * binding.step;
        binding.field.value = String(Number(value.toFixed(6)));
        binding.field.dispatchEvent(new Event("input", { bubbles: true }));
      });
      host.dataset.sliderEventBound = "true";
    }
    host.closest(".uxp-slider-window")?.classList.add("uxp-mounted");
    const nativeRange = $(id + "-range");
    if (nativeRange) nativeRange.style.display = "none";
  }
  async function initPixelSliders() {
    const hosts = Array.from(document.querySelectorAll(".uxp-slider-host"));
    if (!hosts.length) return;
    for (const host of hosts) {
      const id = host.id.replace("uxp-slider-", "");
      const field = $(id);
      if (!field) continue;
      try {
        await mountPixelSlider(host, field, id);
        field.addEventListener("change", () => {
          mountPixelSlider(host, field, id).catch((error) => console.error("Could not sync UX Pilot slider:", error));
        });
      } catch (error) {
        console.error("UX Pilot slider " + id + " could not mount; using the native slider:", error);
      }
    }
    const preset = $("preset");
    if (preset) preset.addEventListener("change", () => {
      window.setTimeout(() => hosts.forEach((host) => {
        const id = host.id.replace("uxp-slider-", ""), field = $(id);
        if (field) mountPixelSlider(host, field, id).catch((error) => console.error("Could not refresh UX Pilot slider:", error));
      }), 0);
    });
  }

  function applyTheme(theme) {
    document.documentElement.dataset.theme = theme;
    document.documentElement.dataset.duiTheme = theme;
    const button = $("theme-toggle");
    if (button) {
      const label = button.querySelector(".theme-toggle-text");
      if (label) label.textContent = theme === "dark" ? "Light mode" : "Dark mode";
      else button.innerHTML = theme === "dark" ? "☀️ <span>Light mode</span>" : "🌙 <span>Dark mode</span>";
      button.setAttribute("aria-checked", String(theme === "dark"));
      button.setAttribute("aria-label", theme === "dark" ? "Switch to light theme" : "Switch to dark theme");
    }
    try { localStorage.setItem("physsim-theme", theme); } catch (_) {}
    window.dispatchEvent(new CustomEvent("physim:themechange", { detail: { theme } }));
    if (themeModeMount && themeModeSettings) {
      themeModeSettings = { ...themeModeSettings, theme };
      themeModeMount.update({ settings: themeModeSettings }).catch((error) => console.warn("UX Pilot theme refresh failed:", error));
    }
    pixelSliderMounts.forEach((mount) => {
      mount.update({ settings: { theme } }).catch((error) => console.warn("UX Pilot slider theme refresh failed:", error));
    });
    if (window.Plotly) {
      document.querySelectorAll(".plot").forEach((el) => {
        if (el.data) Plotly.relayout(el, {
          "paper_bgcolor": getComputedStyle(document.documentElement).getPropertyValue("--surface").trim(),
          "plot_bgcolor": getComputedStyle(document.documentElement).getPropertyValue("--surface").trim(),
          "font.color": getComputedStyle(document.documentElement).getPropertyValue("--text").trim(),
          "xaxis.gridcolor": getComputedStyle(document.documentElement).getPropertyValue("--grid").trim(),
          "yaxis.gridcolor": getComputedStyle(document.documentElement).getPropertyValue("--grid").trim()
        });
      });
    }
  }
  function initSliders() {
    document.querySelectorAll('input[type="range"][data-target]').forEach((slider) => {
      const numeric = $(slider.dataset.target);
      if (!numeric) return;
      slider.addEventListener("input", () => {
        numeric.value = slider.value;
        numeric.dispatchEvent(new Event("input", { bubbles: true }));
      });
      numeric.addEventListener("input", () => {
        slider.value = numeric.value;
      });
    });

    const preset = $("preset");
    const presets = {
      small: { L:1, g:1, th:5, b:0, tend:20 },
      large: { L:1, g:1, th:80, b:0, tend:20 },
      moon: { L:1, g:0.17, th:20, b:0, tend:30 },
      energy: { L:1, g:1, th:45, b:0.35, tend:20 }
    };
    if (preset) preset.addEventListener("change", () => {
      let values = presets[preset.value];
      if (preset.value === "critical" || preset.value === "overdamped") {
        const L = num("L"), g = num("g") * 9.81;
        const bCritical = 2 * Math.sqrt(g / L);
        values = {
          th: 30,
          b: preset.value === "critical" ? bCritical : 1.5 * bCritical,
          tend: 20
        };
      }
      if (!values) return;
      Object.entries(values).forEach(([id, value]) => {
        const field = $(id);
        const slider = $(id + "-range");
        if (field) {
          field.value = value;
          field.dispatchEvent(new Event("input", { bubbles: true }));
        }
        if (slider) slider.value = value;
      });
    });
  }
  function initTheme() {
    let theme = "dark";
    try { theme = localStorage.getItem("physsim-theme") || "dark"; } catch (_) {}
    applyTheme(theme);
    initSliders();
    mountThemeMode(theme);
    initPixelSliders();
    const button = $("theme-toggle");
    if (button) button.addEventListener("click", () => {
      applyTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark");
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initTheme);
  else initTheme();

  // Standard Plotly layout used by every simulation page
  function plotLayout(title, xt, yt, extra) {
    return Object.assign({
      title: { text: title, font: { size: 14 } },
      xaxis: { title: xt, gridcolor: getComputedStyle(document.documentElement).getPropertyValue("--grid").trim(), zerolinecolor: getComputedStyle(document.documentElement).getPropertyValue("--border").trim() },
      yaxis: { title: yt, gridcolor: getComputedStyle(document.documentElement).getPropertyValue("--grid").trim(), zerolinecolor: getComputedStyle(document.documentElement).getPropertyValue("--border").trim() },
      margin: { t: 40, r: 20, b: 50, l: 60 },
      legend: { orientation: "h", y: -0.2 },
      paper_bgcolor: document.documentElement.dataset.theme === "dark" ? "#111827" : "#FFFFFF",
      plot_bgcolor: document.documentElement.dataset.theme === "dark" ? "#070C17" : "#FFFFFF",
      font: { color: getComputedStyle(document.documentElement).getPropertyValue("--text").trim(), family: "Inter, sans-serif" },
      height: 320,
    }, extra || {});
  }

  // Draw a pendulum in an SVG element. th in radians, omega in rad/s.
  function drawPendulum(svgId, L, th, omega, label) {
    const svg = $(svgId);
    // Positive theta is counter-clockwise from the downward vertical: the bob moves right.
    const x = L * Math.sin(th), y = L * Math.cos(th);
    const v = L * omega;
    const len = 0.6 * L * Math.min(Math.abs(v) / 2, 1) * Math.sign(v || 1);
    const tipX = x + len * Math.cos(th), tipY = y - len * Math.sin(th);
    const arcR = 0.3 * L;
    const arcX = arcR * Math.sin(th), arcY = arcR * Math.cos(th);
    const sweep = th >= 0 ? 0 : 1;
    const midX = arcR * Math.sin(th / 2) * 1.65;
    const midY = arcR * Math.cos(th / 2) * 1.65;
    svg.innerHTML = `
      <line x1="0" y1="0" x2="0" y2="${1.15 * L}" stroke="var(--border)" stroke-width="0.018" stroke-dasharray="0.06 0.05"/>
      <line x1="0" y1="0" x2="${x}" y2="${y}" stroke="#E6EDF3" stroke-width="0.045"/>
      <path d="M 0 ${arcR} A ${arcR} ${arcR} 0 0 ${sweep} ${arcX} ${arcY}" fill="none" stroke="#FF4D6D" stroke-width="0.035"/>
      <text x="${midX + 0.12 * L}" y="${midY - 0.04 * L}" font-size="0.14" fill="#FF6B85">${(th * 180 / Math.PI).toFixed(1)}°</text>
      <circle cx="0" cy="0" r="0.05" fill="var(--muted)"/>
      <circle cx="${x}" cy="${y}" r="0.12" fill="#36C5FF" stroke="#B9EEFF" stroke-width="0.018"/>
      <line x1="${x}" y1="${y}" x2="${tipX}" y2="${tipY}" stroke="#35E59A" stroke-width="0.055"/>
      <text x="${-1.5 * L}" y="${-1.27 * L}" font-size="0.16" fill="#E6EDF3">${label}</text>`;
    svg.setAttribute("viewBox", `${-1.7 * L} ${-0.5 * L} ${3.4 * L} ${2 * L}`);
  }

  function renderCards(containerId, items) {
    $(containerId).innerHTML = items.map(([k, v]) =>
      `<div class="card-mini"><div class="k">${k}</div><div class="v">${v}</div></div>`).join("");
  }

  function renderTable(containerId, headers, rows) {
    const head = headers.map((h) => `<th>${h}</th>`).join("");
    const body = rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join("")}</tr>`).join("");
    $(containerId).innerHTML = `<table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>`;
  }

  function onInputs(ids, fn) {
    ids.forEach((id) => $(id).addEventListener("input", fn));
  }

  function positionPillThumb(trackId, thumbId) {
    const track = $(trackId);
    const thumb = $(thumbId);
    if (!track || !thumb) return;
    const active = track.querySelector(".uxp-pill-btn.active");
    if (!active || active.offsetWidth === 0) return;
    thumb.style.width = active.offsetWidth + "px";
    thumb.style.transform = `translateX(${active.offsetLeft - 4}px)`;
  }

  function syncThemeSwitch(theme) {
    const track = $("theme-switch");
    if (!track) return;
    track.querySelectorAll(".uxp-pill-btn").forEach((btn) => {
      const active = btn.dataset.themeVal === theme;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-checked", String(active));
    });
    positionPillThumb("theme-switch", "theme-thumb");
  }

  function initThemeSwitch() {
    const track = $("theme-switch");
    if (!track) return;
    track.querySelectorAll(".uxp-pill-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        applyTheme(btn.dataset.themeVal === "light" ? "light" : "dark");
      });
    });
    window.addEventListener("physim:themechange", (event) => {
      syncThemeSwitch(event.detail?.theme || document.documentElement.dataset.theme || "dark");
    });
    window.addEventListener("resize", () => positionPillThumb("theme-switch", "theme-thumb"));
    syncThemeSwitch(document.documentElement.dataset.theme || "dark");
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initThemeSwitch);
  else initThemeSwitch();

  window.Common = {
    COLORS, $, num, plotLayout, drawPendulum, renderCards, renderTable, onInputs, applyTheme, positionPillThumb,
  };
})();
