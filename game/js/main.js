// Mothlight Cove — a complete dawn-to-dusk fishing day.
// Cast by charging, read the bobber's nibbles, hook on the dive, then reel
// against surges while keeping line tension inside the safe band. Sell the
// creel at the tackle shop, upgrade rod and bait, and fill the species log
// before last light. Three spots and the moving sun change what bites.

import { SPOTS, BAITS, RODS, SPECIES, DAY_START, DAY_END, CAST_MINUTES, clockLabel, phaseLabel } from './data.js';
import { W, H, SURFACE, drawBackdrop, drawFish, drawAngler, roundRect, seeded } from './art.js';
import { ensureAudio, toggleMute, isMuted, sfx } from './audio.js';

const canvas = document.getElementById('lake');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');

// Seeded randomness when a screenshot is staged; lively randomness in play.
let rand = Math.random;
if (params.get('seed')) {
  let s = Number(params.get('seed')) >>> 0 || 1;
  rand = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}
const rr = (a, b) => a + rand() * (b - a);

// ---------------------------------------------------------------- state
const G = {
  mode: 'title',            // title | aim | charging | flying | waiting | reeling | caught | dayEnd
  overlay: null,            // shop | log | help
  paused: false,
  t: 0, minutes: DAY_START, casts: 0,
  spotIndex: 1, baitIndex: 0, rodIndex: 0,
  baitStock: BAITS.map((b) => b.stock),
  rodsOwned: [true, false, false],
  coins: 20, creel: [], caughtTotal: 0, soldTotal: 0, bestCatch: null,
  log: {},                  // speciesId -> {count, bestKg}
  power: 0, powerDir: 1, perfectCast: false,
  bobber: null,             // {x, y, vx, vy, landed}
  waitTimer: 0, biteAt: 0, nibbleAt: [], nibbleIndex: 0,
  biting: false, biteTimer: 0, target: null, // {species, kg, value, x, y, dir}
  tension: 0, distance: 100, surgePhase: 'calm', surgeTimer: 2.4, perfectTime: 0,
  lastCatch: null, message: '', messageTimer: 0,
  ripples: [], particles: [], ambient: [],
  hold: false, shake: 0, birdTimer: 4,
};
let buttons = [];

function spot() { return SPOTS[G.spotIndex]; }
function bait() { return BAITS[G.baitIndex]; }
function rod() { return RODS[G.rodIndex]; }
function creelValue() { return G.creel.reduce((sum, f) => sum + f.value, 0); }
function dayWorth() { return G.coins + creelValue(); }
function say(text, seconds = 3.2) { G.message = text; G.messageTimer = seconds; }

function spawnAmbient() {
  G.ambient = [];
  for (let i = 0; i < 8; i++) {
    const sp = SPECIES[Math.floor(rand() * 6)];
    G.ambient.push({
      sp, x: rr(420, 1220), y: rr(SURFACE + 70, H - 90),
      dir: rand() < 0.5 ? 1 : -1, size: rr(46, 96), speed: rr(9, 26),
    });
  }
}

function newDay() {
  G.mode = 'aim'; G.overlay = null; G.paused = false;
  G.minutes = DAY_START; G.casts = 0; G.spotIndex = 1; G.baitIndex = 0;
  G.rodIndex = 0; G.baitStock = BAITS.map((b) => b.stock);
  G.rodsOwned = [true, false, false];
  G.coins = 20; G.creel = []; G.caughtTotal = 0; G.soldTotal = 0;
  G.bestCatch = null; G.log = {}; G.bobber = null; G.target = null;
  G.biting = false; G.tension = 0;
  spawnAmbient();
  say('First light on Mothlight Cove. Hold SPACE to charge your cast.', 4.5);
}

// ---------------------------------------------------------------- fish choice
function chooseFish(landingX) {
  const depthFrac = Math.max(0, Math.min(1, (landingX - 430) / 780));
  const dusk = G.minutes >= 17.5 * 60;
  let total = 0;
  const weights = SPECIES.map((sp) => {
    let w = sp.spots[G.spotIndex] * 10;
    if (w <= 0) return 0;
    if (sp.duskOnly && !dusk) return 0;
    if (sp.duskOnly && bait().id !== 'moth') w *= 0.12;
    const depthMatch = 1 - Math.abs(sp.depth - (0.2 + depthFrac * 0.75));
    w *= 0.35 + depthMatch;
    if (sp.rarity >= 3) w *= 1 + bait().rare;
    if (bait().big && sp.kg[1] > 2) w *= bait().big;
    if (G.perfectCast && sp.rarity >= 3) w *= 1.7;
    if (dusk && sp.rarity >= 3) w *= 1.5;
    total += w;
    return w;
  });
  let pick = rand() * total, species = SPECIES[0];
  for (let i = 0; i < SPECIES.length; i++) {
    pick -= weights[i];
    if (pick <= 0) { species = SPECIES[i]; break; }
  }
  const sizeF = Math.pow(rand(), 1.6); // small fish are common, giants are not
  let kg = species.kg[0] + (species.kg[1] - species.kg[0]) * sizeF;
  kg *= spot().sizeBias * (bait().big ? 1.12 : 1);
  kg = Math.round(kg * 100) / 100;
  const value = Math.max(2, Math.round(kg * species.valuePerKg * 0.45 * (1 + species.rarity * 0.07)));
  return { species, kg, value, lengthCm: Math.round(14 + kg * 11 + species.rarity * 2) };
}

// ---------------------------------------------------------------- casting
function beginCharge() {
  if (G.mode !== 'aim' || G.overlay || G.paused) return;
  if (G.minutes >= DAY_END) { endDay(); return; }
  ensureAudio();
  G.mode = 'charging'; G.power = 0; G.powerDir = 1;
  sfx.castCharge();
}

function releaseCast() {
  if (G.mode !== 'charging') return;
  G.perfectCast = G.power >= 66 && G.power <= 88;
  const landingX = Math.min(1215, 430 + (G.power / 100) * 640 * rod().cast);
  G.bobber = { x: 430, y: SURFACE - 150, tx: landingX, t: 0, landed: false };
  G.mode = 'flying';
  G.casts++;
  G.minutes = Math.min(DAY_END, G.minutes + CAST_MINUTES);
  if (bait().stock !== Infinity) {
    G.baitStock[G.baitIndex] = Math.max(0, G.baitStock[G.baitIndex] - 1);
  }
  sfx.castThrow();
  say(G.perfectCast ? 'Perfect cast — right over the deep seam!' : `Cast away at ${spot().name}. Watch the bobber…`, 2.6);
}

