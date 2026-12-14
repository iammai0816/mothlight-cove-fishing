// Mothlight Cove art: every pixel is drawn with canvas paths at run time.
// Sky and water palettes slide from dawn to dusk with the day clock.

export const W = 1280, H = 720, SURFACE = 302;

const STOPS = [
  { at: 330, skyTop: '#7d86b8', skyLow: '#f7c98b', sun: '#ffd9a0', waterTop: '#2e7d86', waterDeep: '#0f3a4e', hillFar: '#6b7f8e', hillNear: '#46685c', glow: 0.55 },
  { at: 600, skyTop: '#7fc4d8', skyLow: '#eaf3d9', sun: '#fff3c4', waterTop: '#35919b', waterDeep: '#12455c', hillFar: '#7fa08e', hillNear: '#4d7a5f', glow: 0.12 },
  { at: 900, skyTop: '#6fb6cf', skyLow: '#f2e7c2', sun: '#ffedb8', waterTop: '#2c8494', waterDeep: '#0f3f56', hillFar: '#75957f', hillNear: '#456e55', glow: 0.1 },
  { at: 1080, skyTop: '#7a6fa8', skyLow: '#f6a56e', sun: '#ffb877', waterTop: '#276b7d', waterDeep: '#0b3049', hillFar: '#5d6480', hillNear: '#38544c', glow: 0.45 },
  { at: 1170, skyTop: '#2e3560', skyLow: '#c96f5e', sun: '#ff9d6e', waterTop: '#1c5468', waterDeep: '#071f33', hillFar: '#39415f', hillNear: '#223e3c', glow: 1 },
];

