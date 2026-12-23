// ui/common.js
// Shared UI helpers for every simulation page.
// Plain browser globals: exposes window.Common.

(function () {
  const $ = (id) => document.getElementById(id);
  const num = (id) => parseFloat($(id).value);

  // Plot colours follow the active PhysSim theme.
  const COLORS = { blue: "#38BDF8", green: "#10B981", red: "#F87171", orange: "#F59E0B", grey: "#94A3B8" };

  function applyTheme(theme) {
    document.documentElement.dataset.theme = theme;
    const button = $("theme-toggle");
    if (button) {
      button.innerHTML = theme === "dark" ? "☀️ <span>Light mode</span>" : "🌙 <span>Dark mode</span>";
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
  function initTheme() {
    let theme = "dark";
    try { theme = localStorage.getItem("physsim-theme") || "dark"; } catch (_) {}
    applyTheme(theme);
    const button = $("theme-toggle");
    if (button) button.addEventListener("click", () => {
      applyTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark");
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initTheme);
  else initTheme();

  // Standard Plotly layout used by every plot
  function plotLayout(title, xt, yt, extra) {
    return Object.assign({
      title: { text: title, font: { size: 14 } },
      xaxis: { title: xt, gridcolor: "#E2E8F0" },
      yaxis: { title: yt, gridcolor: "#E2E8F0" },
      margin: { t: 40, r: 20, b: 50, l: 60 },
      legend: { orientation: "h", y: -0.2 },
      paper_bgcolor: getComputedStyle(document.documentElement).getPropertyValue("--surface").trim(),
      plot_bgcolor: getComputedStyle(document.documentElement).getPropertyValue("--surface").trim(),
      font: { color: getComputedStyle(document.documentElement).getPropertyValue("--text").trim(), family: "Inter, sans-serif" },
      height: 320,
    }, extra || {});
  }

  // Draw a pendulum in an SVG element. th in radians, omega in rad/s.
  function drawPendulum(svgId, L, th, omega, label) {
    const svg = $(svgId);
    const x = L * Math.sin(th), y = -L * Math.cos(th);
    const v = L * omega;
    const len = 0.6 * L * Math.min(Math.abs(v) / 2, 1) * Math.sign(v || 1);
    const tipX = x + len * Math.cos(th), tipY = y + len * Math.sin(th);
    svg.innerHTML = `
      <line x1="0" y1="0" x2="${x}" y2="${y}" stroke="#334155" stroke-width="0.03"/>
      <circle cx="0" cy="0" r="0.05" fill="#334155"/>
      <circle cx="${x}" cy="${y}" r="0.1" fill="#2563EB"/>
      <line x1="${x}" y1="${y}" x2="${tipX}" y2="${tipY}" stroke="#16A34A" stroke-width="0.04"/>
      <text x="-1.9" y="-1.7" font-size="0.18" fill="#334155">${label}</text>`;
    svg.setAttribute("viewBox", `${-1.7 * L} ${-1.5 * L} ${3.4 * L} ${2 * L}`);
  }

  // Summary card grid. items = [[label, value], ...]
  function renderCards(containerId, items) {
    $(containerId).innerHTML = items.map(([k, v]) =>
      `<div class="card-mini"><div class="k">${k}</div><div class="v">${v}</div></div>`).join("");
  }

  // Results table. headers = [..], rows = [[cell, cell, ...], ...]
  function renderTable(containerId, headers, rows) {
    const head = headers.map((h) => `<th>${h}</th>`).join("");
    const body = rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join("")}</tr>`).join("");
    $(containerId).innerHTML = `<table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>`;
  }

  // Re-run a function whenever any of the given input ids change
  function onInputs(ids, fn) {
    ids.forEach((id) => $(id).addEventListener("input", fn));
  }

  window.Common = {
    COLORS, $, num, plotLayout, drawPendulum, renderCards, renderTable, onInputs,
  };
})();