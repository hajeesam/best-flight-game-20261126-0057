// The flight model: one small prop mail plane. Throttle sets the target speed, pitch trades
// speed for altitude, banking turns the plane across the corridor. Flying is a bargain with
// the wing: climb too steeply while slow and the wing stalls; dive and the speed builds; boost
// buys speed with fuel. The model is pure numbers — no drawing, no browser.

import { CORRIDOR, FUEL_MAX, PLANE } from './config.js';

const KNOT_TO_MS = 0.514444;

export function createPlane() {
  const plane = {
    /** Metres along the route. */
    z: 0,
    /** Metres across the corridor. */
    x: 0,
    /** Feet above the sea. */
    alt: 26,
    /** Knots. */
    speed: 62,
    /** Throttle 0..1; cruise sits near 0.62. */
    throttle: 0.55,
    /** Bank angle in radians; positive banks right. */
    bank: 0,
    /** Heading in degrees, 0 is straight along the route; banking swings it. */
    heading: 0,
    /** Fuel units left. */
    fuel: FUEL_MAX,
    /** Seconds of stall shudder left; 0 when the wing is flying. */
    stall: 0,
    /** True while the wheels are on the runway. */
    onGround: true,
    /** Distance flown since takeoff, in metres, for the score. */
    distance: 0,
  };

  function reset() {
    plane.z = 0;
    plane.x = 0;
    plane.alt = 26;
    plane.speed = 62;
    plane.throttle = 0.55;
    plane.bank = 0;
    plane.heading = 0;
    plane.fuel = FUEL_MAX;
    plane.stall = 0;
    plane.onGround = true;
    plane.distance = 0;
  }

  /**
   * One fixed step. steer -1..1, pitch -1..1, boost true while the boost key is held.
   * Returns 'stall' on the step the wing gives up, else ''.
   */
  function step(dt, steer, pitch, boost) {
    let event = '';
    // Throttle chases its target: cruise, or full while boosting, and it dies with the fuel.
    const targetThrottle = plane.fuel <= 0 ? 0 : boost ? 1 : 0.62;
    plane.throttle += (targetThrottle - plane.throttle) * Math.min(1, dt * 1.6);

    const targetSpeed = PLANE.minSpeed + plane.throttle * (PLANE.maxSpeed - PLANE.minSpeed);
    const speedRate = plane.speed < targetSpeed ? PLANE.accel : PLANE.decel;
    plane.speed += Math.max(-PLANE.decel * dt, Math.min(PLANE.accel * dt, (targetSpeed - plane.speed) * dt * 0.9));
    void speedRate;
    if (boost) plane.speed = Math.min(PLANE.boostSpeed, plane.speed + PLANE.accel * 0.6 * dt);

    // Banking turns the plane: the bank chases the steering, the heading follows the bank.
    const targetBank = steer * PLANE.maxBank;
    plane.bank += (targetBank - plane.bank) * Math.min(1, dt * PLANE.bankRate);
    plane.heading += plane.bank * 42 * dt;
    plane.heading = Math.max(-38, Math.min(38, plane.heading));
    plane.x += Math.sin((plane.heading * Math.PI) / 180) * plane.speed * KNOT_TO_MS * dt;
    plane.x += steer * PLANE.lateralSpeed * 0.35 * dt;
    plane.x = Math.max(-CORRIDOR, Math.min(CORRIDOR, plane.x));

    // Pitch trades speed for height; climbing while slow stalls the wing.
    const climb = pitch * PLANE.climbRate;
    if (pitch > 0 && plane.speed < PLANE.minSpeed + 14) {
      if (plane.stall <= 0) event = 'stall';
      plane.stall = 0.9;
      plane.alt = Math.max(0, plane.alt - 60 * dt);
      plane.speed = Math.max(PLANE.minSpeed - 6, plane.speed - 12 * dt);
    } else {
      plane.alt += climb * dt;
      if (pitch > 0) plane.speed = Math.max(PLANE.minSpeed - 4, plane.speed - 9 * pitch * dt);
      if (pitch < 0) plane.speed = Math.min(PLANE.boostSpeed, plane.speed + 7 * -pitch * dt);
    }
    if (plane.stall > 0) plane.stall = Math.max(0, plane.stall - dt);
    plane.alt = Math.max(0, Math.min(980, plane.alt));

    // Takeoff: once fast enough the wheels leave the runway for good.
    if (plane.onGround && plane.speed > PLANE.minSpeed + 8 && plane.alt > 30) plane.onGround = false;

    // Fuel burns with the throttle; boosting drinks faster.
    const burn = PLANE.fuelBurn * (0.4 + plane.throttle) + (boost ? PLANE.boostBurn : 0);
    plane.fuel = Math.max(0, plane.fuel - burn * dt);

    // Forward motion, and the distance the score counts.
    const advance = plane.speed * KNOT_TO_MS * dt;
    plane.z += advance;
    plane.distance += advance;
    return event;
  }

  /** Put the plane back on the runway after a crash, with a fresh tank and a rolling start. */
  function respawn(homeZ) {
    plane.z = homeZ - 40;
    plane.x = 0;
    plane.alt = 26;
    plane.speed = 62;
    plane.throttle = 0.55;
    plane.bank = 0;
    plane.heading = 0;
    plane.fuel = FUEL_MAX;
    plane.stall = 0;
    plane.onGround = true;
  }

  reset();
  return { plane, reset, step, respawn };
}