function landBobber() {
  const b = G.bobber;
  b.landed = true; b.y = SURFACE;
  G.mode = 'waiting';
  G.target = { ...chooseFish(b.x), x: b.x + rr(120, 220), y: SURFACE + 90 + rand() * 190, dir: -1 };
  const base = rr(2.6, 5.2) / spot().biteSpeed / (G.perfectCast ? 1.35 : 1);
  G.biteAt = base; G.waitTimer = 0; G.nibbleIndex = 0;
  G.nibbleAt = [base * rr(0.3, 0.45), base * rr(0.6, 0.8)];
  G.biting = false;
  addRipple(b.x, SURFACE, 1);
  splash(b.x, SURFACE, 16);
  sfx.splash(false);
}

function addRipple(x, y, scale = 1) {
  G.ripples.push({ x, y, r: 6, scale, alpha: 0.75 });
}
function splash(x, y, n, color = 'rgba(230,248,248,') {
  for (let i = 0; i < n; i++) {
    G.particles.push({
      x, y, vx: rr(-70, 70), vy: rr(-190, -40), life: rr(0.35, 0.8), max: 0.8,
      r: rr(1.6, 3.6), color,
    });
  }
}

function scareFish(reason) {
  G.mode = 'aim'; G.bobber = null; G.target = null; G.biting = false;
  say(reason, 3.4);
  if (G.minutes >= DAY_END) setTimeout(() => { if (G.mode === 'aim') endDay(); }, 900);
}

function pressAction() {
  ensureAudio();
  if (G.overlay || G.paused) return;
  if (G.mode === 'title') { newDay(); return; }
  if (G.mode === 'aim') beginCharge();
  else if (G.mode === 'waiting') {
    if (G.biting) hookFish();
    else { sfx.escape(); scareFish('Too soon! The shadow veers away. Wait for the bobber to dive.'); }
  } else if (G.mode === 'caught') keepCatch();
  else if (G.mode === 'dayEnd') newDay();
}

function hookFish() {
  G.mode = 'reeling'; G.biting = false;
  G.tension = 34; G.distance = 100;
  G.surgePhase = 'calm'; G.surgeTimer = rr(2.0, 3.2); G.perfectTime = 0;
  splash(G.bobber.x, SURFACE, 26);
  addRipple(G.bobber.x, SURFACE, 2.2);
  G.shake = 5;
  sfx.hook(); sfx.splash(true);
  say(`Hooked! A ${G.target.species.name} — hold to reel, ease off when it surges!`, 3);
}

function landCatch() {
  const f = G.target;
  const stars = G.perfectTime > 2.4 ? 3 : G.perfectTime > 1.1 ? 2 : 1;
  G.lastCatch = { ...f, stars };
  G.creel.push(G.lastCatch);
  G.caughtTotal++;
  const entry = G.log[f.species.id] || { count: 0, bestKg: 0 };
  entry.count++; entry.bestKg = Math.max(entry.bestKg, f.kg);
  G.log[f.species.id] = entry;
  if (!G.bestCatch || f.value > G.bestCatch.value) G.bestCatch = G.lastCatch;
  G.mode = 'caught';
  splash(400, SURFACE, 42);
  addRipple(400, SURFACE, 3);
  sfx.catchFanfare(f.species.rarity);
  G.bobber = null;
}

function keepCatch() {
  G.target = null; G.lastCatch = null;
  if (G.minutes >= DAY_END) { endDay(); return; }
  G.mode = 'aim';
  say('Into the creel. Cast again, or press B to sell and shop.', 3);
}

function endDay() {
  G.mode = 'dayEnd'; G.overlay = null; G.bobber = null; G.target = null;
  sfx.catchFanfare(3);
}

function dayGrade() {
  const worth = dayWorth(), species = Object.keys(G.log).length;
  if (worth >= 260 && species >= 6) return ['S', 'Legend of Mothlight Cove'];
  if (worth >= 190) return ['A', 'A fine day on the water'];
  if (worth >= 125) return ['B', 'The creel tells a good story'];
  if (worth >= 70) return ['C', 'Supper, and a little besides'];
  return ['D', 'The fish mostly won today'];
}

// ---------------------------------------------------------------- shop
function sellCreel() {
  if (!G.creel.length) { sfx.denied(); say('The creel is empty — nothing to sell yet.'); return; }
  const gained = creelValue();
  G.coins += gained; G.soldTotal += gained; G.creel = [];
  sfx.coin();
  say(`Sold the creel for ${gained} coins.`, 3);
}
function buyBait(i) {
  const b = BAITS[i];
  if (b.price === 0) { G.baitIndex = i; sfx.page(); return; }
  if (G.coins < b.price) { sfx.denied(); say(`Not enough coins for ${b.name}. Sell fish first.`); return; }
  G.coins -= b.price;
  G.baitStock[i] += b.id === 'moth' ? 3 : 2;
  G.baitIndex = i;
  sfx.buy();
  say(`Bought ${b.name}. It is tied on and ready.`, 3);
}
function buyRod(i) {
  const r = RODS[i];
  if (G.rodsOwned[i]) { G.rodIndex = i; sfx.page(); say(`Now fishing with the ${r.name}.`); return; }
  if (G.coins < r.price) { sfx.denied(); say(`The ${r.name} costs ${r.price} coins. Keep fishing!`); return; }
  G.coins -= r.price; G.rodsOwned[i] = true; G.rodIndex = i;
  sfx.buy();
  say(`The ${r.name} is yours. Farther casts, wider safe band.`, 3.4);
}
function cycleBait() {
  for (let step = 1; step <= BAITS.length; step++) {
    const i = (G.baitIndex + step) % BAITS.length;
    if (G.baitStock[i] > 0) { G.baitIndex = i; sfx.page(); say(`Bait: ${BAITS[i].name}.`); return; }
  }
}

