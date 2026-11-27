// The sorties: three kinds of job, rotating, each with its own goal, target and pay.
// A Ring Run strings glowing rings across the sky; a Cargo Drop asks for a parcel on a
// marked island pad; a Rescue picks a sailor off a raft and brings him home to the runway.
// Missions are pure state — no drawing, no browser — and report what happened as bit flags.

import { CARGO, CORRIDOR, RESCUE, RINGS, VIEW_DIST } from './config.js';

export const MISSION_RING = 'rings';
export const MISSION_CARGO = 'cargo';
export const MISSION_RESCUE = 'rescue';

export const EVT_RING = 1;
export const EVT_RING_MISS = 2;
export const EVT_MISSION = 4;
export const EVT_DROP = 8;
export const EVT_CARGO_SCORED = 16;
export const EVT_PICKUP = 32;
export const EVT_DELIVERED = 64;

const MISSION_NAMES = {
  [MISSION_RING]: 'RING RUN',
  [MISSION_CARGO]: 'CARGO DROP',
  [MISSION_RESCUE]: 'RESCUE',
};

export function createMissions(random) {
  const rings = [];
  const state = {
    type: MISSION_RING,
    name: MISSION_NAMES[MISSION_RING],
    detail: '',
    completed: 0,
    flawless: 0,
    ringsHit: 0,
    ringsTotal: RINGS.count,
    hasSailor: false,
    /** The pad island the cargo is for, or null. */
    pad: null,
    /** The raft the sailor waits on, or null. */
    raft: null,
    /** A parcel in the air: { x, z, alt, fallen } or null. */
    parcel: null,
    /** Metres to the current target, for the HUD arrow. */
    targetDistance: 0,
  };

  function placeRings(planeZ) {
    rings.length = 0;
    let z = planeZ + 420;
    for (let i = 0; i < RINGS.count; i += 1) {
      rings.push({
        x: (random() * 2 - 1) * (CORRIDOR - 70),
        alt: 170 + random() * 460,
        z,
        passed: false,
        hit: false,
      });
      z += RINGS.spacing;
    }
    state.ringsHit = 0;
    state.ringsTotal = RINGS.count;
  }

  function startMission(type, planeZ, terrain) {
    state.type = type;
    state.name = MISSION_NAMES[type];
    state.parcel = null;
    state.raft = null;
    state.pad = null;
    if (type === MISSION_RING) {
      placeRings(planeZ);
      state.detail = `Fly through ${RINGS.count} rings in order`;
    } else if (type === MISSION_CARGO) {
      state.pad = terrain.nearestPad(planeZ);
      if (state.pad === null) {
        placeRings(planeZ);
        state.type = MISSION_RING;
        state.name = MISSION_NAMES[MISSION_RING];
        state.detail = `Fly through ${RINGS.count} rings in order`;
      } else {
        state.detail = `Drop the parcel on the marked pad at ${Math.round(state.pad.z - planeZ)}m`;
      }
    } else {
      state.raft = {
        x: (random() * 2 - 1) * (CORRIDOR - 80),
        z: planeZ + 480 + random() * 260,
      };
      state.detail = 'Pick the sailor off the raft — fly low and slow over him';
    }
    state.targetDistance = 0;
  }

  function nextMission(planeZ, terrain) {
    const order = [MISSION_RING, MISSION_CARGO, MISSION_RESCUE];
    const pick = order[(state.completed + Math.floor(random() * 3)) % order.length];
    startMission(pick === state.type ? order[(order.indexOf(pick) + 1) % order.length] : pick, planeZ, terrain);
  }

  function reset(planeZ, terrain) {
    state.completed = 0;
    state.flawless = 0;
    state.hasSailor = false;
    rings.length = 0;
    startMission(MISSION_RING, planeZ, terrain);
  }

  /**
   * One fixed step. plane is the plane state, terrain answers the ground, and `dropped` is
   * true on the step the player pressed the drop key. Returns bit flags (EVT_*) and the
   * points earned this step is written into `points.out`.
   */
  function step(plane, terrain, dropped, points) {
    let events = 0;
    points.out = 0;

    if (state.type === MISSION_RING) {
      for (let i = 0; i < rings.length; i += 1) {
        const ring = rings[i];
        if (ring.passed) continue;
        if (ring.z > plane.z) break;
        ring.passed = true;
        const dx = Math.abs(plane.x - ring.x);
        const dAlt = Math.abs(plane.alt - ring.alt);
        if (dx < RINGS.radius && dAlt < 110) {
          ring.hit = true;
          state.ringsHit += 1;
          const combo = state.ringsHit >= 3 ? RINGS.comboBonus : 0;
          points.out += RINGS.points + combo;
          events |= EVT_RING;
        } else {
          events |= EVT_RING_MISS;
        }
      }
      if (rings.length > 0 && rings[rings.length - 1].passed) {
        state.completed += 1;
        events |= EVT_MISSION;
      }
      const next = rings.find((r) => !r.passed);
      state.targetDistance = next ? Math.max(0, Math.round(next.z - plane.z)) : 0;
    } else if (state.type === MISSION_CARGO) {
      if (state.pad !== null) {
        state.targetDistance = Math.max(0, Math.round(state.pad.z - plane.z));
        if (dropped && state.parcel === null) {
          state.parcel = { x: plane.x, z: plane.z, alt: plane.alt, fallen: 0 };
          events |= EVT_DROP;
        }
      }
      if (state.parcel !== null) {
        const parcel = state.parcel;
        parcel.fallen += 1 / 60;
        parcel.alt -= 320 * (1 / 60) * (1 + parcel.fallen);
        parcel.z += plane.speed * 0.514444 * (1 / 60) * 0.5;
        if (parcel.alt <= 20) {
          const pad = state.pad;
          const dx = pad ? Math.abs(parcel.x - (pad.x + pad.padX)) : 9999;
          const dz = pad ? Math.abs(parcel.z - pad.z) : 9999;
          const dist = Math.sqrt(dx * dx + dz * dz);
          if (dist < CARGO.perfectRadius) points.out += CARGO.points;
          else if (dist < CARGO.padRadius) points.out += Math.round(CARGO.points * (1 - dist / (CARGO.padRadius * 1.6)));
          else points.out += 10;
          state.parcel = null;
          state.completed += 1;
          events |= EVT_CARGO_SCORED | EVT_MISSION;
        }
      }
    } else if (state.type === MISSION_RESCUE) {
      if (state.raft !== null && !state.hasSailor) {
        state.targetDistance = Math.max(0, Math.round(state.raft.z - plane.z));
        const dz = Math.abs(plane.z - state.raft.z);
        const dx = Math.abs(plane.x - state.raft.x);
        if (dz < 46 && dx < 34 && plane.alt < 130) {
          state.hasSailor = true;
          points.out += RESCUE.pickupPoints;
          events |= EVT_PICKUP;
          state.detail = 'Sailor aboard — bring him home to the runway!';
        }
      } else if (state.hasSailor) {
        const strip = terrain.nearestRunway(plane.z, true);
        state.targetDistance = strip ? Math.max(0, Math.round(strip.z - plane.z)) : 0;
        if (strip !== null) state.detail = 'Sailor aboard — land on the next runway!';
      }
    }
    return events;
  }

  /** Called by the world when the plane lands on the runway with a sailor aboard. */
  function deliver() {
    if (!state.hasSailor) return 0;
    state.hasSailor = false;
    state.raft = null;
    state.completed += 1;
    return RESCUE.deliverPoints;
  }

  return { state, rings, reset, step, nextMission, startMission, deliver };
}
