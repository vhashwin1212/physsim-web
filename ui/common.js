// ui/common.js
// Shared UI helpers for every simulation page.
// Plain browser globals: exposes window.Common.

(function () {
  const $ = (id) => document.getElementById(id);
  const num = (id) => parseFloat($(id).value);

  // Plot colours follow the active PhysSim theme.
  const COLORS = { blue: "#36C5FF", green: "#35E59A", red: "#FF4D6D", orange: "#FFB84D", grey: "#CBD5E1", purple: "#B69CFF" };

  function applyTheme(theme) {
    document.documentElement.dataset.theme = theme;
    const button = $("theme-toggle");
    if (button) {
      const label = button.querySelector(".theme-toggle-text");
      if (label) label.textContent = theme === "dark" ? "Light mode" : "Dark mode";
      else button.innerHTML = theme === "dark" ? "☀️ <span>Light mode</span>" : "🌙 <span>Dark mode</span>";
      button.setAttribute("aria-checked", String(theme === "dark"));
      button.setAttribute("aria-label", theme === "dark" ? "Switch to light theme" : "Switch to dark theme");
    }
    try { localStorage.setItem("physsim-theme", theme); } catch (_) {}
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

  window.Common = {
    COLORS, $, num, plotLayout, drawPendulum, renderCards, renderTable, onInputs,
  };
})();