// ---------------------------------------------------------------- update
function update(dt) {
  G.t += dt;
  if (G.messageTimer > 0) G.messageTimer -= dt;
  G.shake = Math.max(0, G.shake - dt * 14);
  for (const a of G.ambient) {
    a.x += a.dir * a.speed * dt;
    if (a.x > 1260) a.dir = -1;
    if (a.x < 370) a.dir = 1;
    a.y += Math.sin(G.t * 1.3 + a.size) * 6 * dt;
  }
  for (const r of G.ripples) { r.r += dt * 46 * r.scale; r.alpha -= dt * 0.55; }
  G.ripples = G.ripples.filter((r) => r.alpha > 0);
  for (const p of G.particles) {
    p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 520 * dt;
  }
  G.particles = G.particles.filter((p) => p.life > 0);
  G.birdTimer -= dt;
  if (G.birdTimer < 0) { G.birdTimer = rr(5, 12); if (G.minutes < 1080) sfx.bird(); }

  if (SHOT || G.paused || G.overlay) return;

  if (G.mode === 'charging') {
    G.power += G.powerDir * dt * 92;
    if (G.power >= 100) { G.power = 100; G.powerDir = -1; }
    if (G.power <= 0) { G.power = 0; G.powerDir = 1; }
  } else if (G.mode === 'flying' && G.bobber) {
    const b = G.bobber;
    b.t += dt / 0.85;
    b.x = 430 + (b.tx - 430) * Math.min(1, b.t);
    b.y = (SURFACE - 150) + (SURFACE - (SURFACE - 150)) * b.t - Math.sin(Math.min(1, b.t) * Math.PI) * 130;
    if (b.t >= 1) landBobber();
  } else if (G.mode === 'waiting' && G.target) {
    const b = G.bobber, f = G.target;
    // The shadow circles in toward the bobber.
    const approach = G.biting ? 0 : Math.min(1, G.waitTimer / G.biteAt);
    f.x += ((b.x + 26) - f.x) * dt * (0.35 + approach);
    f.y += ((SURFACE + 58) - f.y) * dt * 0.8;
    f.dir = f.x > b.x ? -1 : 1;
    if (!G.biting) {
      G.waitTimer += dt;
      if (G.nibbleIndex < G.nibbleAt.length && G.waitTimer >= G.nibbleAt[G.nibbleIndex]) {
        G.nibbleIndex++;
        b.dip = 7; addRipple(b.x, SURFACE, 0.8); sfx.nibble();
        say('A nibble… not yet. Wait for the dive.', 1.6);
      }
      if (G.waitTimer >= G.biteAt) {
        G.biting = true;
        G.biteTimer = G.target.species.rarity >= 4 ? 0.82 : 0.98;
        b.dip = 26; addRipple(b.x, SURFACE, 1.8); splash(b.x, SURFACE, 12);
        sfx.bite();
      }
    } else {
      G.biteTimer -= dt;
      if (G.biteTimer <= 0) {
        sfx.escape();
        scareFish('It spat the hook! Press SPACE the instant the bobber dives.');
      }
    }
    if (b.dip) b.dip = Math.max(0, b.dip - dt * 26);
  } else if (G.mode === 'reeling' && G.target) {
    updateReel(dt);
  }
}

function updateReel(dt) {
  const f = G.target, sp = f.species;
  const safeHalf = rod().safe / 2, safeLo = 55 - safeHalf, safeHi = 55 + safeHalf;
  const inBand = G.tension >= safeLo && G.tension <= safeHi;

  // Surge cycle: calm -> telegraph (fish flashes) -> surge -> calm.
  G.surgeTimer -= dt;
  if (G.surgePhase === 'calm' && G.surgeTimer <= 0) {
    G.surgePhase = 'telegraph'; G.surgeTimer = 0.62;
  } else if (G.surgePhase === 'telegraph' && G.surgeTimer <= 0) {
    G.surgePhase = 'surge'; G.surgeTimer = rr(0.75, 1.05);
    splash(f.x, SURFACE, 14); sfx.splash(false);
  } else if (G.surgePhase === 'surge' && G.surgeTimer <= 0) {
    G.surgePhase = 'calm'; G.surgeTimer = rr(1.7, 2.9) / sp.speed;
  }

  if (G.hold) {
    G.tension += dt * (30 + sp.strength * 13);
    if (G.surgePhase === 'surge') G.tension += dt * 46 * sp.strength;
    if (Math.random() < dt * 9) sfx.reelClick();
  } else {
    G.tension -= dt * 58;
    if (G.surgePhase === 'surge') G.tension += dt * 12;
  }
  G.tension = Math.max(0, G.tension);
  if (G.tension > 88 && Math.random() < dt * 3) sfx.strain();
  if (inBand && G.hold) G.perfectTime += dt;

  if (G.tension >= 100) {
    sfx.snap(); G.shake = 9;
    scareFish(`SNAP! The line parted — the ${sp.name} is gone. Ease off in a surge.`);
    return;
  }
  if (G.hold && G.tension < 94) {
    G.distance -= dt * (6.5 + rod().reel * 5.2) * (inBand ? 1.4 : 0.72) / (0.7 + sp.strength * 0.42);
  } else if (!G.hold) {
    G.distance += dt * (G.surgePhase === 'surge' ? 9 : 3.6) * sp.strength;
  }
  if (G.distance >= 114) {
    sfx.escape();
    scareFish(`It ran too far and shook free. Keep some pressure on the line.`);
    return;
  }
  // Fish position follows distance: far right when fresh, at the pier when beaten.
  const farX = G.bobber ? G.bobber.x : 900;
  f.x = 392 + (farX - 392) * Math.max(0, G.distance / 100);
  f.y = SURFACE + 64 + Math.sin(G.t * 3.1) * 20 + (G.distance / 100) * 90;
  f.dir = -1;
  if (G.distance <= 2.5) landCatch();
}

// ---------------------------------------------------------------- drawing helpers
function panel(x, y, w, h, fill = 'rgba(10,32,44,0.88)') {
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 5;
  ctx.fillStyle = fill; roundRect(ctx, x, y, w, h, 14); ctx.fill();
  ctx.restore();
  ctx.strokeStyle = 'rgba(232,221,196,0.4)'; ctx.lineWidth = 1.4;
  roundRect(ctx, x, y, w, h, 14); ctx.stroke();
}
function text(str, x, y, { size = 17, color = '#f2e8d2', align = 'left', weight = 'normal', font = 'Georgia, serif', alpha = 1 } = {}) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
  ctx.restore();
}
function button(x, y, w, h, label, action, { active = false, size = 16 } = {}) {
  buttons.push({ x, y, w, h, action });
  ctx.fillStyle = active ? 'rgba(201,162,75,0.92)' : 'rgba(24,58,74,0.92)';
  roundRect(ctx, x, y, w, h, 9); ctx.fill();
  ctx.strokeStyle = active ? '#ffe9b0' : 'rgba(232,221,196,0.45)'; ctx.lineWidth = 1.3;
  roundRect(ctx, x, y, w, h, 9); ctx.stroke();
  text(label, x + w / 2, y + h / 2 + 1, { size, align: 'center', color: active ? '#2c2110' : '#f2e8d2', weight: 'bold' });
}
function stars(n, x, y, size = 15) {
  for (let i = 0; i < 5; i++) {
    text(i < n ? '★' : '☆', x + i * (size + 3), y, { size, color: i < n ? '#ffd98f' : 'rgba(240,230,205,0.4)' });
  }
}

