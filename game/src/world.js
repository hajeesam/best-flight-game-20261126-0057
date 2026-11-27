// The game's rules and state, with no drawing and no browser in it: the plane, the terrain,
// the missions, fuel, hull, lives, level and score. step() advances one fixed step and
// returns what happened as bit flags, so the caller can react without the world knowing
// about screens or sound. Nothing here allocates after createWorld returns.

import { DISTANCE_POINTS, FLAWLESS_BONUS, FUEL_LOW, LIVES, PLANE, STORM } from './config.js';
import { createPlane } from './plane.js';
import { createTerrain } from './terrain.js';
import {
  EVT_CARGO_SCORED,
  EVT_DELIVERED,
  EVT_DROP,
  EVT_MISSION,
  EVT_PICKUP,
  EVT_RING,
  EVT_RING_MISS,
  createMissions,
} from './missions.js';

export const EVENT_RING = 1;
export const EVENT_RING_MISS = 2;
export const EVENT_MISSION = 4;
export const EVENT_DROP = 8;
export const EVENT_CARGO = 16;
export const EVENT_PICKUP = 32;
export const EVENT_DELIVERED = 64;
export const EVENT_HIT = 128;
export const EVENT_CRASH = 256;
export const EVENT_LANDED = 512;
export const EVENT_OVER = 1024;
export const EVENT_STALL = 2048;
export const EVENT_FUEL_LOW = 4096;

const MISSION_FLAG = {
  [EVT_RING]: EVENT_RING,
  [EVT_RING_MISS]: EVENT_RING_MISS,
  [EVT_MISSION]: EVENT_MISSION,
  [EVT_DROP]: EVENT_DROP,
  [EVT_CARGO_SCORED]: EVENT_CARGO,
  [EVT_PICKUP]: EVENT_PICKUP,
};

export function createWorld(random) {
  const planeApi = createPlane();
  const plane = planeApi.plane;
  const terrain = createTerrain(random);
  const missionsApi = createMissions(random);
  const missions = missionsApi.state;
  const points = { out: 0 };
  const state = {
    plane,
    terrain,
    missions,
    rings: missionsApi.rings,
    score: 0,
    lives: LIVES,
    hull: 3,
    level: 1,
    elapsed: 0,
    invuln: 0,
    fuelLowWarned: false,
    distanceMark: 0,
    flawless: true,
    message: '',
    /** Z of the last runway the plane was over; crashes respawn here. */
    lastRunwayZ: 0,
  };

  function reset() {
    planeApi.reset();
    terrain.reset();
    missionsApi.reset(plane.z, terrain);
    state.score = 0;
    state.lives = LIVES;
    state.hull = 3;
    state.level = 1;
    state.elapsed = 0;
    state.invuln = 0;
    state.fuelLowWarned = false;
    state.distanceMark = 0;
    state.flawless = true;
    state.message = '';
    state.lastRunwayZ = 0;
  }

  function crash(events) {
    state.lives -= 1;
    state.hull = 3;
    state.flawless = false;
    events |= EVENT_CRASH;
    if (state.lives <= 0) {
      events |= EVENT_OVER;
      return events;
    }
    const home = terrain.nearestRunway(plane.z, false);
    planeApi.respawn(home ? home.z : state.lastRunwayZ);
    state.invuln = 2.5;
    return events;
  }

  /**
   * One fixed step. steer -1..1, pitch -1..1, boost while held, dropped on the step the
   * player pressed the drop key. Returns EVENT_* bit flags.
   */
  function step(dt, steer, pitch, boost, dropped) {
    let events = 0;
    state.elapsed += dt;
    if (state.invuln > 0) state.invuln = Math.max(0, state.invuln - dt);

    const flyEvent = planeApi.step(dt, steer, pitch, boost);
    if (flyEvent === 'stall') events |= EVENT_STALL;

    // Distance pay: a little score for every hundred metres of honest flying.
    if (plane.distance - state.distanceMark >= 100) {
      state.distanceMark = plane.distance;
      state.score += DISTANCE_POINTS;
    }

    // Fuel warning, once per tank.
    if (!state.fuelLowWarned && plane.fuel < FUEL_LOW) {
      state.fuelLowWarned = true;
      events |= EVENT_FUEL_LOW;
    }
    if (plane.fuel >= FUEL_LOW) state.fuelLowWarned = false;

    // Missions: rings, drops, pickups, and their points.
    const missionEvents = missionsApi.step(plane, terrain, dropped, points);
    for (const flag of [EVT_RING, EVT_RING_MISS, EVT_MISSION, EVT_DROP, EVT_CARGO_SCORED, EVT_PICKUP]) {
      if (missionEvents & flag) events |= MISSION_FLAG[flag];
    }
    state.score += points.out;
    if (missionEvents & EVT_MISSION) {
      state.level = Math.min(9, 1 + Math.floor(missions.completed / 3));
      if (state.flawless) state.score += FLAWLESS_BONUS;
      state.flawless = true;
      missionsApi.nextMission(plane.z, terrain);
    }

    // Storms: a hit costs hull and throws the plane sideways.
    if (state.invuln === 0) {
      for (let i = 0; i < terrain.storms.length; i += 1) {
        const storm = terrain.storms[i];
        const dz = Math.abs(plane.z - storm.z);
        const dx = Math.abs(plane.x - storm.x);
        const dAlt = Math.abs(plane.alt - storm.alt);
        if (dz < 42 && dx < STORM.radius && dAlt < 95) {
          state.hull -= 1;
          state.flawless = false;
          state.invuln = PLANE.invulnerable;
          plane.x += plane.x < storm.x ? -26 : 26;
          events |= EVENT_HIT;
          if (state.hull <= 0) return crash(events);
          break;
        }
      }
    }

    // The ground: runway, land, mountain and sea each have their own ending.
    const ground = terrain.groundAt(plane.z, plane.x);
    if (ground.surface === 'runway') state.lastRunwayZ = plane.z;
    if (!plane.onGround) {
      if (ground.surface === 'runway' && plane.alt < 62 && plane.speed < 122) {
        plane.onGround = true;
        plane.fuel = 100;
        state.fuelLowWarned = false;
        state.hull = 3;
        events |= EVENT_LANDED;
        const pay = missionsApi.deliver();
        if (pay > 0) {
          state.score += pay;
          events |= EVENT_DELIVERED | EVENT_MISSION;
          state.level = Math.min(9, 1 + Math.floor(missions.completed / 3));
          missionsApi.nextMission(plane.z, terrain);
        }
      } else if (plane.alt <= ground.height + 2) {
        return crash(events);
      }
    } else if (plane.alt > 34 && plane.speed > PLANE.minSpeed + 8) {
      plane.onGround = false;
    }

    terrain.update(plane.z, dt, state.level);
    return events;
  }

  reset();
  return {
    state,
    reset,
    step,
    setMission(type) {
      missionsApi.startMission(type, plane.z, terrain);
    },
  };
}
