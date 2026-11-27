// Drawing only: the world's state and the current screen in, pixels out. The 1280x720
// playfield is scaled to fit the window and centred, the margin filled with the backdrop
// colour. The chase view projects the world onto the screen: things ahead sit near the
// horizon small, and grow and slide down-screen as the plane reaches them. Flat shapes and
// canvas text; the HUD and the instrument dials are drawn, never loaded as images.

import { FIELD, FONT, LIVES, PALETTE, RINGS, VIEW_DIST } from './config.js';
import { ISLE_HOME, ISLE_PAD, ISLE_PEAK, ISLE_STRIP, ISLE_TOWN } from './terrain.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const PANEL = { width: 660, line: 32, bottom: 64 };

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const fonts = new Map();

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  function text(value, x, y, size, color, align, baseline) {
    const key = size + '|' + (baseline || 'alphabetic');
    if (!fonts.has(key)) fonts.set(key, `${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align || 'left';
    context.textBaseline = baseline || 'alphabetic';
    context.fillText(value, x, y);
  }

  function ellipse(cx, cy, rx, ry, color) {
    context.fillStyle = color;
    context.beginPath();
    context.ellipse(cx, cy, Math.max(0.5, rx), Math.max(0.5, ry), 0, 0, Math.PI * 2);
    context.fill();
  }

  function circle(cx, cy, r, color) {
    ellipse(cx, cy, r, r, color);
  }

  /** Depth 0 (at the horizon) to 1 (at the plane) for a thing z metres along the route. */
  function depth(planeZ, z) {
    return 1 - (z - planeZ) / VIEW_DIST;
  }

  /** Pixels per metre of lateral offset at this depth. */
  function lateralK(d) {
    return 0.08 + 1.25 * d;
  }

  /** The sea/ground line at this depth, in screen pixels. */
  function groundLine(horizonY, d) {
    return horizonY + 405 * Math.pow(Math.max(0, d), 1.45);
  }

  /** Pixels per foot of altitude at this depth. */
  function altK(d) {
    return 0.05 + 0.55 * d;
  }

  function projectX(plane, objX, d) {
    return FIELD.width / 2 + (objX - plane.x) * lateralK(d);
  }

  function projectY(plane, horizonY, objAlt, d) {
    return groundLine(horizonY, d) - (objAlt - plane.alt * 0.5) * altK(d);
  }

  function drawSky(state) {
    const plane = state.plane;
    const horizonY = FIELD.horizon - plane.alt * 0.02;
    const grad = context.createLinearGradient(0, 0, 0, horizonY + 40);
    grad.addColorStop(0, PALETTE.skyTop);
    grad.addColorStop(0.55, PALETTE.skyMid);
    grad.addColorStop(1, PALETTE.skyLow);
    context.fillStyle = grad;
    context.fillRect(0, 0, FIELD.width, horizonY + 40);
    // Sun with a soft glow, top right.
    const glow = context.createRadialGradient(1055, 108, 8, 1055, 108, 86);
    glow.addColorStop(0, 'rgba(255, 214, 106, 0.55)');
    glow.addColorStop(1, 'rgba(255, 214, 106, 0)');
    context.fillStyle = glow;
    context.beginPath();
    context.arc(1055, 108, 86, 0, Math.PI * 2);
    context.fill();
    circle(1055, 108, 34, PALETTE.sun);
    // Drifting clouds: screen-space, parallaxed by distance flown.
    for (let i = 0; i < 9; i += 1) {
      const seed = i * 137.5;
      const cx = (((seed + plane.z * (0.12 + i * 0.02)) % 1500) + 1500) % 1500 - 110;
      const cy = 52 + ((i * 67) % 190);
      const s = 26 + ((i * 31) % 42);
      context.fillStyle = 'rgba(255,255,255,0.85)';
      ellipse(cx, cy, s, s * 0.42, 'rgba(255,255,255,0.85)');
      ellipse(cx + s * 0.7, cy + 6, s * 0.7, s * 0.34, 'rgba(255,255,255,0.8)');
      ellipse(cx - s * 0.7, cy + 8, s * 0.6, s * 0.3, 'rgba(255,255,255,0.75)');
    }
    return horizonY;
  }

  function drawSea(state, horizonY) {
    const plane = state.plane;
    const grad = context.createLinearGradient(0, horizonY, 0, FIELD.height);
    grad.addColorStop(0, PALETTE.seaLight);
    grad.addColorStop(0.35, PALETTE.sea);
    grad.addColorStop(1, PALETTE.seaDeep);
    context.fillStyle = grad;
    context.fillRect(0, horizonY, FIELD.width, FIELD.height - horizonY);
    // Wave streaks rushing toward the viewer as the plane advances.
    const scroll = (plane.z * 2.4) % 26;
    for (let i = 0; i < 15; i += 1) {
      const y = horizonY + 18 + i * 26 + scroll;
      if (y > FIELD.height) continue;
      context.strokeStyle = `rgba(255,255,255,${0.10 + i * 0.012})`;
      context.lineWidth = 1 + i * 0.12;
      context.beginPath();
      const off = (i * 173) % 220;
      for (let x = -40 + off; x < FIELD.width; x += 260) {
        context.moveTo(x, y);
        context.lineTo(x + 120 - i * 3, y);
      }
      context.stroke();
    }
  }

  function drawIsland(state, horizonY, island) {
    const plane = state.plane;
    const d = depth(plane.z, island.z);
    if (d <= 0.01 || d > 1.12) return;
    const cx = projectX(plane, island.x, d);
    const gy = groundLine(horizonY, d);
    const sizeK = 0.05 + 1.5 * d * d;
    const w = island.width * sizeK;
    if (cx + w < -40 || cx - w > FIELD.width + 40) return;
    // Sand ring, then grass.
    ellipse(cx, gy, w * 0.52, w * 0.115, PALETTE.sand);
    ellipse(cx, gy - w * 0.02, w * 0.43, w * 0.088, island.isle === ISLE_PEAK ? PALETTE.grassDark : PALETTE.grass);
    // Mountain: a peak rising from the island's centre, snow on top.
    if (island.isle === ISLE_PEAK) {
      const peakH = island.peak * 0.30 * (0.25 + sizeK);
      const base = w * 0.34;
      context.fillStyle = PALETTE.mountain;
      context.beginPath();
      context.moveTo(cx - base, gy - w * 0.02);
      context.lineTo(cx, gy - w * 0.02 - peakH);
      context.lineTo(cx + base, gy - w * 0.02);
      context.closePath();
      context.fill();
      context.fillStyle = PALETTE.mountainSnow;
      context.beginPath();
      context.moveTo(cx - base * 0.26, gy - w * 0.02 - peakH * 0.74);
      context.lineTo(cx, gy - w * 0.02 - peakH);
      context.lineTo(cx + base * 0.26, gy - w * 0.02 - peakH * 0.74);
      context.closePath();
      context.fill();
    }
    // Town: a row of little houses with red roofs.
    if (island.isle === ISLE_TOWN) {
      for (let i = 0; i < 5; i += 1) {
        const hx = cx - w * 0.3 + i * w * 0.15;
        const hw = w * 0.07;
        const hh = w * 0.05;
        context.fillStyle = PALETTE.town;
        context.fillRect(hx, gy - w * 0.05 - hh, hw, hh);
        context.fillStyle = PALETTE.roof;
        context.beginPath();
        context.moveTo(hx - 2, gy - w * 0.05 - hh);
        context.lineTo(hx + hw / 2, gy - w * 0.05 - hh - hw * 0.5);
        context.lineTo(hx + hw + 2, gy - w * 0.05 - hh);
        context.closePath();
        context.fill();
      }
    }
    // Palms: a trunk and three fronds each.
    for (let i = 0; i < island.palms.length; i += 1) {
      const px = cx + island.palms[i] * sizeK;
      const py = gy - w * 0.045;
      const s = 5 + sizeK * 9;
      context.strokeStyle = '#7a5230';
      context.lineWidth = Math.max(1, s * 0.12);
      context.beginPath();
      context.moveTo(px, py);
      context.lineTo(px + s * 0.12, py - s);
      context.stroke();
      context.strokeStyle = PALETTE.palm;
      context.lineWidth = Math.max(1, s * 0.14);
      for (let f = -1; f <= 1; f += 1) {
        context.beginPath();
        context.moveTo(px + s * 0.12, py - s);
        context.quadraticCurveTo(px + f * s * 0.7, py - s * 1.25, px + f * s * 0.95, py - s * 0.7);
        context.stroke();
      }
    }
    // Runway: dark strip with a dashed centre line and glowing threshold lights.
    if (island.isle === ISLE_HOME || island.isle === ISLE_STRIP) {
      const rw = w * 0.56;
      const rh = Math.max(4, 6 + sizeK * 9);
      context.fillStyle = PALETTE.runway;
      context.fillRect(cx - rw / 2, gy - w * 0.045 - rh / 2, rw, rh);
      context.fillStyle = PALETTE.runwayLine;
      const dashes = 7;
      for (let i = 0; i < dashes; i += 1) {
        context.fillRect(cx - rw / 2 + (i + 0.25) * (rw / dashes), gy - w * 0.045 - 1, rw / dashes * 0.5, 2);
      }
      context.fillStyle = PALETTE.ok;
      circle(cx - rw / 2, gy - w * 0.045, Math.max(2, sizeK * 3), PALETTE.ok);
      circle(cx + rw / 2, gy - w * 0.045, Math.max(2, sizeK * 3), PALETTE.ok);
      text('SKYCOURIER FIELD', cx, gy - w * 0.045 - rh - 8, Math.max(11, 10 + sizeK * 8), PALETTE.text, 'center');
    }
    // Drop pad: a marked target circle with a windsock flag.
    if (island.isle === ISLE_PAD) {
      const px = cx + island.padX * sizeK;
      const pr = Math.max(8, 26 * sizeK + 6);
      context.strokeStyle = PALETTE.ring;
      context.lineWidth = Math.max(2, 2 + sizeK * 2);
      context.beginPath();
      context.arc(px, gy - w * 0.03, pr, 0, Math.PI * 2);
      context.stroke();
      context.beginPath();
      context.arc(px, gy - w * 0.03, pr * 0.45, 0, Math.PI * 2);
      context.stroke();
      context.strokeStyle = PALETTE.roof;
      context.lineWidth = 2;
      context.beginPath();
      context.moveTo(px + pr, gy - w * 0.03);
      context.lineTo(px + pr, gy - w * 0.03 - pr * 1.6);
      context.stroke();
      context.fillStyle = PALETTE.roof;
      context.beginPath();
      context.moveTo(px + pr, gy - w * 0.03 - pr * 1.6);
      context.lineTo(px + pr + pr * 0.9, gy - w * 0.03 - pr * 1.3);
      context.lineTo(px + pr, gy - w * 0.03 - pr);
      context.closePath();
      context.fill();
    }
  }

  function drawStorm(state, horizonY, storm) {
    const plane = state.plane;
    const d = depth(plane.z, storm.z);
    if (d <= 0.01 || d > 1.1) return;
    const cx = projectX(plane, storm.x, d);
    const cy = projectY(plane, horizonY, storm.alt, d);
    const s = storm.radius * (0.25 + 1.1 * d);
    context.fillStyle = PALETTE.stormCore;
    ellipse(cx, cy, s, s * 0.55, PALETTE.stormCore);
    ellipse(cx - s * 0.55, cy + s * 0.12, s * 0.62, s * 0.42, PALETTE.storm);
    ellipse(cx + s * 0.55, cy + s * 0.1, s * 0.66, s * 0.44, PALETTE.storm);
    ellipse(cx, cy - s * 0.28, s * 0.6, s * 0.4, PALETTE.storm);
    // A lighter top edge, so the cloud reads as weather and not as rock.
    ellipse(cx - s * 0.2, cy - s * 0.42, s * 0.5, s * 0.24, '#8a93a6');
    // Lightning flicker, seeded so it is steady within a frame.
    if (Math.floor(state.elapsed * 2 + storm.seed * 10) % 3 === 0) {
      context.strokeStyle = 'rgba(255, 240, 140, 0.9)';
      context.lineWidth = 2;
      context.beginPath();
      context.moveTo(cx - s * 0.1, cy + s * 0.3);
      context.lineTo(cx - s * 0.22, cy + s * 0.75);
      context.lineTo(cx - s * 0.05, cy + s * 0.75);
      context.lineTo(cx - s * 0.18, cy + s * 1.15);
      context.stroke();
    }
  }

  function drawRing(state, horizonY, ring, isNext) {
    const plane = state.plane;
    const d = depth(plane.z, ring.z);
    if (d <= 0.01 || d > 1.05) return;
    const cx = projectX(plane, ring.x, d);
    const cy = projectY(plane, horizonY, ring.alt, d);
    const rx = Math.max(6, RINGS.radius * (0.12 + 1.35 * d));
    const ry = rx * 0.44;
    if (isNext) {
      context.strokeStyle = PALETTE.ringGlow;
      context.lineWidth = Math.max(3, rx * 0.3);
      context.beginPath();
      context.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      context.stroke();
      // A beacon beam above the next ring, so the pilot can find it from far away.
      context.strokeStyle = 'rgba(125, 255, 206, 0.55)';
      context.lineWidth = 3;
      context.beginPath();
      context.moveTo(cx, cy - ry);
      context.lineTo(cx, cy - ry - 120);
      context.stroke();
    }
    context.strokeStyle = ring.passed ? 'rgba(125,255,206,0.7)' : isNext ? PALETTE.ringNext : PALETTE.ring;
    context.lineWidth = Math.max(2, 2.5 + d * 4);
    context.beginPath();
    context.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    context.stroke();
    context.beginPath();
    context.ellipse(cx, cy, rx * 0.55, ry * 0.55, 0, 0, Math.PI * 2);
    context.stroke();
  }

  function drawRaft(state, horizonY, raft) {
    const plane = state.plane;
    const d = depth(plane.z, raft.z);
    if (d <= 0.01 || d > 1.05) return;
    const cx = projectX(plane, raft.x, d);
    const cy = groundLine(horizonY, d);
    const s = 0.2 + 1.3 * d;
    context.fillStyle = '#e8722a';
    ellipse(cx, cy, 16 * s, 6 * s, '#e8722a');
    context.fillStyle = '#fff3d6';
    circle(cx, cy - 12 * s, 4 * s, '#fff3d6');
    context.strokeStyle = '#fff3d6';
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(cx, cy - 16 * s);
    context.lineTo(cx + 6 * s, cy - 26 * s - Math.sin(state.elapsed * 6) * 3);
    context.stroke();
  }

  function drawParcel(state, horizonY, parcel) {
    const plane = state.plane;
    const d = depth(plane.z, parcel.z);
    if (d <= 0.01 || d > 1.05) return;
    const cx = projectX(plane, parcel.x, d);
    const cy = projectY(plane, horizonY, parcel.alt, d);
    const s = 0.3 + 0.9 * d;
    context.fillStyle = 'rgba(255,255,255,0.85)';
    context.beginPath();
    context.arc(cx, cy - 14 * s, 12 * s, Math.PI, 0);
    context.closePath();
    context.fill();
    context.fillStyle = '#b07a2e';
    context.fillRect(cx - 7 * s, cy - 2 * s, 14 * s, 12 * s);
    context.strokeStyle = '#7a5230';
    context.lineWidth = 1.5;
    context.strokeRect(cx - 7 * s, cy - 2 * s, 14 * s, 12 * s);
  }

  function drawPlane(state, horizonY) {
    const plane = state.plane;
    const px = FIELD.width / 2 + plane.x * 1.15;
    const py = 512 - plane.alt * 0.15;
    // Shadow on the water/ground below, fading with height.
    const groundY = groundLine(horizonY, 1);
    const shadowAlpha = Math.max(0.04, 0.3 - plane.alt * 0.00025);
    context.fillStyle = `rgba(6, 20, 34, ${shadowAlpha})`;
    context.beginPath();
    context.ellipse(px, Math.min(groundY, FIELD.height - 8), 74, 12, 0, 0, Math.PI * 2);
    context.fill();
    context.save();
    context.translate(px, py);
    context.rotate(plane.bank * 0.85);
    if (plane.stall > 0 && Math.floor(state.elapsed * 12) % 2 === 0) context.globalAlpha = 0.45;
    // Main wings, wide and slightly swept, white with red tips.
    context.fillStyle = PALETTE.planeWing;
    context.beginPath();
    context.ellipse(0, 2, 86, 15, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.planeBody;
    context.beginPath();
    context.ellipse(-78, 2, 13, 10, 0, 0, Math.PI * 2);
    context.fill();
    context.beginPath();
    context.ellipse(78, 2, 13, 10, 0, 0, Math.PI * 2);
    context.fill();
    // Fuselage, short and wide as a chase view sees it: nose up-screen (away from the
    // viewer), tail toward it.
    context.fillStyle = PALETTE.planeBody;
    context.beginPath();
    context.moveTo(0, -48);
    context.quadraticCurveTo(19, -26, 17, 4);
    context.quadraticCurveTo(16, 24, 0, 30);
    context.quadraticCurveTo(-16, 24, -17, 4);
    context.quadraticCurveTo(-19, -26, 0, -48);
    context.fill();
    // Belly stripe, windshield and side windows, lit.
    context.fillStyle = PALETTE.planeTrim;
    context.fillRect(-16, -6, 32, 5);
    context.fillStyle = '#bfe9ff';
    context.beginPath();
    context.ellipse(0, -30, 10, 7, 0, 0, Math.PI * 2);
    context.fill();
    circle(-12, -12, 3, '#bfe9ff');
    circle(12, -12, 3, '#bfe9ff');
    // Tailplane and fin.
    context.fillStyle = PALETTE.planeWing;
    context.beginPath();
    context.ellipse(0, 24, 32, 8, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.planeBody;
    context.fillRect(-3, 16, 6, 20);
    // Spinning prop: a translucent disc at the nose, its width breathing with time.
    const wobble = 0.35 + 0.65 * Math.abs(Math.sin(state.elapsed * 31));
    context.fillStyle = PALETTE.prop;
    context.beginPath();
    context.ellipse(0, -48, 28 * wobble + 3, 6, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.planeTrim;
    circle(0, -48, 4, PALETTE.planeTrim);
    context.restore();
  }

  function drawHud(state) {
    const plane = state.plane;
    const missions = state.missions;
    // Top strip.
    context.fillStyle = PALETTE.panel;
    context.fillRect(0, 0, FIELD.width, 64);
    context.fillStyle = PALETTE.panelLine;
    context.fillRect(0, 64, FIELD.width, 2);
    text(`ALT ${String(Math.round(plane.alt)).padStart(4, '0')} FT`, 22, 26, 24, PALETTE.hud, 'left', 'top');
    text(`SPD ${Math.round(plane.speed)} KT`, 22, 44, 15, PALETTE.muted, 'left', 'top');
    const hdg = ((Math.round(plane.heading) % 360) + 360) % 360;
    text(`HDG ${String(hdg).padStart(3, '0')}°`, 240, 26, 24, PALETTE.hud, 'left', 'top');
    text(plane.onGround ? 'ON GROUND' : plane.stall > 0 ? 'STALL!' : 'AIRBORNE', 240, 44, 15, plane.stall > 0 ? PALETTE.warn : PALETTE.ok, 'left', 'top');
    // Mission banner, centre.
    text(missions.name, FIELD.width / 2, 14, 22, PALETTE.ring, 'center', 'top');
    text(missions.detail, FIELD.width / 2, 40, 15, PALETTE.muted, 'center', 'top');
    // Score, fuel and lives, right.
    text(`SCORE ${state.score}`, FIELD.width - 22, 14, 22, PALETTE.hud, 'right', 'top');
    const fuelW = 150;
    const fuelX = FIELD.width - 22 - fuelW;
    context.fillStyle = '#12334a';
    context.fillRect(fuelX, 42, fuelW, 12);
    context.fillStyle = plane.fuel < 22 ? PALETTE.fuelLow : PALETTE.gauge;
    context.fillRect(fuelX, 42, fuelW * (plane.fuel / 100), 12);
    text('FUEL', fuelX - 8, 42, 14, PALETTE.muted, 'right', 'top');
    for (let i = 0; i < LIVES; i += 1) {
      context.fillStyle = i < state.lives ? PALETTE.planeBody : '#274b63';
      context.beginPath();
      context.moveTo(FIELD.width - 210 + i * 26, 18);
      context.lineTo(FIELD.width - 198 + i * 26, 30);
      context.lineTo(FIELD.width - 222 + i * 26, 30);
      context.closePath();
      context.fill();
    }
    // Target distance, under the banner.
    if (missions.targetDistance > 0) {
      text(`TARGET ${missions.targetDistance}m`, FIELD.width / 2, 78, 15, PALETTE.ringNext, 'center', 'top');
    }
    drawInstruments(state);
  }

  function drawDial(cx, cy, r, label, value, max, color) {
    context.fillStyle = PALETTE.panel;
    context.beginPath();
    context.arc(cx, cy, r, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = PALETTE.panelLine;
    context.lineWidth = 2;
    context.beginPath();
    context.arc(cx, cy, r, 0, Math.PI * 2);
    context.stroke();
    const angle = -Math.PI * 0.75 + (Math.max(0, Math.min(1, value / max)) * Math.PI * 1.5);
    context.strokeStyle = color;
    context.lineWidth = 3;
    context.beginPath();
    context.moveTo(cx, cy);
    context.lineTo(cx + Math.cos(angle) * (r - 8), cy + Math.sin(angle) * (r - 8));
    context.stroke();
    text(label, cx, cy + r + 16, 12, PALETTE.muted, 'center', 'top');
  }

  function drawInstruments(state) {
    const plane = state.plane;
    const y = FIELD.height - 66;
    // Attitude indicator: sky and ground halves rolled by the bank.
    const ax = 78;
    context.save();
    context.beginPath();
    context.arc(ax, y, 34, 0, Math.PI * 2);
    context.clip();
    context.translate(ax, y);
    context.rotate(-plane.bank * 0.85);
    context.fillStyle = '#7db8e8';
    context.fillRect(-40, -40, 80, 40);
    context.fillStyle = '#4a7a3a';
    context.fillRect(-40, 0, 80, 40);
    context.fillStyle = '#f4f7fa';
    context.fillRect(-40, -2, 80, 3);
    context.restore();
    context.strokeStyle = PALETTE.panelLine;
    context.lineWidth = 2;
    context.beginPath();
    context.arc(ax, y, 34, 0, Math.PI * 2);
    context.stroke();
    context.fillStyle = PALETTE.planeTrim;
    context.beginPath();
    context.moveTo(ax - 8, y);
    context.lineTo(ax + 8, y);
    context.lineTo(ax, y + 8);
    context.closePath();
    context.fill();
    text('ATT', ax, y + 48, 12, PALETTE.muted, 'center', 'top');
    drawDial(168, y, 30, 'ALT', plane.alt, 1000, PALETTE.gauge);
    drawDial(248, y, 30, 'SPD', plane.speed, 180, PALETTE.gauge);
    // Throttle bar.
    context.fillStyle = '#12334a';
    context.fillRect(300, y - 30, 14, 60);
    context.fillStyle = PALETTE.ok;
    context.fillRect(300, y + 30 - 60 * plane.throttle, 14, 60 * plane.throttle);
    text('THR', 307, y + 48, 12, PALETTE.muted, 'center', 'top');
    // Controls hint, bottom right.
    text('← → steer    ↑ ↓ climb / dive    SHIFT boost    C drop cargo    P pause', FIELD.width - 22, FIELD.height - 18, 14, PALETTE.muted, 'right', 'alphabetic');
  }

  function drawPanel(title, lines, prompt) {
    const height = 150 + lines.length * PANEL.line + PANEL.bottom;
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, PANEL.width, height);
    context.strokeStyle = PALETTE.panelLine;
    context.lineWidth = 2;
    context.strokeRect(x, y, PANEL.width, height);
    text(title, FIELD.width / 2, y + 72, 46, PALETTE.text, 'center');
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], FIELD.width / 2, y + 128 + index * PANEL.line, 20, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 34, 22, PALETTE.ring, 'center');
  }

  function drawWorld(state) {
    const horizonY = drawSky(state);
    drawSea(state, horizonY);
    const islands = [...state.terrain.islands].sort((a, b) => b.z - a.z);
    for (const island of islands) drawIsland(state, horizonY, island);
    const storms = [...state.terrain.storms].sort((a, b) => b.z - a.z);
    for (const storm of storms) drawStorm(state, horizonY, storm);
    const rings = [...state.rings].sort((a, b) => b.z - a.z);
    const next = state.rings.find((r) => !r.passed);
    for (const ring of rings) drawRing(state, horizonY, ring, ring === next);
    if (state.missions.raft !== null && !state.missions.hasSailor) drawRaft(state, horizonY, state.missions.raft);
    if (state.missions.parcel !== null) drawParcel(state, horizonY, state.missions.parcel);
    drawPlane(state, horizonY);
  }

  /** Paint one frame: the world, then the HUD or a panel for the screen the game is on. */
  function draw(state, screen, best, flash) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawWorld(state);
    if (screen === SCREEN_TITLE) {
      drawPanel('SKYCOURIER', [
        'Island mail run: fly the rings, drop the cargo, rescue the sailor.',
        'Steer with ← → or the mouse, climb and dive with ↑ ↓, boost with SHIFT.',
        'Land on a runway to refuel. Storms hurt — mountains and the sea hurt more.',
        `Best score: ${best}`,
      ], 'Press Space or click to fly');
      return;
    }
    drawHud(state);
    if (flash && flash.text) {
      text(flash.text, FIELD.width / 2, 108, 26, PALETTE.ring, 'center', 'top');
    }
    if (state.plane.fuel < 22 && screen === SCREEN_PLAY) {
      text('LOW FUEL — LAND ON A RUNWAY', FIELD.width / 2, 136, 20, PALETTE.warn, 'center', 'top');
    }
    if (screen === SCREEN_PAUSED) drawPanel('Paused', ['The islands will wait for you.'], 'Press P to resume');
    else if (screen === SCREEN_OVER) {
      drawPanel('Flight over', [
        `Score ${state.score}   •   Best ${best}`,
        `${state.missions.completed} missions flown   •   Level ${state.level}`,
      ], 'Press Space or click to fly again');
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
