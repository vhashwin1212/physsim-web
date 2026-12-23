// Physics constants and pendulum simulation
const g = 9.81; // gravity m/s^2
const length = 1.0; // length of pendulum m

function updatePendulum(angle, angularVelocity, dt) {
    // Simple pendulum update
    const torque = -g / length * Math.sin(angle);
    const angularAcceleration = torque;
    angularVelocity += angularAcceleration * dt;
    angle += angularVelocity * dt;
    return { angle, angularVelocity };
}

export { updatePendulum };