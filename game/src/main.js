// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between four screens: title, play, paused and game over. Sound
// starts on the first gesture. A flash line under the HUD announces rings, missions and
// landings as they happen.
//
// ?seed=N fixes the archipelago. ?shot=start|rings|cargo|landing|end (with &seed=N) stages
// that scene instead of running the loop, paints it twice and sets window.__shotReady for
// a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import {
  EVENT_CARGO,
  EVENT_CRASH,
  EVENT_FUEL_LOW,
  EVENT_HIT,
  EVENT_LANDED,
  EVENT_MISSION,
  EVENT_OVER,
  EVENT_PICKUP,
  EVENT_RING,
  createWorld,
} from './world.js';
import { ACTION_CONFIRM, ACTION_DROP, ACTION_PAUSE, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, null);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let flash = null;
  let flashUntil = 0;

  // Screen readers (and anyone watching the page's text) hear the screen changes and each hit.
  function announce(message) {
    status.textContent = message;
  }

  function showFlash(message) {
    flash = { text: message };
    flashUntil = performance.now() + 1800;
  }

  function startGame() {
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Flying. Ring run first — follow the glowing rings.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    if (world.state.score > best) {
      best = world.state.score;
      saveBest(best);
    }
    announce(`Flight over. Score ${world.state.score}. Best ${best}.`);
  }

  function handleActions(actions) {
    if (actions & ACTION_CONFIRM) {
      audio.unlock();
      if (screen === SCREEN_TITLE || screen === SCREEN_OVER) startGame();
      else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Flying.');
      }
    }
    if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & ACTION_PAUSE && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Flying.');
    }
  }

  function step(actions) {
    if (screen === SCREEN_TITLE) {
      const control = { steer: 0, pitch: 0, boost: false, drop: false };
      world.step(STEP, control.steer, control.pitch, control.boost, control.drop);
      return;
    }
    const dropped = (actions & ACTION_DROP) !== 0;
    const events = world.step(STEP, input.steer(), input.pitch(), input.boosting(), dropped);
    audio.setEngine(world.state.plane.throttle, !world.state.plane.onGround);
    if (events & EVENT_RING) {
      showFlash(`RING +100`);
      audio.ring();
    }
    if (events & EVENT_MISSION) {
      showFlash('MISSION COMPLETE');
      audio.mission();
    }
    if (events & EVENT_CARGO) {
      showFlash('CARGO DELIVERED');
      audio.mission();
    }
    if (events & EVENT_PICKUP) {
      showFlash('SAILOR ABOARD — FLY HIM HOME');
      audio.mission();
    }
    if (events & EVENT_LANDED) {
      showFlash('LANDED — TANK FULL');
      audio.land();
    }
    if (events & EVENT_HIT) {
      showFlash('STORM HIT!');
      audio.hit();
      announce('Storm hit. Hull damaged.');
    }
    if (events & EVENT_CRASH) {
      audio.crash();
      announce(world.state.lives === 1 ? 'Crashed. 1 plane left.' : `Crashed. ${world.state.lives} planes left.`);
    }
    if (events & EVENT_FUEL_LOW) showFlash('LOW FUEL — FIND A RUNWAY');
    if (events & EVENT_OVER) endGame();
    if (flash !== null && performance.now() > flashUntil) flash = null;
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    const actions = input.takeActions();
    handleActions(actions);
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step(actions);
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best, flash);
  }

  // Leaving the tab pauses a running game rather than letting the plane fly unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Skycourier. Press Space or click to fly.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