function drawHud() {
  panel(14, 12, 1252, 58, 'rgba(8,28,40,0.82)');
  text('MOTHLIGHT COVE', 32, 41, { size: 19, weight: 'bold', color: '#ffd98f' });
  // Clock with a little sun arc.
  text(`${clockLabel(G.minutes)}`, 252, 34, { size: 22, weight: 'bold' });
  text(phaseLabel(G.minutes), 252, 56, { size: 13, color: '#bcd6d2' });
  const arcX = 368, arcY = 52;
  ctx.strokeStyle = 'rgba(232,221,196,0.4)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(arcX, arcY, 24, Math.PI, Math.PI * 2); ctx.stroke();
  const dayF = Math.max(0, Math.min(1, (G.minutes - DAY_START) / (DAY_END - DAY_START)));
  const sx = arcX + Math.cos(Math.PI + dayF * Math.PI) * 24;
  const sy = arcY + Math.sin(Math.PI + dayF * Math.PI) * 24;
  ctx.fillStyle = '#ffd98f'; ctx.beginPath(); ctx.arc(sx, sy, 5, 0, Math.PI * 2); ctx.fill();
  // Spot tabs.
  SPOTS.forEach((s, i) => {
    button(424 + i * 158, 22, 148, 38, `${s.key} · ${s.name}`, () => {
      if (G.mode === 'aim' || G.mode === 'title') { G.spotIndex = i; sfx.page(); say(`${s.name} — ${s.blurb}`); }
      else say('Finish this cast before moving spots.');
    }, { active: G.spotIndex === i, size: 14.5 });
  });
  text(`🪙 ${G.coins}`, 918, 34, { size: 19, weight: 'bold', color: '#ffd98f' });
  text(`Day worth ${dayWorth()}c`, 918, 56, { size: 13.5, color: '#bcd6d2' });
  text(`🎣 Caught ${G.caughtTotal}`, 1052, 34, { size: 18, weight: 'bold' });
  text(`Creel ${G.creel.length} fish · ${creelValue()}c`, 1052, 56, { size: 13.5, color: '#bcd6d2' });
  // Bait + rod line under the bar, left.
  const stock = bait().stock === Infinity ? '∞' : G.baitStock[G.baitIndex];
  panel(14, 78, 430, 34, 'rgba(8,28,40,0.66)');
  text(`Bait: ${bait().name} ×${stock}  (Q)    Rod: ${rod().name}`, 28, 96, { size: 14.5 });
  // Creel mini-log, right: the day's worth at a glance.
  if (G.creel.length || G.caughtTotal) {
    const rows = Math.min(4, G.creel.length);
    panel(962, 78, 304, 44 + rows * 24, 'rgba(8,28,40,0.72)');
    text(`CREEL LOG — worth ${creelValue()}c`, 978, 98, { size: 14, weight: 'bold', color: '#ffd98f' });
    G.creel.slice(-4).forEach((f, i) => {
      text(`${f.species.name}  ${f.kg.toFixed(2)} kg`, 978, 124 + i * 24, { size: 14 });
      text(`${f.value}c`, 1250, 124 + i * 24, { size: 14, align: 'right', color: '#ffd98f' });
    });
    if (!G.creel.length) text('Sold! Coins in pocket.', 978, 124, { size: 14, color: '#bcd6d2' });
  }
}

function drawPrompt() {
  let prompt = '';
  if (G.mode === 'aim') prompt = 'Hold SPACE / mouse to charge the cast — release in the gold zone for a perfect cast · 1–3 spots · Q bait · B shop · L log';
  else if (G.mode === 'charging') prompt = 'Release to cast! Gold zone = perfect cast over the deep seam.';
  else if (G.mode === 'flying') prompt = 'Away it goes…';
  else if (G.mode === 'waiting') prompt = G.biting ? 'IT DIVES — PRESS SPACE NOW!' : 'Wait… nibbles are not bites. Press only when the bobber dives.';
  else if (G.mode === 'reeling') prompt = G.surgePhase === 'telegraph' ? 'It gathers itself — a surge is coming, ease off!'
    : G.surgePhase === 'surge' ? 'SURGE! Let go or the line will snap!'
    : 'Hold SPACE to reel · keep tension in the green band · release to let it run';
  else if (G.mode === 'caught') prompt = 'SPACE / click — into the creel';
  if (!prompt) return;
  panel(190, H - 52, 900, 38, G.biting ? 'rgba(122,52,24,0.92)' : 'rgba(8,28,40,0.8)');
  text(prompt, W / 2, H - 32, { size: 16.5, align: 'center', weight: G.biting ? 'bold' : 'normal', color: G.biting ? '#ffe2b0' : '#f2e8d2' });
}