function hexRgb(hex) {
  return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
}
function mix(a, b, f) {
  const A = hexRgb(a), B = hexRgb(b);
  return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * f)).join(',')})`;
}

export function paletteFor(minutes) {
  let a = STOPS[0], b = STOPS[STOPS.length - 1];
  for (let i = 0; i < STOPS.length - 1; i++) {
    if (minutes >= STOPS[i].at && minutes <= STOPS[i + 1].at) { a = STOPS[i]; b = STOPS[i + 1]; break; }
  }
  const f = Math.max(0, Math.min(1, (minutes - a.at) / Math.max(1, b.at - a.at)));
  const out = { glow: a.glow + (b.glow - a.glow) * f };
  for (const k of ['skyTop', 'skyLow', 'sun', 'waterTop', 'waterDeep', 'hillFar', 'hillNear']) out[k] = mix(a[k], b[k], f);
  return out;
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// Deterministic pseudo-random from a seed, so scenery never shimmers.
export function seeded(n) {
  let x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

function drawHills(ctx, pal, spotId) {
  ctx.fillStyle = pal.hillFar;
  ctx.beginPath(); ctx.moveTo(0, SURFACE);
  for (let x = 0; x <= W; x += 40) {
    const y = SURFACE - 58 - Math.sin(x * 0.004 + 1.7) * 34 - seeded(x) * 12;
    ctx.lineTo(x, y);
  }
  ctx.lineTo(W, SURFACE); ctx.closePath(); ctx.fill();

  ctx.fillStyle = pal.hillNear;
  ctx.beginPath(); ctx.moveTo(0, SURFACE);
  for (let x = 0; x <= W; x += 40) {
    const y = SURFACE - 20 - Math.sin(x * 0.006 + 4.2) * 22 - seeded(x + 900) * 9;
    ctx.lineTo(x, y);
  }
  ctx.lineTo(W, SURFACE); ctx.closePath(); ctx.fill();

  // Pine silhouettes on the near hill.
  ctx.fillStyle = 'rgba(18,38,34,0.85)';
  for (let i = 0; i < 26; i++) {
    const x = 330 + i * 38 + seeded(i * 7) * 16;
    const base = SURFACE - 16 - Math.sin(x * 0.006 + 4.2) * 22;
    const hgt = 26 + seeded(i * 13) * 30;
    ctx.beginPath();
    ctx.moveTo(x, base - hgt); ctx.lineTo(x - 8, base); ctx.lineTo(x + 8, base);
    ctx.closePath(); ctx.fill();
    ctx.fillRect(x - 1.5, base - 4, 3, 6);
  }
  if (spotId === 'kelp') {
    // A leaning dead tree over the hollow.
    ctx.strokeStyle = 'rgba(38,44,48,0.75)'; ctx.lineWidth = 4.5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(1150, SURFACE - 6);
    ctx.quadraticCurveTo(1128, SURFACE - 90, 1064, SURFACE - 128); ctx.stroke();
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(1108, SURFACE - 96); ctx.lineTo(1058, SURFACE - 150); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(1084, SURFACE - 116); ctx.lineTo(1106, SURFACE - 164); ctx.stroke();
  }
}

function drawWater(ctx, pal, t, spotId) {
  const grad = ctx.createLinearGradient(0, SURFACE, 0, H);
  grad.addColorStop(0, pal.waterTop);
  grad.addColorStop(0.45, mix('#1d5c6e', '#123f52', 0.5));
  grad.addColorStop(1, pal.waterDeep);
  ctx.fillStyle = grad;
  ctx.fillRect(0, SURFACE, W, H - SURFACE);

  // Sun glitter path on the surface.
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 70; i++) {
    const x = 380 + seeded(i * 31) * 860;
    const y = SURFACE + 4 + seeded(i * 17) * 46;
    const w = 8 + seeded(i * 7) * 30 * (0.6 + 0.4 * Math.sin(t * 2 + i));
    ctx.fillStyle = `rgba(255,226,170,${0.05 + 0.1 * Math.abs(Math.sin(t * 1.6 + i * 1.7))})`;
    ctx.fillRect(x, y, w, 2);
  }
  // Light shafts slanting into the deep.
  for (let i = 0; i < 5; i++) {
    const x = 460 + i * 170 + Math.sin(t * 0.3 + i) * 14;
    const shaft = ctx.createLinearGradient(x, SURFACE, x + 90, H);
    shaft.addColorStop(0, 'rgba(255,240,200,0.10)');
    shaft.addColorStop(1, 'rgba(255,240,200,0)');
    ctx.fillStyle = shaft;
    ctx.beginPath();
    ctx.moveTo(x, SURFACE); ctx.lineTo(x + 56, SURFACE);
    ctx.lineTo(x + 190, H); ctx.lineTo(x + 60, H);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();

  // Surface line with a gentle travelling wave.
  ctx.strokeStyle = 'rgba(240,250,240,0.75)'; ctx.lineWidth = 2.5;
  ctx.beginPath();
  for (let x = 0; x <= W; x += 16) {
    const y = SURFACE + Math.sin(x * 0.02 + t * 2.2) * 2.2;
    if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.stroke();

  drawLakeBed(ctx, spotId, t);
}

function drawLakeBed(ctx, spotId, t) {
  // Sandy-rocky bed.
  ctx.fillStyle = 'rgba(10,30,38,0.55)';
  ctx.beginPath(); ctx.moveTo(0, H);
  for (let x = 0; x <= W; x += 60) ctx.lineTo(x, H - 26 - seeded(x + 40) * 30);
  ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
  for (let i = 0; i < 22; i++) {
    const x = 330 + seeded(i * 19) * 920, y = H - 18 - seeded(i * 23) * 34;
    const r = 8 + seeded(i * 29) * 22;
    ctx.fillStyle = `rgba(${40 + seeded(i) * 30},${62 + seeded(i + 2) * 26},${66 + seeded(i + 4) * 20},0.9)`;
    ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.55, 0, 0, Math.PI * 2); ctx.fill();
  }
  // Plants: reeds in the shallows, kelp in the hollow, sparse grass at the pier.
  const plantCount = spotId === 'reeds' ? 30 : spotId === 'kelp' ? 24 : 12;
  for (let i = 0; i < plantCount; i++) {
    const x = 350 + seeded(i * 41 + (spotId === 'kelp' ? 500 : 0)) * 900;
    const tall = spotId === 'kelp' ? 150 + seeded(i * 3) * 170 : 60 + seeded(i * 3) * 90;
    const sway = Math.sin(t * 1.1 + i * 1.3) * 12;
    ctx.strokeStyle = spotId === 'kelp' ? 'rgba(38,110,84,0.85)' : 'rgba(64,130,92,0.8)';
    ctx.lineWidth = spotId === 'kelp' ? 7 : 4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x, H - 24);
    ctx.quadraticCurveTo(x + sway * 0.4, H - 24 - tall * 0.6, x + sway, H - 24 - tall);
    ctx.stroke();
    if (spotId === 'kelp') {
      ctx.fillStyle = 'rgba(72,150,104,0.75)';
      for (let j = 1; j <= 3; j++) {
        const ly = H - 24 - tall * (j / 3.4);
        ctx.beginPath();
        ctx.ellipse(x + sway * (j / 3.4) + (j % 2 ? 13 : -13), ly, 15, 5, j % 2 ? 0.5 : -0.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  // Rising bubbles.
  ctx.fillStyle = 'rgba(220,245,245,0.35)';
  for (let i = 0; i < 26; i++) {
    const speed = 14 + seeded(i * 11) * 22;
    const y = H - ((t * speed + seeded(i * 5) * 420) % 400);
    const x = 360 + seeded(i * 37) * 880 + Math.sin(t * 2 + i) * 4;
    ctx.beginPath(); ctx.arc(x, y, 1.6 + seeded(i) * 2.6, 0, Math.PI * 2); ctx.fill();
  }
}

function drawPier(ctx, pal, t) {
  // Posts going into the water.
  ctx.fillStyle = '#4a3626';
  for (const x of [36, 128, 222, 306]) {
    ctx.fillRect(x, SURFACE - 26, 17, 190);
    ctx.fillStyle = 'rgba(255,220,170,0.16)'; ctx.fillRect(x, SURFACE - 26, 4, 190);
    ctx.fillStyle = '#4a3626';
  }
  // Deck planks.
  for (let i = 0; i < 9; i++) {
    const x = i * 38;
    ctx.fillStyle = i % 2 ? '#6d4f33' : '#7d5c3b';
    ctx.fillRect(x, SURFACE - 34, 36, 15);
    ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.fillRect(x, SURFACE - 21, 36, 2);
    ctx.fillStyle = 'rgba(255,225,180,0.25)'; ctx.fillRect(x, SURFACE - 34, 36, 2);
  }
  // Lantern post at the end of the pier, brighter as dusk falls.
  const lx = 322, ly = SURFACE - 128;
  ctx.fillStyle = '#3d2c1e'; ctx.fillRect(lx - 3, ly, 6, 96);
  const glowR = 46 + pal.glow * 90 + Math.sin(t * 7) * 3;
  const glow = ctx.createRadialGradient(lx, ly - 12, 2, lx, ly - 12, glowR);
  glow.addColorStop(0, `rgba(255,196,110,${0.35 + pal.glow * 0.45})`);
  glow.addColorStop(1, 'rgba(255,196,110,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(lx, ly - 12, glowR, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#2c2016'; roundRect(ctx, lx - 11, ly - 28, 22, 30, 4); ctx.fill();
  ctx.fillStyle = '#ffd98f'; roundRect(ctx, lx - 7, ly - 24, 14, 22, 3); ctx.fill();
  ctx.fillStyle = '#fff3cf';
  ctx.beginPath(); ctx.ellipse(lx, ly - 13 + Math.sin(t * 9) * 1.2, 3.4, 6, 0, 0, Math.PI * 2); ctx.fill();
  // Creel basket and a coil of spare line on the deck.
  ctx.fillStyle = '#8a6a42';
  ctx.beginPath();
  ctx.moveTo(96, SURFACE - 34); ctx.lineTo(108, SURFACE - 66); ctx.lineTo(152, SURFACE - 66); ctx.lineTo(164, SURFACE - 34);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(60,40,20,0.6)'; ctx.lineWidth = 2;
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.moveTo(102 + i * 3, SURFACE - 44 - i * 8); ctx.lineTo(158 - i * 3, SURFACE - 44 - i * 8);
    ctx.stroke();
  }
  ctx.strokeStyle = '#cbb98f'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.ellipse(196, SURFACE - 36, 20, 6, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.ellipse(196, SURFACE - 39, 14, 4.5, 0, 0, Math.PI * 2); ctx.stroke();
}

export function drawBackdrop(ctx, { spot, minutes, t }) {
  const pal = paletteFor(minutes);
  const sky = ctx.createLinearGradient(0, 0, 0, SURFACE);
  sky.addColorStop(0, pal.skyTop); sky.addColorStop(1, pal.skyLow);
  ctx.fillStyle = sky; ctx.fillRect(0, 0, W, SURFACE + 2);

  // Sun travelling the arc of the day; moon moths gather at dusk.
  const dayF = Math.max(0, Math.min(1, (minutes - 330) / 840));
  const sunX = 420 + dayF * 720, sunY = SURFACE - 46 - Math.sin(dayF * Math.PI) * 168;
  const halo = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 130);
  halo.addColorStop(0, 'rgba(255,220,160,0.75)');
  halo.addColorStop(1, 'rgba(255,220,160,0)');
  ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(sunX, sunY, 130, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = pal.sun; ctx.beginPath(); ctx.arc(sunX, sunY, 27, 0, Math.PI * 2); ctx.fill();

  // Clouds drifting.
  ctx.fillStyle = 'rgba(255,250,238,0.75)';
  for (let i = 0; i < 6; i++) {
    const cx = ((seeded(i * 53) * 1400 + t * (5 + i * 1.6)) % 1500) - 110;
    const cy = 44 + seeded(i * 59) * 110, s = 0.7 + seeded(i * 61) * 0.9;
    for (const [dx, dy, r] of [[0, 0, 30], [30, 4, 22], [-30, 6, 20], [8, -12, 20]]) {
      ctx.beginPath(); ctx.ellipse(cx + dx * s, cy + dy * s, r * s * 1.5, r * s * 0.55, 0, 0, Math.PI * 2); ctx.fill();
    }
  }
  // Birds, far off.
  ctx.strokeStyle = 'rgba(40,50,60,0.65)'; ctx.lineWidth = 2; ctx.lineCap = 'round';
  for (let i = 0; i < 5; i++) {
    const bx = ((seeded(i * 71) * 1300 + t * 17) % 1450) - 80;
    const by = 66 + seeded(i * 73) * 90 + Math.sin(t * 2 + i) * 4;
    const flap = Math.sin(t * 9 + i * 2) * 4;
    ctx.beginPath();
    ctx.moveTo(bx - 9, by + flap); ctx.quadraticCurveTo(bx - 3, by - 4, bx, by);
    ctx.quadraticCurveTo(bx + 3, by - 4, bx + 9, by + flap);
    ctx.stroke();
  }

  drawHills(ctx, pal, spot.id);
  drawWater(ctx, pal, t, spot.id);
  drawPier(ctx, pal, t);

  // Dusk moths: pale wings around the lantern light.
  if (pal.glow > 0.35) {
    for (let i = 0; i < 14; i++) {
      const a = t * (0.7 + seeded(i) * 0.7) + i * 2.4;
      const r = 30 + seeded(i * 3) * 120;
      const x = 322 + Math.cos(a) * r, y = SURFACE - 140 + Math.sin(a * 1.3) * 46;
      const flap = Math.abs(Math.sin(t * 16 + i * 3));
      ctx.fillStyle = `rgba(255,240,200,${0.35 + pal.glow * 0.5})`;
      ctx.beginPath(); ctx.ellipse(x - 4, y, 5, 2 + flap * 3, -0.5, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(x + 4, y, 5, 2 + flap * 3, 0.5, 0, Math.PI * 2); ctx.fill();
    }
  }
  return pal;
}

// One fish, drawn facing +x when dir=1. size is body length in pixels.
export function drawFish(ctx, sp, x, y, size, dir, t, { silhouette = false, alpha = 1, thrash = 0 } = {}) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(dir, 1);
  ctx.rotate(Math.sin(t * (3 + thrash * 9)) * (0.04 + thrash * 0.16));
  ctx.globalAlpha = alpha;
  const L = size, Hh = size * (sp.eel ? 0.17 : 0.34);
  const wig = Math.sin(t * (5 + thrash * 14)) * L * (0.03 + thrash * 0.05);

  // Tail fin.
  ctx.fillStyle = silhouette ? 'rgba(8,34,46,0.85)' : sp.fin;
  ctx.beginPath();
  ctx.moveTo(-L * 0.42, 0);
  ctx.quadraticCurveTo(-L * 0.62, -Hh * 0.85 + wig, -L * 0.66, -Hh * 0.95 + wig);
  ctx.quadraticCurveTo(-L * 0.56, wig * 0.5, -L * 0.66, Hh * 0.95 + wig);
  ctx.quadraticCurveTo(-L * 0.62, Hh * 0.85 + wig, -L * 0.42, 0);
  ctx.closePath(); ctx.fill();

  // Body.
  const bodyGrad = ctx.createLinearGradient(0, -Hh / 2, 0, Hh / 2);
  if (silhouette) { bodyGrad.addColorStop(0, 'rgba(10,42,56,0.9)'); bodyGrad.addColorStop(1, 'rgba(16,58,72,0.9)'); }
  else { bodyGrad.addColorStop(0, sp.body); bodyGrad.addColorStop(0.62, sp.body); bodyGrad.addColorStop(1, sp.belly); }
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.moveTo(L * 0.5, 0);
  ctx.quadraticCurveTo(L * 0.28, -Hh * 0.58, -L * 0.08, -Hh * 0.52);
  ctx.quadraticCurveTo(-L * 0.4, -Hh * 0.4, -L * 0.48, 0);
  ctx.quadraticCurveTo(-L * 0.4, Hh * 0.42, -L * 0.05, Hh * 0.54);
  ctx.quadraticCurveTo(L * 0.3, Hh * 0.56, L * 0.5, 0);
  ctx.closePath(); ctx.fill();

  if (!silhouette) {
    ctx.save(); ctx.clip();
    if (sp.pattern === 'stripes' || sp.pattern === 'bands') {
      ctx.fillStyle = sp.fin; ctx.globalAlpha = alpha * 0.55;
      const n = sp.pattern === 'bands' ? 4 : 6;
      for (let i = 0; i < n; i++) {
        const bx = L * 0.32 - i * L * 0.15;
        ctx.beginPath();
        ctx.moveTo(bx, -Hh * 0.6); ctx.lineTo(bx - L * 0.05, -Hh * 0.6);
        ctx.lineTo(bx - L * 0.1, Hh * 0.6); ctx.lineTo(bx - L * 0.04, Hh * 0.6);
        ctx.closePath(); ctx.fill();
      }
      ctx.globalAlpha = alpha;
    } else if (sp.pattern === 'spots' || sp.pattern === 'speck') {
      ctx.fillStyle = sp.fin; ctx.globalAlpha = alpha * 0.6;
      const n = sp.pattern === 'spots' ? 14 : 26;
      for (let i = 0; i < n; i++) {
        const sx = L * 0.38 - seeded(i * 7 + L) * L * 0.8;
        const sy = (seeded(i * 11 + L) - 0.5) * Hh * 0.8;
        ctx.beginPath(); ctx.arc(sx, sy, Hh * (sp.pattern === 'spots' ? 0.09 : 0.045), 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = alpha;
    } else if (sp.pattern === 'glow') {
      ctx.fillStyle = 'rgba(190,255,240,0.95)';
      for (let i = 0; i < 7; i++) {
        const sx = L * 0.36 - i * L * 0.13;
        const pulse = 0.6 + 0.4 * Math.sin(t * 4 + i * 1.4);
        ctx.globalAlpha = alpha * pulse;
        ctx.beginPath(); ctx.arc(sx, Hh * 0.08, Hh * 0.075, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = alpha;
      const halo = ctx.createRadialGradient(0, 0, 2, 0, 0, L * 0.75);
      halo.addColorStop(0, 'rgba(160,255,235,0.20)'); halo.addColorStop(1, 'rgba(160,255,235,0)');
      ctx.fillStyle = halo; ctx.fillRect(-L * 0.75, -Hh, L * 1.5, Hh * 2);
    }
    ctx.restore();

    // Dorsal and pectoral fins.
    ctx.fillStyle = sp.fin;
    ctx.beginPath();
    ctx.moveTo(L * 0.12, -Hh * 0.48);
    ctx.quadraticCurveTo(-L * 0.05, -Hh * 0.95, -L * 0.24, -Hh * 0.44);
    ctx.closePath(); ctx.fill();
    ctx.save();
    ctx.translate(L * 0.16, Hh * 0.22);
    ctx.rotate(0.5 + Math.sin(t * 8) * 0.25);
    ctx.beginPath(); ctx.ellipse(0, Hh * 0.16, L * 0.09, Hh * 0.2, 0.4, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    // Gill curve, eye, mouth.
    ctx.strokeStyle = 'rgba(20,30,30,0.35)'; ctx.lineWidth = Math.max(1.5, L * 0.016);
    ctx.beginPath(); ctx.arc(L * 0.3, 0, Hh * 0.34, -1.1, 1.1); ctx.stroke();
    ctx.fillStyle = '#10202a';
    ctx.beginPath(); ctx.arc(L * 0.37, -Hh * 0.14, Math.max(2.2, L * 0.035), 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath(); ctx.arc(L * 0.385, -Hh * 0.18, Math.max(0.9, L * 0.013), 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(20,30,30,0.55)'; ctx.lineWidth = Math.max(1.4, L * 0.014);
    ctx.beginPath(); ctx.arc(L * 0.47, Hh * 0.05, L * 0.035, 0.4, 2.4); ctx.stroke();
    if (sp.whiskers) {
      ctx.strokeStyle = sp.belly; ctx.lineWidth = Math.max(1.6, L * 0.018); ctx.lineCap = 'round';
      for (const s of [-1, 1]) {
        ctx.beginPath(); ctx.moveTo(L * 0.46, Hh * 0.1);
        ctx.quadraticCurveTo(L * 0.62, Hh * (0.1 + s * 0.3), L * 0.58, Hh * (0.1 + s * 0.62));
        ctx.stroke();
      }
    }
  }
  ctx.restore();
}

// The angler on the pier. bend 0..1 pulls the rod tip toward the fish;
// returns the rod tip position so the line can be drawn to it.
export function drawAngler(ctx, t, bend = 0, casting = 0) {
  const x = 238, deck = SURFACE - 34;
  const bob = Math.sin(t * 1.8) * 1.6;
  const hipY = deck - 62 + bob, shoulderY = deck - 112 + bob;
  ctx.lineCap = 'round';
  // Legs and boots.
  ctx.strokeStyle = '#33414e'; ctx.lineWidth = 13;
  ctx.beginPath(); ctx.moveTo(x, hipY); ctx.lineTo(x - 12, deck - 4); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x + 4, hipY); ctx.lineTo(x + 22, deck - 4); ctx.stroke();
  ctx.fillStyle = '#241a12';
  ctx.fillRect(x - 24, deck - 7, 24, 7); ctx.fillRect(x + 12, deck - 7, 26, 7);
  // Coat.
  ctx.fillStyle = '#7a4a35';
  ctx.beginPath();
  ctx.moveTo(x - 17, hipY + 16);
  ctx.quadraticCurveTo(x - 20, shoulderY + 6, x - 8, shoulderY - 4);
  ctx.lineTo(x + 16, shoulderY - 2);
  ctx.quadraticCurveTo(x + 24, hipY - 6, x + 20, hipY + 16);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#96603f'; ctx.fillRect(x - 17, hipY + 8, 38, 6);
  // Scarf, fluttering.
  ctx.strokeStyle = '#c9a24b'; ctx.lineWidth = 8;
  ctx.beginPath(); ctx.moveTo(x + 2, shoulderY + 2);
  ctx.quadraticCurveTo(x - 26, shoulderY + 10 + Math.sin(t * 5) * 4, x - 40, shoulderY + 26 + Math.sin(t * 5 + 1) * 6);
  ctx.stroke();
  // Head and wide hat.
  ctx.fillStyle = '#e0aa7e';
  ctx.beginPath(); ctx.arc(x + 4, shoulderY - 18, 14, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#54402a';
  ctx.beginPath(); ctx.ellipse(x + 4, shoulderY - 28, 27, 7, -0.06, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(x + 2, shoulderY - 36, 15, 10, 0, Math.PI, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#c9a24b'; ctx.fillRect(x - 13, shoulderY - 33, 30, 4);
  // Arms to the rod grip; casting swings them back.
  const swing = casting * -46;
  const gripX = x + 44 + swing, gripY = shoulderY + 22 + casting * -26;
  ctx.strokeStyle = '#7a4a35'; ctx.lineWidth = 11;
  ctx.beginPath(); ctx.moveTo(x + 12, shoulderY + 8); ctx.lineTo(gripX - 6, gripY + 8); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x + 10, shoulderY + 14); ctx.lineTo(gripX + 16, gripY - 2); ctx.stroke();
  ctx.fillStyle = '#e0aa7e';
  ctx.beginPath(); ctx.arc(gripX, gripY + 4, 6, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(gripX + 18, gripY - 4, 6, 0, Math.PI * 2); ctx.fill();
  // Rod: a quadratic curve whose tip bends toward the water under load.
  const tipX = gripX + 168 - bend * 58 + swing * 1.5;
  const tipY = gripY - 118 + bend * 86 + casting * -34;
  const ctrlX = gripX + 96, ctrlY = gripY - 96 + bend * 10 + casting * -20;
  ctx.strokeStyle = '#3a2a1c'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(gripX - 14, gripY + 10); ctx.lineTo(gripX + 22, gripY - 8); ctx.stroke();
  ctx.strokeStyle = '#8a6238'; ctx.lineWidth = 4.2;
  ctx.beginPath(); ctx.moveTo(gripX + 16, gripY - 6);
  ctx.quadraticCurveTo(ctrlX, ctrlY, tipX, tipY); ctx.stroke();
  // Reel.
  ctx.fillStyle = '#c9a24b';
  ctx.beginPath(); ctx.arc(gripX + 12, gripY + 8, 8, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#54402a';
  ctx.beginPath(); ctx.arc(gripX + 12, gripY + 8, 3.4, 0, Math.PI * 2); ctx.fill();
  // Rod guides.
  ctx.strokeStyle = 'rgba(220,200,160,0.9)'; ctx.lineWidth = 1.6;
  for (const f of [0.35, 0.6, 0.85, 1]) {
    const gx = (1 - f) * (1 - f) * (gripX + 16) + 2 * (1 - f) * f * ctrlX + f * f * tipX;
    const gy = (1 - f) * (1 - f) * (gripY - 6) + 2 * (1 - f) * f * ctrlY + f * f * tipY;
    ctx.beginPath(); ctx.arc(gx, gy + 3, 3, 0, Math.PI * 2); ctx.stroke();
  }
  return { x: tipX, y: tipY };
}
