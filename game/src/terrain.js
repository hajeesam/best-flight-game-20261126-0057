// The archipelago: a route of islands, storms and open sea the plane flies over. Features sit
// at a distance z along the route (metres ahead of the start line) and a lateral offset x.
// The module spawns features ahead of the plane so there is always a full view distance of
// world in front of it, and culls what falls behind. Nothing here draws; render.js reads the
// feature lists. groundAt() answers what is under a point, for crashes and landings.

import { CORRIDOR, STORM, VIEW_DIST } from './config.js';

export const KIND_ISLAND = 0;
export const KIND_STORM = 1;

/** Island flavours: home has the runway, town has houses, peak has a mountain, pad has a drop zone. */
export const ISLE_HOME = 'home';
export const ISLE_TOWN = 'town';
export const ISLE_PEAK = 'peak';
export const ISLE_PALM = 'palm';
export const ISLE_PAD = 'pad';
/** A strip island carries a runway too, so the plane can land, refuel and deliver far from home. */
export const ISLE_STRIP = 'strip';

const ISLAND_GAP_MIN = 240;
const ISLAND_GAP_MAX = 430;

export function createTerrain(random) {
  const islands = [];
  const storms = [];
  let nextIslandZ = 0;
  let stormTimer = 4;

  function makeIsland(z, kind, x) {
    const width = kind === ISLE_HOME || kind === ISLE_STRIP ? 420 : 200 + random() * 190;
    const island = {
      kind: KIND_ISLAND,
      isle: kind,
      z,
      x,
      width,
      // Mountain peak height in feet; 0 for flat islands.
      peak: kind === ISLE_PEAK ? 320 + random() * 260 : 0,
      // Palm clumps, as lateral offsets inside the island, for the renderer.
      palms: [],
      // A pad island carries a marked drop zone; a home island carries the runway.
      padX: kind === ISLE_PAD ? (random() * 0.5 - 0.25) * width : 0,
      seed: random(),
    };
    const palms = 3 + Math.floor(random() * 5);
    for (let i = 0; i < palms; i += 1) island.palms.push((random() * 0.8 - 0.4) * width);
    return island;
  }

  function spawnIsland(kind, x) {
    const island = makeIsland(nextIslandZ, kind, x);
    islands.push(island);
    nextIslandZ += ISLAND_GAP_MIN + random() * (ISLAND_GAP_MAX - ISLAND_GAP_MIN);
    return island;
  }

  function reset() {
    islands.length = 0;
    storms.length = 0;
    nextIslandZ = 0;
    stormTimer = 4;
    // The home island, with the runway, sits under the start line.
    spawnIsland(ISLE_HOME, 0);
    // A few islands ahead so the first minute already has somewhere to go.
    spawnIsland(ISLE_PALM, -90);
    spawnIsland(ISLE_TOWN, 110);
    spawnIsland(ISLE_PAD, 40);
    spawnIsland(ISLE_PEAK, -140);
  }

  /** Keep the world stocked ahead of the plane and drop what is behind it. */
  function update(planeZ, dt, level) {
    while (nextIslandZ < planeZ + VIEW_DIST) {
      const roll = random();
      let kind = ISLE_PALM;
      if (roll < 0.13) kind = ISLE_STRIP;
      else if (roll < 0.32) kind = ISLE_TOWN;
      else if (roll < 0.5) kind = ISLE_PEAK;
      else if (roll < 0.64) kind = ISLE_PAD;
      spawnIsland(kind, (random() * 2 - 1) * (CORRIDOR - 60));
    }
    stormTimer -= dt;
    if (stormTimer <= 0) {
      stormTimer = Math.max(3, STORM.interval - level * 0.5) + random() * STORM.intervalJitter;
      storms.push({
        kind: KIND_STORM,
        z: planeZ + VIEW_DIST * (0.55 + random() * 0.45),
        x: (random() * 2 - 1) * (CORRIDOR - 40),
        alt: 260 + random() * 420,
        radius: STORM.radius,
        drift: (random() * 2 - 1) * STORM.drift,
        seed: random(),
      });
    }
    for (let i = storms.length - 1; i >= 0; i -= 1) {
      const storm = storms[i];
      storm.x += storm.drift * dt;
      if (storm.z < planeZ - 120) storms.splice(i, 1);
    }
    for (let i = islands.length - 1; i >= 0; i -= 1) {
      if (islands[i].z + islands[i].width < planeZ - 200) islands.splice(i, 1);
    }
  }

  /**
   * What is under the point (z metres along the route, x metres across)? Returns
   * { surface: 'sea' | 'land' | 'runway', height: feet of ground }.
   */
  function groundAt(z, x) {
    for (let i = 0; i < islands.length; i += 1) {
      const island = islands[i];
      const dz = z - island.z;
      const dx = x - island.x;
      if (Math.abs(dz) > island.width * 0.5 || Math.abs(dx) > island.width * 0.55) continue;
      // The runway is a strip across a home or strip island, along the route.
      if ((island.isle === ISLE_HOME || island.isle === ISLE_STRIP) && Math.abs(dx) < 46) {
        return { surface: 'runway', height: 12 };
      }
      // A mountain rises toward the island's centre.
      const peak = island.peak * Math.max(0, 1 - (Math.abs(dz) + Math.abs(dx)) / (island.width * 0.5));
      return { surface: 'land', height: 14 + peak };
    }
    return { surface: 'sea', height: 0 };
  }

  /** The nearest pad island ahead of z, or null when none is in view. */
  function nearestPad(z) {
    let best = null;
    for (let i = 0; i < islands.length; i += 1) {
      const island = islands[i];
      if (island.isle !== ISLE_PAD || island.z < z + 60) continue;
      if (best === null || island.z < best.z) best = island;
    }
    return best;
  }

  /** The home island (the runway), wherever it is now. */
  function homeIsland() {
    for (let i = 0; i < islands.length; i += 1) {
      if (islands[i].isle === ISLE_HOME) return islands[i];
    }
    return null;
  }

  /**
   * The nearest runway island: ahead of z when `ahead` is true, else the last one behind.
   * Runways are where the plane lands, refuels and delivers rescued sailors.
   */
  function nearestRunway(z, ahead) {
    let best = null;
    for (let i = 0; i < islands.length; i += 1) {
      const island = islands[i];
      if (island.isle !== ISLE_HOME && island.isle !== ISLE_STRIP) continue;
      if (ahead && island.z < z - 40) continue;
      if (!ahead && island.z > z + 40) continue;
      if (best === null) best = island;
      else if (ahead ? island.z < best.z : island.z > best.z) best = island;
    }
    return best;
  }

  reset();
  return { islands, storms, reset, update, groundAt, nearestPad, homeIsland, nearestRunway };
}
