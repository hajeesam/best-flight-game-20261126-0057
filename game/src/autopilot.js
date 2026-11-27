// The autopilot that flies the screenshot scenes: it looks at the same state a player
// sees — the next ring, the drop pad, the raft, the runway — and steers toward it, so a
// staged frame is what a short real game looks like. It flies gently (no boost, no
// heroics) and never drops cargo unless it is over the pad.

import { RINGS } from './config.js';

/**
 * Steer the plane toward `target` { x, alt } at distance z ahead. Returns
 * { steer: -1|0|1, pitch: -1|0|1, boost: false, drop: false }.
 */
function flyToward(plane, target) {
  const dx = target.x - plane.x;
  const steer = dx > 14 ? 1 : dx < -14 ? -1 : 0;
  const dAlt = target.alt - plane.alt;
  const pitch = dAlt > 26 ? 1 : dAlt < -26 ? -1 : 0;
  return { steer, pitch, boost: false, drop: false };
}

export function autopilot(state, mode) {
  const plane = state.plane;
  const missions = state.missions;

  // Takeoff: hold the runway line and climb once the wheels are light.
  if (plane.onGround) {
    return { steer: 0, pitch: plane.speed > 60 ? 1 : 0, boost: false, drop: false };
  }

  // Landing mode (screenshot staging): fly down onto the home runway. The home island
  // always exists, so this never chases a strip island that has not spawned yet. Target
  // 30ft: the steering deadband settles the plane below the 62ft landing threshold.
  if (mode === 'land') {
    const home = state.terrain.homeIsland();
    if (home) return flyToward(plane, { x: home.x, alt: 30 });
  }

  if (missions.type === 'rings') {
    const next = state.rings.find((r) => !r.passed);
    if (next) return flyToward(plane, { x: next.x, alt: next.alt });
  }

  if (missions.type === 'cargo' && missions.pad !== null) {
    const pad = missions.pad;
    const dz = pad.z - plane.z;
    if (missions.parcel === null && dz < 120 && dz > -40) {
      // Over the pad, low enough: let the parcel go.
      if (plane.alt < 420 && Math.abs(plane.x - (pad.x + pad.padX)) < 60) {
        return { steer: 0, pitch: 0, boost: false, drop: true };
      }
    }
    return flyToward(plane, { x: pad.x + pad.padX, alt: 300 });
  }

  if (missions.type === 'rescue' && missions.raft !== null && !missions.hasSailor) {
    return flyToward(plane, { x: missions.raft.x, alt: 90 });
  }

  if (missions.hasSailor) {
    const strip = state.terrain.nearestRunway(plane.z, true);
    if (strip) return flyToward(plane, { x: strip.x, alt: 90 });
  }

  // Nothing to chase: hold the centre line, level, at a friendly altitude.
  return flyToward(plane, { x: 0, alt: 380 });
}

/** A hurried pilot for the game-over scene: short sighted, late on every turn. */
export function carelessPilot(state) {
  const plane = state.plane;
  const missions = state.missions;
  if (plane.onGround) return { steer: 0, pitch: 1, boost: true, drop: false };
  const next = state.rings.find((r) => !r.passed);
  if (next && next.z - plane.z < 220) return flyToward(plane, { x: next.x, alt: next.alt });
  return { steer: 0, pitch: 0, boost: true, drop: false };
}

export { RINGS };
