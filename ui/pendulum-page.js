// UI module for pendulum page
function renderPendulum(angle) {
    const container = document.getElementById('pendulum-container');
    if (!container) return;
    container.innerHTML = `<div class="pendulum" style="transform: rotate(${angle}rad)"></div>`;
}

export { renderPendulum };