// The screenshot scenes behind ?shot=start|rings|cargo|landing|end. Each one plays the real
// rules forward from a fresh world for a fixed stretch, steered by the autopilot, so the
// frame is what a short game really looks like and the same seed always gives the same frame.

import { STEP } from './config.js';
import { EVENT_CARGO, EVENT_CRASH, EVENT_LANDED, EVENT_OVER } from './world.js';
import { autopilot, carelessPilot } from './autopilot.js';
import { SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

/** Run the world for `seconds`, steering with `pilot`, and stop early when `stop` says so. */
function playFor(world, seconds, pilot, stop) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const control = pilot(world.state);
    const events = world.step(STEP, control.steer, control.pitch, control.boost, control.drop);
    if (stop && stop(events, world.state)) break;
    if (events & EVENT_OVER) break;
  }
}

/**
 * Set `world` to the named scene and return the screen to draw over it and the best score
 * to show. Unknown names fall back to the title scene.
 */
export function stageShot(name, world) {
  world.reset();
  const state = world.state;

  if (name === 'rings') {
    playFor(world, 40, autopilot);
    return { screen: SCREEN_PLAY, best: state.score };
  }

  if (name === 'cargo') {
    world.setMission('cargo');
    let afterDrop = 0;
    playFor(world, 70, autopilot, (events, s) => {
      // Stop just after the drop, while the parcel is still falling over the pad.
      if (s.missions.parcel !== null) {
        afterDrop += 1;
        return afterDrop > 25;
      }
      if (events & EVENT_CARGO) return true;
      return false;
    });
    return { screen: SCREEN_PLAY, best: state.score };
  }

  if (name === 'landing') {
    // Final approach: put the plane 620m out from the home runway, 300ft up, and let the
    // autopilot fly it down onto the lights.
    const strip = state.terrain.nearestRunway(0, true);
    const runwayZ = strip ? strip.z : 0;
    state.plane.z = runwayZ - 620;
    state.plane.x = 0;
    state.plane.alt = 300;
    state.plane.speed = 105;
    state.plane.onGround = false;
    state.plane.fuel = 38;
    let landed = false;
    let afterLand = 0;
    playFor(
      world,
      14,
      (s) => autopilot(s, 'land'),
      (events) => {
        // Latch: the landed event fires once, then count the frames after it. Stop
        // quickly, before the plane rolls on and takes off again.
        if (events & EVENT_LANDED) landed = true;
        if (landed) {
          afterLand += 1;
          return afterLand > 8;
        }
        return false;
      },
    );
    return { screen: SCREEN_PLAY, best: state.score };
  }

  if (name === 'end') {
    playFor(world, 240, carelessPilot, (events) => (events & EVENT_OVER) !== 0);
    const over = state.lives === 0;
    return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best: state.score };
  }

  // Title: a few seconds of gentle flying behind the title panel.
  playFor(world, 4, autopilot);
  return { screen: SCREEN_TITLE, best: 0 };
}

export { SCREEN_PAUSED, EVENT_CRASH };