function drawLineAndBobber(rodTip) {
  const b = G.bobber;
  if (!b) return;
  let endX = b.x, endY = b.y;
  if (G.mode === 'reeling' && G.target) { endX = G.target.x + 30; endY = G.target.y - 6; }
  if (G.mode === 'waiting') endY = SURFACE + (b.dip || 0);
  const sag = G.mode === 'reeling' ? Math.max(2, 46 - G.tension * 0.44) : 34;
  ctx.strokeStyle = G.mode === 'reeling' && G.tension > 86 ? 'rgba(255,120,90,0.95)' : 'rgba(245,240,220,0.85)';
  ctx.lineWidth = G.mode === 'reeling' ? 2.2 : 1.6;
  ctx.beginPath();
  ctx.moveTo(rodTip.x, rodTip.y);
  ctx.quadraticCurveTo((rodTip.x + endX) / 2, Math.max(rodTip.y, endY) + sag, endX, endY);
  ctx.stroke();
  if (G.mode !== 'reeling') {
    // Bobber: red top, white belly, glow when a moth is tied on.
    if (bait().id === 'moth' && b.landed) {
      const glow = ctx.createRadialGradient(b.x, SURFACE + 16, 2, b.x, SURFACE + 16, 54);
      glow.addColorStop(0, 'rgba(190,255,220,0.5)'); glow.addColorStop(1, 'rgba(190,255,220,0)');
      ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(b.x, SURFACE + 16, 54, 0, Math.PI * 2); ctx.fill();
    }
    const bobY = (G.mode === 'waiting' ? SURFACE + (b.dip || 0) : b.y) + Math.sin(G.t * 3.2) * 2;
    ctx.fillStyle = '#e8e2d2';
    ctx.beginPath(); ctx.arc(b.x, bobY, 9, 0, Math.PI); ctx.fill();
    ctx.fillStyle = '#c9402e';
    ctx.beginPath(); ctx.arc(b.x, bobY, 9, Math.PI, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(20,30,30,0.5)'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.arc(b.x, bobY, 9, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#c9402e'; ctx.fillRect(b.x - 1.6, bobY - 17, 3.2, 9);
    if (G.biting) {
      const pulse = 1 + Math.sin(G.t * 18) * 0.14;
      ctx.save(); ctx.translate(b.x, bobY - 52); ctx.scale(pulse, pulse);
      ctx.fillStyle = '#ffd23e'; roundRect(ctx, -17, -24, 34, 42, 9); ctx.fill();
      ctx.strokeStyle = '#7a4a12'; ctx.lineWidth = 2.4; roundRect(ctx, -17, -24, 34, 42, 9); ctx.stroke();
      text('!', 0, -2, { size: 34, align: 'center', weight: 'bold', color: '#7a2c10' });
      ctx.restore();
    }
  }
}

function drawPowerMeter() {
  if (G.mode !== 'charging') return;
  const x = 440, y = H - 118, w = 400, h = 26;
  panel(x - 14, y - 34, w + 28, 76, 'rgba(8,28,40,0.85)');
  text('CAST POWER', x, y - 16, { size: 14, weight: 'bold', color: '#ffd98f' });
  text(`${Math.round(G.power)}%`, x + w, y - 16, { size: 14, align: 'right' });
  ctx.fillStyle = 'rgba(255,255,255,0.14)'; roundRect(ctx, x, y, w, h, 8); ctx.fill();
  ctx.fillStyle = 'rgba(255,210,62,0.5)';
  ctx.fillRect(x + w * 0.66, y, w * 0.22, h);
  const grad = ctx.createLinearGradient(x, 0, x + w, 0);
  grad.addColorStop(0, '#57b8a2'); grad.addColorStop(0.66, '#ffd23e'); grad.addColorStop(1, '#e05b3a');
  ctx.fillStyle = grad; roundRect(ctx, x, y, w * G.power / 100, h, 8); ctx.fill();
  text('gold = perfect cast', x + w * 0.77, y + h + 14, { size: 12.5, align: 'center', color: '#ffd98f' });
  // Landing marker on the water.
  const lx = Math.min(1215, 430 + (G.power / 100) * 640 * rod().cast);
  ctx.strokeStyle = 'rgba(255,217,143,0.9)'; ctx.lineWidth = 2;
  ctx.setLineDash([5, 5]);
  ctx.beginPath(); ctx.ellipse(lx, SURFACE + 4, 30, 8, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.setLineDash([]);
}

function drawReelMeters() {
  if (G.mode !== 'reeling' || !G.target) return;
  const x = 440, y = 128, w = 400;
  panel(x - 16, y - 16, w + 32, 118, 'rgba(8,28,40,0.86)');
  const sp = G.target.species;
  text(`🎣 ${sp.name} on the line!`, x, y + 4, { size: 18, weight: 'bold', color: '#ffd98f' });
  stars(sp.rarity, x + w - 96, y + 4, 15);
  // Tension bar with the rod's safe band.
  const ty = y + 26, th = 20;
  const safeHalf = rod().safe / 2;
  ctx.fillStyle = 'rgba(255,255,255,0.14)'; roundRect(ctx, x, ty, w, th, 7); ctx.fill();
  ctx.fillStyle = 'rgba(87,184,120,0.75)';
  ctx.fillRect(x + w * (55 - safeHalf) / 100, ty, w * rod().safe / 100, th);
  ctx.fillStyle = 'rgba(224,91,58,0.8)';
  ctx.fillRect(x + w * 0.88, ty, w * 0.12, th);
  const tGrad = ctx.createLinearGradient(x, 0, x + w, 0);
  tGrad.addColorStop(0, '#57b8a2'); tGrad.addColorStop(0.7, '#ffd23e'); tGrad.addColorStop(1, '#e05b3a');
  ctx.fillStyle = tGrad; roundRect(ctx, x, ty, w * Math.min(100, G.tension) / 100, th, 7); ctx.fill();
  text('LINE TENSION', x, ty + th + 13, { size: 12.5, color: '#bcd6d2' });
  text(G.tension > 88 ? '⚠ ABOUT TO SNAP!' : G.surgePhase === 'surge' ? 'SURGE — EASE OFF!' : 'green = safe band',
    x + w, ty + th + 13, { size: 12.5, align: 'right', color: G.tension > 88 || G.surgePhase === 'surge' ? '#ff9d7a' : '#bcd6d2', weight: 'bold' });
  // Distance-to-pier progress.
  const dy = ty + th + 26;
  ctx.fillStyle = 'rgba(255,255,255,0.14)'; roundRect(ctx, x, dy, w, 13, 6); ctx.fill();
  ctx.fillStyle = '#7fc4d8';
  roundRect(ctx, x, dy, w * Math.max(0, 1 - G.distance / 100), 13, 6); ctx.fill();
  text('🐟 → pier', x, dy + 24, { size: 12.5, color: '#bcd6d2' });
  text(`${Math.max(0, Math.round(G.distance))} m of line out`, x + w, dy + 24, { size: 12.5, align: 'right', color: '#bcd6d2' });
}

function drawTitle() {
  panel(356, 108, 568, 452, 'rgba(8,28,40,0.78)');
  text('MOTHLIGHT COVE', W / 2, 168, { size: 52, align: 'center', weight: 'bold', color: '#ffd98f' });
  text('one dawn-to-dusk fishing day', W / 2, 208, { size: 20, align: 'center', color: '#cfe4dc', font: 'italic Georgia, serif' });
  const lines = [
    'Hold SPACE to charge a cast, release in the gold.',
    'Nibbles tease — press SPACE only when the bobber dives.',
    'Reel with held SPACE, ease off through surges,',
    'and keep the line tension inside the green band.',
    '',
    'Three spots, a moving sun, nine fish to log,',
    'a tackle shop that buys your creel — and something',
    'glowing that rises in Kelp Hollow at dusk…',
  ];
  lines.forEach((line, i) => text(line, W / 2, 252 + i * 27, { size: 17.5, align: 'center' }));
  button(W / 2 - 130, 478, 260, 50, '🎣  Start the day', () => { ensureAudio(); newDay(); }, { active: true, size: 20 });
  text('B shop · L species log · H help · M mute · P pause', W / 2, 546, { size: 14, align: 'center', color: '#bcd6d2' });
}

function drawCatchCard() {
  if (G.mode !== 'caught' || !G.lastCatch) return;
  const f = G.lastCatch, sp = f.species;
  panel(390, 132, 500, 392, 'rgba(8,28,40,0.92)');
  text('CAUGHT!', W / 2, 172, { size: 30, align: 'center', weight: 'bold', color: '#ffd98f' });
  const size = 120 + Math.min(150, f.kg * 26);
  drawFish(ctx, sp, W / 2, 262, size, 1, G.t, { thrash: 0.25 });
  text(sp.name, W / 2, 352, { size: 30, align: 'center', weight: 'bold' });
  stars(sp.rarity, W / 2 - 44, 386, 17);
  text(`${f.kg.toFixed(2)} kg · ${f.lengthCm} cm · worth ${f.value} coins`, W / 2, 420, { size: 18, align: 'center', color: '#cfe4dc' });
  text(`Catch #${G.caughtTotal} today · creel now ${G.creel.length} fish (${creelValue()}c) · day worth ${dayWorth()}c`,
    W / 2, 450, { size: 15, align: 'center', color: '#ffd98f' });
  if (f.stars >= 2) text(`${'★'.repeat(f.stars)} clean fight — tension kept in the green`, W / 2, 476, { size: 14, align: 'center', color: '#9fe0c0' });
  button(W / 2 - 110, 486, 220, 40, 'Into the creel', () => keepCatch(), { active: true, size: 17 });
}

function drawShop() {
  panel(300, 92, 680, 536, 'rgba(8,28,40,0.94)');
  text('🪝  TACKLE SHOP & FISH BUYER', W / 2, 128, { size: 26, align: 'center', weight: 'bold', color: '#ffd98f' });
  text(`Coins ${G.coins} · creel ${G.creel.length} fish worth ${creelValue()}c · day worth ${dayWorth()}c`,
    W / 2, 158, { size: 16, align: 'center', color: '#cfe4dc' });
  button(360, 176, 560, 44, G.creel.length ? `Sell the whole creel  →  +${creelValue()} coins  (S)` : 'Creel empty — go catch something first',
    () => sellCreel(), { active: G.creel.length > 0, size: 17 });
  text('BAIT', 360, 246, { size: 15, weight: 'bold', color: '#ffd98f' });
  BAITS.forEach((b, i) => {
    const y = 260 + i * 58;
    const stock = b.stock === Infinity ? '∞' : G.baitStock[i];
    panel(360, y, 560, 54, G.baitIndex === i ? 'rgba(64,84,44,0.85)' : 'rgba(20,48,62,0.85)');
    text(`${b.name}  ×${stock}`, 380, y + 18, { size: 17, weight: 'bold' });
    text(b.blurb, 380, y + 39, { size: 13.5, color: '#bcd6d2' });
    button(782, y + 9, 118, 36, b.price === 0 ? (G.baitIndex === i ? 'Tied on' : 'Tie on') : `Buy ${b.price}c`,
      () => buyBait(i), { active: G.baitIndex === i, size: 15 });
  });
  text('RODS', 360, 446, { size: 15, weight: 'bold', color: '#ffd98f' });
  RODS.forEach((r, i) => {
    const y = 460 + i * 42;
    text(`${r.name}${G.rodIndex === i ? '  ✓ in hand' : ''}`, 380, y + 14, { size: 16, weight: 'bold' });
    text(r.blurb, 380, y + 33, { size: 12.5, color: '#bcd6d2' });
    button(782, y, 118, 34, G.rodsOwned[i] ? (G.rodIndex === i ? 'In hand' : 'Take it') : `Buy ${r.price}c`,
      () => buyRod(i), { active: G.rodIndex === i, size: 15 });
  });
  button(W / 2 - 90, 592, 180, 34, 'Back to the water (B)', () => { G.overlay = null; }, { size: 15 });
}

function drawLog() {
  panel(240, 92, 800, 536, 'rgba(8,28,40,0.94)');
  const found = Object.keys(G.log).length;
  text('📖  SPECIES LOG', W / 2, 128, { size: 26, align: 'center', weight: 'bold', color: '#ffd98f' });
  text(`${found} of ${SPECIES.length} species · ${G.caughtTotal} fish caught · day worth ${dayWorth()} coins`,
    W / 2, 158, { size: 16, align: 'center', color: '#cfe4dc' });
  SPECIES.forEach((sp, i) => {
    const col = i % 3, row = Math.floor(i / 3);
    const x = 272 + col * 256, y = 186 + row * 132;
    const entry = G.log[sp.id];
    panel(x, y, 240, 120, entry ? 'rgba(24,58,66,0.9)' : 'rgba(16,34,46,0.9)');
    if (entry) {
      drawFish(ctx, sp, x + 120, y + 42, 118, 1, G.t + i, {});
      text(sp.name, x + 120, y + 82, { size: 16, align: 'center', weight: 'bold' });
      text(`×${entry.count} · best ${entry.bestKg.toFixed(2)} kg`, x + 120, y + 103, { size: 13.5, align: 'center', color: '#ffd98f' });
    } else {
      drawFish(ctx, sp, x + 120, y + 42, 118, 1, G.t + i, { silhouette: true, alpha: 0.55 });
      text('? ? ?', x + 120, y + 82, { size: 16, align: 'center', color: '#8fa8a4' });
      text(sp.duskOnly ? 'rises at dusk…' : 'not yet caught', x + 120, y + 103, { size: 13.5, align: 'center', color: '#8fa8a4' });
    }
    stars(sp.rarity, x + 12, y + 16, 12);
  });
  button(W / 2 - 90, 592, 180, 34, 'Close log (L)', () => { G.overlay = null; }, { size: 15 });
}

function drawHelp() {
  panel(340, 104, 600, 500, 'rgba(8,28,40,0.94)');
  text('HOW TO FISH MOTHLIGHT COVE', W / 2, 142, { size: 24, align: 'center', weight: 'bold', color: '#ffd98f' });
  const lines = [
    ['Cast', 'Hold SPACE / mouse, release in the gold zone.'],
    ['Spots 1–3', 'Reed Shallows (easy) · Lantern Pier (deep) · Kelp Hollow (rare).'],
    ['Bite', 'Nibbles tease. Press SPACE only when the bobber dives and “!” shows.'],
    ['Reel', 'Hold to reel, release to let it run. Tension in the green band'],
    ['', 'reels fastest; a flashing fish is about to surge — ease off!'],
    ['Bait Q', 'Honey Crumb is free. Glow Moths lure rare fish; the Silver'],
    ['', 'Minnow Lure draws big predators. Buy more with B.'],
    ['Shop B', 'Sell your creel, buy bait and better rods (farther casts,'],
    ['', 'wider safe band). Sell before dusk to bank the day.'],
    ['Log L', 'Nine species. The glowing one rises in Kelp Hollow at dusk,'],
    ['', 'and it loves a Glow Moth…'],
    ['Day', '05:30–19:30. Every cast moves the sun. Grade at last light.'],
  ];
  lines.forEach(([k, v], i) => {
    text(k, 386, 188 + i * 30, { size: 16, weight: 'bold', color: '#ffd98f' });
    text(v, 500, 188 + i * 30, { size: 16 });
  });
  button(W / 2 - 90, 552, 180, 36, 'Back (H)', () => { G.overlay = null; }, { active: true, size: 16 });
}

function drawDayEnd() {
  const [grade, title] = dayGrade();
  panel(356, 96, 568, 508, 'rgba(8,28,40,0.92)');
  text('LAST LIGHT', W / 2, 140, { size: 34, align: 'center', weight: 'bold', color: '#ffd98f' });
  text(title, W / 2, 176, { size: 19, align: 'center', color: '#cfe4dc', font: 'italic Georgia, serif' });
  ctx.fillStyle = 'rgba(201,162,75,0.2)';
  ctx.beginPath(); ctx.arc(W / 2, 258, 52, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#ffd98f'; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.arc(W / 2, 258, 52, 0, Math.PI * 2); ctx.stroke();
  text(grade, W / 2, 262, { size: 58, align: 'center', weight: 'bold', color: '#ffd98f' });
  const rows = [
    ['Fish caught', `${G.caughtTotal}`],
    ['Species logged', `${Object.keys(G.log).length} of ${SPECIES.length}`],
    ['Casts made', `${G.casts}`],
    ['Best catch', G.bestCatch ? `${G.bestCatch.species.name}, ${G.bestCatch.kg.toFixed(2)} kg (${G.bestCatch.value}c)` : '—'],
    ['Coins in pocket', `${G.coins}c`],
    ['Unsold creel', `${G.creel.length} fish (${creelValue()}c)`],
    ['THE DAY WAS WORTH', `${dayWorth()} coins`],
  ];
  rows.forEach(([k, v], i) => {
    const y = 342 + i * 30, last = i === rows.length - 1;
    text(k, 430, y, { size: last ? 18 : 16, weight: last ? 'bold' : 'normal', color: last ? '#ffd98f' : '#bcd6d2' });
    text(v, 850, y, { size: last ? 19 : 16, align: 'right', weight: 'bold', color: last ? '#ffd98f' : '#f2e8d2' });
  });
  button(W / 2 - 130, 552, 260, 42, '🎣  Fish another day', () => newDay(), { active: true, size: 18 });
}

function draw() {
  buttons = [];
  ctx.save();
  if (G.shake > 0) ctx.translate(rr(-G.shake, G.shake), rr(-G.shake, G.shake));
  drawBackdrop(ctx, { spot: spot(), minutes: G.minutes, t: G.t });

  // Ambient fish shadows cruising the cove.
  for (const a of G.ambient) {
    drawFish(ctx, a.sp, a.x, a.y, a.size, a.dir, G.t + a.size, { silhouette: true, alpha: 0.5 });
  }
  // The fish reading your bait: a shadow while waiting, itself once hooked.
  if (G.target && (G.mode === 'waiting' || G.mode === 'reeling')) {
    const f = G.target;
    const size = 74 + Math.min(120, f.kg * 17);
    if (G.mode === 'waiting') {
      drawFish(ctx, f.species, f.x, f.y, size, f.dir, G.t, { silhouette: true, alpha: 0.88 });
    } else {
      const flashing = G.surgePhase === 'telegraph' && Math.sin(G.t * 22) > 0;
      drawFish(ctx, f.species, f.x, f.y, size, f.dir, G.t,
        { thrash: G.surgePhase === 'surge' ? 1 : 0.45, alpha: flashing ? 0.55 : 1 });
      if (G.surgePhase === 'telegraph') {
        text('⚠ SURGE COMING', f.x, f.y - 58, { size: 17, align: 'center', weight: 'bold', color: '#ffd23e' });
      }
    }
  }
  // Ripples and splash particles.
  for (const r of G.ripples) {
    ctx.strokeStyle = `rgba(235,250,248,${Math.max(0, r.alpha)})`; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(r.x, r.y + 3, r.r, r.r * 0.24, 0, 0, Math.PI * 2); ctx.stroke();
  }
  for (const p of G.particles) {
    ctx.fillStyle = `${p.color}${Math.max(0, p.life / p.max * 0.9)})`;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
  }

  const bend = G.mode === 'reeling' ? Math.min(1, G.tension / 100) : G.mode === 'charging' ? G.power / 260 : 0.06;
  const casting = G.mode === 'charging' ? G.power / 100 : 0;
  const rodTip = drawAngler(ctx, G.t, bend, casting);
  drawLineAndBobber(rodTip);
  ctx.restore();

  drawHud();
  drawPowerMeter();
  drawReelMeters();
  if (G.messageTimer > 0 && G.mode !== 'title' && G.mode !== 'reeling' && !G.overlay) {
    panel(330, 118, 620, 36, 'rgba(8,28,40,0.78)');
    text(G.message, W / 2, 137, { size: 15.5, align: 'center' });
  }
  drawPrompt();
  if (G.mode === 'title') drawTitle();
  if (G.mode === 'caught') drawCatchCard();
  if (G.mode === 'dayEnd') drawDayEnd();
  if (G.overlay === 'shop') drawShop();
  if (G.overlay === 'log') drawLog();
  if (G.overlay === 'help') drawHelp();
  if (G.paused) {
    ctx.fillStyle = 'rgba(4,16,24,0.55)'; ctx.fillRect(0, 0, W, H);
    text('⏸  PAUSED', W / 2, H / 2 - 14, { size: 40, align: 'center', weight: 'bold', color: '#ffd98f' });
    text('P to resume', W / 2, H / 2 + 26, { size: 17, align: 'center' });
  }
  if (isMuted()) text('🔇 muted (M)', 1252, H - 18, { size: 13, align: 'right', color: '#bcd6d2' });
}

// ---------------------------------------------------------------- input
function canvasPos(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) * W / rect.width,
    y: (event.clientY - rect.top) * H / rect.height,
  };
}
canvas.addEventListener('pointerdown', (event) => {
  ensureAudio();
  const p = canvasPos(event);
  for (let i = buttons.length - 1; i >= 0; i--) {
    const b = buttons[i];
    if (p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) { b.action(); return; }
  }
  G.hold = true;
  pressAction();
});
window.addEventListener('pointerup', () => {
  if (G.mode === 'charging') releaseCast();
  G.hold = false;
});
window.addEventListener('keydown', (event) => {
  if (event.repeat) return;
  const k = event.key.toLowerCase();
  if (k === ' ') { event.preventDefault(); G.hold = true; pressAction(); }
  else if (k === 'enter') pressAction();
  else if (['1', '2', '3'].includes(k)) {
    const i = Number(k) - 1;
    if (G.mode === 'aim' || G.mode === 'title') { G.spotIndex = i; sfx.page(); say(`${SPOTS[i].name} — ${SPOTS[i].blurb}`); }
  }
  else if (k === 'q') { if (G.mode === 'aim') cycleBait(); }
  else if (k === 'b') { G.overlay = G.overlay === 'shop' ? null : 'shop'; sfx.page(); }
  else if (k === 'l') { G.overlay = G.overlay === 'log' ? null : 'log'; sfx.page(); }
  else if (k === 'h') { G.overlay = G.overlay === 'help' ? null : 'help'; sfx.page(); }
  else if (k === 's' && G.overlay === 'shop') sellCreel();
  else if (k === 'p') G.paused = !G.paused;
  else if (k === 'm') { ensureAudio(); say(toggleMute() ? 'Sound off.' : 'Sound on.'); }
  else if (k === 'escape') { G.overlay = null; G.paused = false; }
  else if (k === 'r' && (G.mode === 'dayEnd' || G.mode === 'aim')) newDay();
});
window.addEventListener('keyup', (event) => {
  if (event.key === ' ') {
    if (G.mode === 'charging') releaseCast();
    G.hold = false;
  }
});

// ---------------------------------------------------------------- staged screenshots
function stageShot() {
  spawnAmbient();
  const fakeCatch = (id, kg) => {
    const species = SPECIES.find((s) => s.id === id);
    const value = Math.max(2, Math.round(kg * species.valuePerKg * 0.45 * (1 + species.rarity * 0.07)));
    return { species, kg, value, lengthCm: Math.round(14 + kg * 11), stars: 2 };
  };
  const seedCreel = (list) => {
    G.creel = list.map(([id, kg]) => fakeCatch(id, kg));
    for (const f of G.creel) {
      const e = G.log[f.species.id] || { count: 0, bestKg: 0 };
      e.count++; e.bestKg = Math.max(e.bestKg, f.kg); G.log[f.species.id] = e;
    }
  };
  if (SHOT === 'title') {
    G.mode = 'title'; G.minutes = 6 * 60 + 40; G.spotIndex = 1;
  } else if (SHOT === 'bite') {
    newDay();
    G.minutes = 17 * 60 + 55; G.spotIndex = 2; G.baitIndex = 1; G.baitStock[1] = 2;
    G.coins = 64; G.caughtTotal = 5;
    seedCreel([['copper', 1.21], ['moonbelly', 2.44], ['ember', 1.58]]);
    G.mode = 'waiting'; G.biting = true; G.biteTimer = 0.8;
    G.bobber = { x: 905, y: SURFACE, tx: 905, t: 1, landed: true, dip: 24 };
    const f = fakeCatch('glass', 1.9);
    G.target = { ...f, x: 948, y: SURFACE + 62, dir: -1 };
    addRipple(905, SURFACE, 1.8); addRipple(905, SURFACE, 1.1);
    say('Golden hour in Kelp Hollow — something glowing took the moth!', 99);
  } else if (SHOT === 'reel') {
    newDay();
    G.minutes = 16 * 60 + 50; G.spotIndex = 1; G.rodIndex = 1; G.rodsOwned[1] = true;
    G.coins = 92; G.caughtTotal = 7;
    seedCreel([['darter', 0.62], ['copper', 1.34], ['sunscale', 2.9], ['moonbelly', 2.1]]);
    G.mode = 'reeling'; G.tension = 61; G.distance = 44;
    G.surgePhase = 'calm';
    G.bobber = { x: 940, y: SURFACE, tx: 940, t: 1, landed: true };
    const f = fakeCatch('sunscale', 3.85);
    G.target = { ...f, x: 392 + (940 - 392) * 0.44, y: SURFACE + 118, dir: -1 };
    splash(G.target.x, SURFACE, 10);
    say('A Sunscale Bream bends the Bamboo Long Rod!', 99);
  } else if (SHOT === 'shop') {
    newDay();
    G.minutes = 18 * 60 + 35; G.spotIndex = 2; G.baitIndex = 1; G.baitStock[1] = 1;
    G.coins = 118; G.caughtTotal = 9; G.rodIndex = 1; G.rodsOwned[1] = true;
    seedCreel([['ember', 1.72], ['glass', 2.05], ['bramble', 5.4], ['moonbelly', 3.02]]);
    G.log.pebble = { count: 2, bestKg: 0.31 };
    G.log.darter = { count: 1, bestKg: 0.58 };
    G.mode = 'aim'; G.overlay = 'shop';
  }
}

// ---------------------------------------------------------------- loop
if (SHOT) stageShot(); else { spawnAmbient(); G.mode = 'title'; }
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  update(dt);
  draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
