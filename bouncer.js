// The bouncer screen: the pixel-art street, Dez the bouncer, the door and the key rack.
// bouncer.html?site=…&url=…  -> you tried to open a locked site; ask Dez to let you in.
// bouncer.html?mode=keys     -> the key rack, where you lock and unlock sites.

import { getState, grantPass, findBlockedSite, guessSite, getHistory, saveHistory, logEvent } from "./sites.js";
import { judge, minutesToday } from "./judge.js";


/* ================= pixel engine (hue-shifted ramps + selective outline) ================= */
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
const LV = (() => { const v = [-0.55, -0.6, 0.58]; const m = Math.hypot(...v); return v.map(a => a / m); })();
const RAMP = {
  skin:   ['#2a1420','#5e3028','#8a4a32','#b56e48','#d9996a'],
  hair:   ['#0a0710','#16101c','#241a2c','#3a2c44','#4e3e5c'],
  jacket: ['#09080f','#17151f','#24212f','#36324a','#4f4a6a'],
  hoodie: ['#2a0c18','#7a1e3a','#b8325a','#e05a7a','#ff9ab0'],
  pants:  ['#0b0f1c','#1a2238','#27324f','#3a4870','#566694'],
  shoe:   ['#2c2838','#8a87a0','#d6d4e2','#f6f5fb','#ffffff'],
  gold:   ['#4a200e','#a8561a','#e49a2a','#ffd45a','#fff4b8'],
  board:  ['#2a1508','#6b3c18','#9a5a26','#c27c3a','#e0a060'],
  paper:  ['#4a4458','#bdb6c8','#ece8f2','#ffffff','#ffffff'],
};
function sprite(w, h) { return { w, h, col: new Array(w * h).fill(null), out: new Array(w * h).fill(null) }; }
function blob(S, o) {
  const p = o.p || 2, k = 1.1;
  const inside = (x, y) => { const nx = (x + .5 - o.cx) / o.rx, ny = (y + .5 - o.cy) / o.ry; return Math.abs(nx) ** p + Math.abs(ny) ** p <= 1 && (!o.clip || o.clip(x, y)); };
  for (let y = Math.max(0, Math.floor(o.cy - o.ry - 1)); y <= Math.min(S.h - 1, Math.ceil(o.cy + o.ry + 1)); y++)
    for (let x = Math.max(0, Math.floor(o.cx - o.rx - 1)); x <= Math.min(S.w - 1, Math.ceil(o.cx + o.rx + 1)); x++) {
      if (!inside(x, y)) continue;
      const nx = (x + .5 - o.cx) / o.rx, ny = (y + .5 - o.cy) / o.ry, d = Math.abs(nx) ** p + Math.abs(ny) ** p;
      const gx = Math.sign(nx) * Math.abs(nx) ** (p - 1), gy = Math.sign(ny) * Math.abs(ny) ** (p - 1), gz = Math.sqrt(Math.max(0, 1 - d)) * k;
      const lam = (gx * LV[0] + gy * LV[1] + gz * LV[2]) / (Math.hypot(gx, gy, gz) || 1);
      let band = o.flat ?? (lam < 0.12 ? 1 : lam < 0.58 ? 2 : lam < 0.88 ? 3 : 4);
      if (o.edge && (!inside(x - 1, y) || !inside(x + 1, y) || !inside(x, y - 1) || !inside(x, y + 1))) band = 1;
      const i = y * S.w + x; S.col[i] = o.ramp[band]; S.out[i] = o.ramp[0];
    }
}
function R(S, x, y, w, h, c) { for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) { if (xx < 0 || yy < 0 || xx >= S.w || yy >= S.h) continue; const i = yy * S.w + xx; S.col[i] = c; S.out[i] = S.out[i] || '#120c1c'; } }
function bake(S) {
  const c = document.createElement('canvas'); c.width = S.w; c.height = S.h; const g = c.getContext('2d');
  for (let y = 0; y < S.h; y++) for (let x = 0; x < S.w; x++) {
    const i = y * S.w + x; if (S.col[i]) { g.fillStyle = S.col[i]; g.fillRect(x, y, 1, 1); continue; }
    const n = [[x-1,y],[x+1,y],[x,y-1],[x,y+1]].find(([a, b]) => a >= 0 && b >= 0 && a < S.w && b < S.h && S.col[b * S.w + a]);
    if (n) { g.fillStyle = S.out[n[1] * S.w + n[0]] || '#120c1c'; g.fillRect(x, y, 1, 1); }
  }
  return c;
}

/* ================= DEZ, the bouncer (40 x 72, three-quarter, never mirrored) ================= */
function drawDez(S, st) {
  const { mood, u, blink, look, f, holdKey } = st;
  const nod = mood === 'yes' && Math.floor(f / 4) % 2 ? 1 : 0, hu = (st.hb ?? u) + nod, t = mood === 'sus' ? -1 : 0;
  // legs + sneakers (weight on his left leg, other foot turned out)
  blob(S, { cx: 14, cy: 57, rx: 5, ry: 11.5, p: 3, ramp: RAMP.pants });
  blob(S, { cx: 25.5, cy: 58, rx: 5.5, ry: 11, p: 3, ramp: RAMP.pants });
  blob(S, { cx: 12, cy: 69, rx: 6.5, ry: 2.6, ramp: RAMP.shoe }); blob(S, { cx: 28, cy: 69.5, rx: 7, ry: 2.4, ramp: RAMP.shoe });
  R(S, 7, 71, 10, 1, RAMP.hoodie[2]); R(S, 23, 71, 11, 1, RAMP.hoodie[2]);
  // back arm (viewer's right)
  const pocket = mood !== 'nope' && mood !== 'yes';
  blob(S, { cx: 34, cy: 33 + u, rx: 4.2, ry: 9, ramp: RAMP.jacket, edge: true });
  if (pocket) blob(S, { cx: 33.5, cy: 44 + u, rx: 3.4, ry: 6, ramp: RAMP.jacket, edge: true });
  // puffer jacket + hoodie
  blob(S, { cx: 20, cy: 37 + u, rx: 15.5, ry: 15, p: 2.8, ramp: RAMP.jacket });
  for (const y of [31, 36, 41, 46]) for (let x = 5; x < 36; x++) { const i = (y + u) * S.w + x; if (RAMP.jacket.includes(S.col[i]) && S.col[i] !== RAMP.jacket[0]) S.col[i] = RAMP.jacket[1]; }
  blob(S, { cx: 18.5, cy: 38 + u, rx: 4.5, ry: 13, p: 2.4, ramp: RAMP.hoodie, clip: (x, y) => y >= 24 + u });
  blob(S, { cx: 21, cy: 23 + u, rx: 9, ry: 3.2, ramp: RAMP.hoodie });
  R(S, 16, 27 + u, 1, 6, '#f2e9f0'); R(S, 21, 27 + u, 1, 4, '#f2e9f0');
  for (let x = 15; x <= 24; x++) R(S, x, Math.round(25 + u + ((x - 19.5) / 5) ** 2 * 2.5), 1, 1, x % 2 ? RAMP.gold[3] : RAMP.gold[2]);
  R(S, 19, 28 + u, 2, 2, RAMP.gold[3]);
  // front arm (viewer's left)
  blob(S, { cx: 6, cy: 33 + u, rx: 4.2, ry: 9, ramp: RAMP.jacket, edge: true });
  if (holdKey) {
    blob(S, { cx: 10, cy: 43 + u, rx: 5, ry: 3, ramp: RAMP.jacket, edge: true });
    blob(S, { cx: 15, cy: 44 + u, rx: 2.6, ry: 2.4, ramp: RAMP.skin });
  } else {
    R(S, 9, 29 + u, 11, 14, RAMP.board[2]); R(S, 10, 31 + u, 9, 11, RAMP.paper[2]);
    for (const y of [33, 35, 37, 39]) R(S, 11, y + u, y === 39 ? 4 : 7, 1, RAMP.paper[1]);
    R(S, 12, 28 + u, 5, 2, '#cfd3e0');
    blob(S, { cx: 11, cy: 42 + u, rx: 6, ry: 2.8, ramp: RAMP.jacket, edge: true });
    blob(S, { cx: 17, cy: 41 + u, rx: 2.6, ry: 2.4, ramp: RAMP.skin });
  }
  if (mood === 'nope') {
    const w = Math.floor(f / 3) % 2;
    blob(S, { cx: 36, cy: 22 + u, rx: 3.2, ry: 7, ramp: RAMP.jacket, edge: true });
    blob(S, { cx: 36 + w, cy: 12 + u, rx: 3.6, ry: 4.2, ramp: RAMP.skin });
    for (const x of [34, 36, 38]) R(S, x + w, 8 + u, 1, 3, RAMP.skin[1]);
  } else if (mood === 'yes') {
    blob(S, { cx: 36, cy: 23 + u, rx: 3.2, ry: 7, ramp: RAMP.jacket, edge: true });
    blob(S, { cx: 36, cy: 15 + u, rx: 3, ry: 3, ramp: RAMP.skin }); blob(S, { cx: 34.6, cy: 10.5 + u, rx: 1.3, ry: 2.6, ramp: RAMP.skin });
  }
  // neck, head, ears, hair, beard
  blob(S, { cx: 20, cy: 20 + hu, rx: 4.2, ry: 3, ramp: RAMP.skin });
  blob(S, { cx: 13.6, cy: 13 + hu, rx: 1, ry: 2, ramp: RAMP.skin }); blob(S, { cx: 27, cy: 13 + hu, rx: 1.6, ry: 2.3, ramp: RAMP.skin });
  blob(S, { cx: 20, cy: 12 + hu, rx: 6.8, ry: 8.2, ramp: RAMP.skin });
  blob(S, { cx: 20, cy: 7 + hu, rx: 7.4, ry: 5.6, ramp: RAMP.hair, clip: (x, y) => y < 7 + hu || (y < 10 + hu && (x < 15 || x > 25)) });
  for (let x = 15; x < 26; x += 2) R(S, x + (x % 4 === 1 ? 1 : 0), 2 + hu, 1, 1, RAMP.hair[3]);
  for (let x = 14; x < 26; x += 3) R(S, x, 4 + hu, 1, 1, RAMP.hair[3]);
  for (let x = 14; x <= 26; x++) { const y = Math.round(12 + hu + 8.2 * Math.sqrt(Math.max(0, 1 - ((x - 20) / 6.8) ** 2))) - 1; R(S, x, y, 1, 1, RAMP.hair[1]); }
  R(S, 17 + t, 15 + hu, 6, 1, RAMP.hair[2]);
  // eyes
  for (const ex of [15 + t, 21 + t]) {
    const ey = 11 + hu;
    if (blink) { R(S, ex, ey + 1, 2, 1, RAMP.hair[0]); continue; }
    if (mood === 'yes') { R(S, ex, ey + 1, 2, 1, RAMP.hair[0]); R(S, ex, ey, 1, 1, RAMP.skin[1]); continue; }
    if (mood !== 'nope') R(S, ex, ey, 2, 1, '#f4efe8');
    R(S, ex, ey + 1, 2, 1, '#f4efe8');
    const px = look < 0 || t ? ex : ex + 1;
    R(S, px, mood === 'nope' ? ey + 1 : ey, 1, mood === 'nope' ? 1 : 2, '#140c1c');
  }
  // brows (never mirrored: he always looks a bit unimpressed)
  const B = (x, y, w) => R(S, x, y + hu, w, 1, RAMP.hair[1]);
  if (mood === 'sus') { B(14, 10, 3); B(20, 7, 3); B(23, 8, 1); }
  else if (mood === 'nope') { B(14, 8, 2); B(16, 9, 1); B(23, 8, 2); B(22, 9, 1); }
  else if (mood === 'yes') { B(14, 8, 3); B(21, 8, 3); }
  else { B(14, 9, 3); B(21, 8, 3); }
  // nose + mouth
  R(S, 19 + t, 13 + hu, 1, 2, RAMP.skin[1]); R(S, 19 + t, 12 + hu, 1, 1, RAMP.skin[4]);
  const M = '#3a1020';
  if (mood === 'nope') { R(S, 17, 16 + hu, 5, 3, M); R(S, 17, 16 + hu, 5, 1, '#f4efe8'); R(S, 19, 16 + hu, 1, 1, RAMP.gold[3]); }
  else if (mood === 'yes') { R(S, 16, 15 + hu, 1, 1, M); R(S, 22, 15 + hu, 1, 1, M); R(S, 17, 16 + hu, 5, 2, M); R(S, 17, 16 + hu, 5, 1, '#f4efe8'); R(S, 20, 16 + hu, 1, 1, RAMP.gold[3]); }
  else if (mood === 'sus') { R(S, 17, 17 + hu, 3, 1, M); R(S, 20, 17 + hu, 1, 1, M); }
  else { R(S, 17, 17 + hu, 4, 1, M); R(S, 21, 16 + hu, 1, 1, M); }
  // earpiece
  R(S, 27, 13 + hu, 1, 2, '#dfe8f5'); for (let y = 15; y < 21; y++) R(S, 27 + (y % 2), y + hu, 1, 1, '#9fb0cc');
}

/* ================= keys ================= */
const KEY_SIDE = ['.ooo..............', 'oGGGo.............', 'oG.Gooooooooooooo.', 'oG.GGGGGGGGGGGGGGo', 'oGGGoooooooGoGoGo.', '.ooo.......o.o.o..'];
const KEY_HANG = ['.ooo.', 'oGGGo', 'oG.Go', 'oGGGo', '.oGo.', '.oGo.', '.oGo.', '.oGGo', '.oGo.', '.oGGo', '..o..'];
const BOW = ['.ooo.', 'oGGGo', 'oG.Go', 'oGGGo', '.ooo.'];
// the key's handle seen from the front while it turns in the lock
const TURN = [
  { x: -1, y: -2, rows: ['.o.', 'oGo', 'oGo', 'oGo', '.o.'] },
  { x: -2, y: -2, rows: ['..oo', '.oGo', 'oGo.', 'oo..'] },
  { x: -2, y: -1, rows: ['.ooo.', 'oGGGo', '.ooo.'] },
];
function stamp(g, rows, x, y, pal, sc = 1) { rows.forEach((r, j) => [...r].forEach((c, i) => { if (pal[c]) { g.fillStyle = pal[c]; g.fillRect(x + i * sc, y + j * sc, sc, sc); } })); }
const KPAL = { o: '#3a1e08', G: '#ffd45a' };

/* ================= sound, made in code (no audio files needed) ================= */
let AC = null, MUTED = localStorage.getItem('fb-muted') === '1';
function audio() { if (!AC) AC = new (window.AudioContext || window.webkitAudioContext)(); if (AC.state === 'suspended') AC.resume(); return AC; }
function noise(dur) { const a = audio(), b = a.createBuffer(1, Math.ceil(a.sampleRate * dur), a.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; const s = a.createBufferSource(); s.buffer = b; return s; }
function env(g, t, peak, attack, dur) { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); }
function click(t, freq, q, dur, vol) { const a = audio(), s = noise(dur + .02), bp = a.createBiquadFilter(), g = a.createGain(); bp.type = 'bandpass'; bp.frequency.value = freq; bp.Q.value = q; env(g, t, vol, .002, dur); s.connect(bp).connect(g).connect(a.destination); s.start(t); s.stop(t + dur + .02); }
function ping(t, freq, dur, vol) { const a = audio(), o = a.createOscillator(), g = a.createGain(); o.type = 'triangle'; o.frequency.value = freq; env(g, t, vol, .003, dur); o.connect(g).connect(a.destination); o.start(t); o.stop(t + dur + .02); }
function thunk(t, vol) { const a = audio(), o = a.createOscillator(), g = a.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(170, t); o.frequency.exponentialRampToValueAtTime(50, t + .14); env(g, t, vol, .004, .18); o.connect(g).connect(a.destination); o.start(t); o.stop(t + .2); }
const SFX = {
  jingle() { if (MUTED) return; const t = audio().currentTime; [2700, 3400, 3000, 3700].forEach((fr, i) => ping(t + i * .045 + Math.random() * .015, fr, .14, .045)); click(t, 4200, 4, .03, .12); },
  insert() { if (MUTED) return; const t = audio().currentTime; click(t, 3200, 7, .05, .3); click(t + .09, 2500, 7, .04, .22); click(t + .18, 2100, 7, .04, .2); },
  turn() { if (MUTED) return; const t = audio().currentTime; click(t, 1900, 5, .05, .45); click(t + .14, 1300, 5, .06, .55); thunk(t + .15, .35); },
  door() {
    if (MUTED) return; const a = audio(), t = a.currentTime;
    click(t, 900, 3, .08, .45); thunk(t, .28);
    const o = a.createOscillator(), lfo = a.createOscillator(), lg = a.createGain(), bp = a.createBiquadFilter(), g = a.createGain();
    o.type = 'sawtooth'; o.frequency.setValueAtTime(92, t + .1); o.frequency.linearRampToValueAtTime(150, t + .75); o.frequency.linearRampToValueAtTime(115, t + 1.15);
    lfo.frequency.value = 6.5; lg.gain.value = 16; lfo.connect(lg).connect(o.frequency);
    bp.type = 'bandpass'; bp.frequency.value = 720; bp.Q.value = 6;
    g.gain.setValueAtTime(0.0001, t + .1); g.gain.linearRampToValueAtTime(.1, t + .3); g.gain.linearRampToValueAtTime(.07, t + .85); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.25);
    o.connect(bp).connect(g).connect(a.destination); o.start(t + .1); o.stop(t + 1.3); lfo.start(t + .1); lfo.stop(t + 1.3);
    const n = noise(1.6), lp = a.createBiquadFilter(), ng = a.createGain(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(250, t + .2); lp.frequency.linearRampToValueAtTime(1100, t + 1.1);
    ng.gain.setValueAtTime(0.0001, t + .2); ng.gain.linearRampToValueAtTime(.06, t + .9); ng.gain.exponentialRampToValueAtTime(0.0001, t + 1.7);
    n.connect(lp).connect(ng).connect(a.destination); n.start(t + .2); n.stop(t + 1.8);
  },
  nope() { if (MUTED) return; const t = audio().currentTime; thunk(t, .22); click(t, 300, 2, .08, .2); },
};

/* ================= what page are we on? ================= */
const params = new URLSearchParams(location.search);
const screen = params.get('mode') === 'keys' ? 'key' : 'door';   // 'key' = key rack, 'door' = trying to get in
const targetSite = params.get('site');
const targetUrl = params.get('url');
// only ever send you on to the page you were actually trying to visit
const safeTarget = targetSite && findBlockedSite(targetUrl ?? '', [targetSite]) ? targetUrl : null;

/* ================= scene state ================= */
const canvas = document.getElementById('scene'), ctx = canvas.getContext('2d');
let S = 8, W = 0, H = 0, GY = 0, lay = {}, bg, f = 0, mood = 'idle', lastType = -999;
let doorOpen = 0, doorOpenTarget = 0, glow = 0, bolt = 1, keyAnim = null, keyInLock = false, cars = [], steam = [], drops = [], motes = [];
let locked = [], selected = null, busy = false, pendingRemove = null, pendingAsk = null;
let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const ev = v => Math.round(v / 2) * 2;
const B = 2;
const snap = (g) => (x, y, w, h, c) => { g.fillStyle = c; const X = Math.floor(x / B) * B, Y = Math.floor(y / B) * B; g.fillRect(X, Y, Math.max(B, Math.round(w / B) * B), Math.max(B, Math.round(h / B) * B)); };

function layout() {
  if (innerWidth < 200 || innerHeight < 200) return;      // window minimized or tiny: skip until it's back
  S = Math.max(4, Math.round(innerHeight / 100)); W = Math.ceil(innerWidth / S); H = Math.ceil(innerHeight / S); GY = ev(H - 8);
  canvas.width = W; canvas.height = H; canvas.style.width = W * S + 'px'; canvas.style.height = H * S + 'px';
  document.documentElement.style.setProperty('--s', S);
  const dw = 44, dh = ev(Math.min(80, GY - 8)), dx = ev(Math.max(W * 0.14, 4)), dy = GY - dh - 2;
  lay = { dx, dy, dw, dh, lockX: dx + dw - 6, lockY: ev(dy + dh * 0.56), bx: dx + dw + 7, by: GY - 72 };
  lay.rackX = ev(lay.bx + 46); lay.rackY = ev(dy + 30); lay.pipeX = ev(W - 10);
  buildBg(); renderRack();
}

/* ================= background, all in 2x2 "big pixels" ================= */
function buildBg() {
  bg = document.createElement('canvas'); bg.width = W; bg.height = H; const g = bg.getContext('2d'); const F = snap(g);
  seed = 11;
  const { dx, dy, dw, dh } = lay;
  F(0, 0, W, GY, '#18162a');
  const bricks = ['#2b2944', '#302d4c', '#27253f', '#34305a', '#2e2a48'];
  for (let y = 0; y < GY;) {
    const hgt = rnd() < .2 ? 8 : 6; let x = -2 * Math.floor(rnd() * 6);
    while (x < W) { const w = 10 + 2 * Math.floor(rnd() * 4), c = bricks[Math.floor(rnd() * bricks.length)];
      F(x, y, w - 2, hgt - 2, c); if (rnd() < .45) F(x, y, w - 2, 2, '#3a3660');
      if (rnd() < .06) F(x + 2 * Math.floor(rnd() * ((w - 4) / 2)), y + hgt - 4, 2, 2, '#18162a');
      x += w; }
    y += hgt;
  }
  const pX = lay.pipeX; F(pX, 0, 4, 30, '#3a3756'); F(pX - 2, 30, 6, 4, '#3a3756'); F(pX - 2, 34, 4, GY - 34, '#3a3756'); F(pX, 0, 2, 30, '#57537e'); F(pX - 2, 34, 2, GY - 34, '#57537e');
  for (const y of [12, 50, 70]) F(y < 30 ? pX - 2 : pX - 4, y, 8, 2, '#232138');
  const qx = ev(lay.rackX + 28), qy = ev(dy + 4);
  if (qx + 16 < pX - 4) { F(qx, qy, 16, 22, '#e05a7a'); F(qx + 2, qy + 2, 12, 8, '#ffcf7a'); F(qx + 2, qy + 12, 10, 2, '#2a0c18'); F(qx + 2, qy + 16, 6, 2, '#2a0c18'); F(qx + 12, qy + 18, 4, 4, '#18162a'); F(qx + 10, qy + 18, 2, 2, '#f3ecdc'); }
  for (let i = 0; i < 20; i += 2) F(dx - 26 + i, GY - 14 + Math.round(Math.sin(i * .45) * 2) * 2, 2, 2, '#4fd6c4');
  F(dx - 4, dy - 4, dw + 8, dh + 4, '#121022'); F(dx - 2, dy - 2, dw + 4, dh + 2, '#2a2742');
  F(dx - 6, GY - 2, dw + 14, 4, '#3a3756'); F(dx - 6, GY - 2, dw + 14, 2, '#57537e');
  const lx = dx + dw + 4, ly = dy - 2;
  for (let y = 0; y < GY; y += 2) for (let x = Math.max(0, lx - 70); x < Math.min(W, lx + 30); x += 2) {
    const d = Math.hypot((x - lx) * .8, (y - ly) * .55), a = d < 14 ? .14 : d < 26 ? .09 : d < 40 ? .05 : 0;
    if (a) F(x, y, 2, 2, `rgba(255,190,110,${a})`);
  }
  F(lx - 2, ly - 4, 6, 6, '#121022'); F(lx, ly - 2, 2, 2, '#ffe3a8'); F(lx, ly, 2, 2, '#ffcf7a');
  F(0, GY, W, H - GY, '#1f1d33'); F(0, GY, W, 2, '#3a3756');
  for (let x = 0; x < W;) { x += 18 + 2 * Math.floor(rnd() * 7); F(x, GY + 2, 2, H - GY - 4, '#161428'); }
  for (let i = 0; i < 4; i++) { let cx = rnd() * W, cy = GY + 2; for (let k = 0; k < 4; k++) { F(cx, cy, 2, 2, '#141224'); cx += 2; cy += rnd() < .5 ? 2 : 0; } }
  F(0, H - 2, W, 2, '#2c2a46');
  F(dx + dw - 8, GY + 2, 22, 2, '#2a2850'); F(dx + dw - 4, GY + 4, 14, 2, '#2a2850'); F(dx + dw + 2, GY + 2, 4, 2, 'rgba(255,207,122,.5)');
  lay.grateX = ev(Math.min(W - 26, lay.bx + 58)); F(lay.grateX, GY + 2, 12, 4, '#121022'); for (let i = 2; i < 12; i += 4) F(lay.grateX + i, GY + 2, 2, 4, '#2c2a46');
  F(lay.rackX - 2, lay.rackY - 4, 26, 4, '#5a3a22'); F(lay.rackX - 2, lay.rackY - 4, 26, 2, '#7a5232');
  for (let i = 0; i < 4; i++) F(lay.rackX + 2 + i * 6, lay.rackY, 2, 2, '#c0c4d8');
}

/* ================= the door + its glow ================= */
function drawDoor(g) {
  const { dx, dy, dw, dh, lockY } = lay; const F = snap(g);
  for (let y = dy; y < dy + dh; y += 2) for (let x = dx; x < dx + dw; x += 2) {
    const d = Math.hypot((x + 1 - (dx + dw / 2)) / (dw / 2), (y + 1 - (dy + dh * .42)) / (dh * .62));
    F(x, y, 2, 2, d < .45 ? '#e9eefc' : d < .75 ? '#dae1f7' : d < 1 ? '#cbd3ee' : '#b4bedf');
  }
  const w = Math.max(0, ev(dw * (1 - doorOpen * .82)));
  if (!w) return;
  F(dx, dy, w, dh, '#1f6f6a'); F(dx, dy, w, 2, '#2f9088'); F(dx, dy, 2, dh, '#2f9088'); F(dx + w - 2, dy, 2, dh, '#14504c');
  if (doorOpen > .02) F(dx + w, dy, 2, dh, '#0e3a37');
  if (w > 20) {
    F(dx + 4, dy + 4, w - 8, 30, '#1a615c'); F(dx + 4, dy + 4, w - 8, 2, '#14504c');
    F(dx + 4, dy + 40, w - 8, dh - 46, '#1a615c'); F(dx + 4, dy + 40, w - 8, 2, '#14504c');
    seed = 77; for (let i = 0; i < 16; i++) F(dx + 2 + rnd() * (w - 6), dy + 2 + rnd() * (dh - 6), 2, 2, rnd() < .5 ? '#2a807a' : '#165a55');
    F(dx + 6, dy + dh - 10, 6, 6, '#ffcf7a'); F(dx + 8, dy + dh - 8, 4, 2, '#e05a7a');
    F(dx + 2, dy + 6, 2, 4, '#8a8fa8'); F(dx + 2, dy + dh - 10, 2, 4, '#8a8fa8');
    const lx = dx + w - 6;
    F(lx - 2, lockY - 4, 6, 10, '#b07a2a'); F(lx - 2, lockY - 4, 6, 2, '#ffd45a'); F(lx, lockY - 2, 2, 4, '#3a1e08');
    F(lx - 2, lockY + 8, 6, 2, '#c0c4d8');
    if (bolt > 0) F(dx + w, lockY - 8, Math.max(2, 4 * bolt), 2, '#dfe3f0');
  }
}
function drawGlow(g, behind) {
  if (glow < .01) return;
  const F = snap(g), { dx, dy, dw, dh } = lay, k = glow * (REDUCED ? 1 : .9 + .1 * Math.sin(f / 22));
  if (behind) { for (let b = 3; b >= 1; b--) { const p = b * 4; F(dx - 4 - p, dy - 4 - p, dw + 8 + p * 2, dh + 4 + p, `rgba(225,232,255,${.09 * k * (4 - b) / 3})`); } return; }
  const open = dw * doorOpen * .82, x0 = dx + dw - open;
  for (let y = GY - 2; y < H; y += 2) { const r = (y - GY + 2) / (H - GY + 2), spread = (y - GY + 4) * 1.8 * glow; F(x0 - spread * .6, y, open + spread * 2.2, 2, `rgba(232,238,255,${.3 * k * (1 - r * .6)})`); }
  for (let y = dy; y < GY; y += 2) { const t = (y - dy) / dh; F(dx + dw, y, Math.round(t * 18 * glow / 2) * 2, 2, `rgba(232,238,255,${.11 * k})`); }
  if (!REDUCED && glow > .3 && f % 5 === 0) motes.push({ x: x0 + Math.random() * open, y: dy + 10 + Math.random() * (dh - 20), vx: .15 + Math.random() * .35, vy: -.05 - Math.random() * .1, a: .7 });
  for (const m of motes) { m.x += m.vx; m.y += m.vy; m.a -= .006; F(m.x, m.y, 2, 2, `rgba(255,255,255,${Math.max(0, m.a) * k})`); }
  motes = motes.filter(m => m.a > 0);
}

/* ================= each frame ================= */
function bounce() { const p = REDUCED ? 0 : Math.floor(f / 9) % 4; return { u: [0, 1, 1, 0][p], hb: [0, 0, 1, 1][p] }; }
function frameScene() {
  f++;
  const slow = Math.floor(f / 3), Fc = snap(ctx);
  doorOpen += Math.sign(doorOpenTarget - doorOpen) * Math.min(.035, Math.abs(doorOpenTarget - doorOpen));
  glow += ((doorOpen > .15 ? 1 : 0) - glow) * (doorOpen > .15 ? .025 : .2);
  ctx.drawImage(bg, 0, 0);
  if (!REDUCED && f % 260 === 0) cars.push({ x: W + 40 });
  for (const c of cars) { c.x -= 3; for (let y = 0; y < GY; y += 2) { const t = y / GY; Fc(c.x - 22 * t, y, 26 - 10 * t, 2, 'rgba(200,230,255,.06)'); } }
  cars = cars.filter(c => c.x > -60);
  drawGlow(ctx, true); drawDoor(ctx); drawGlow(ctx, false);
  if (!REDUCED && (slow % 97 === 3 || slow % 97 === 5)) { ctx.fillStyle = 'rgba(10,8,20,.25)'; ctx.fillRect(0, 0, W, GY); }
  if (!REDUCED && f % 7 === 0) steam.push({ x: lay.grateX + 2 + Math.random() * 8, y: GY, a: .28 });
  for (const s of steam) { s.y -= .35; s.x += Math.sin((s.y + f) / 9) * .2; s.a -= .0035; Fc(s.x, s.y, 2, 2, `rgba(220,215,240,${Math.max(0, s.a)})`); }
  steam = steam.filter(s => s.a > 0);
  if (!REDUCED) { if (drops.length < 22) drops.push({ x: Math.random() * W * 1.2, y: -4, v: 1.6 + Math.random() }); for (const d of drops) { d.y += d.v; d.x -= d.v * .35; Fc(d.x, d.y, 2, 4, 'rgba(180,200,255,.22)'); if (d.y > GY + 4) { d.y = -4; d.x = Math.random() * W * 1.2; } } }
  locked.forEach((site, i) => { if (site !== selected || screen !== 'door') stamp(ctx, KEY_HANG, lay.rackX + 1 + (i % 4) * 6, lay.rackY + 2 + Math.floor(i / 4) * 14, KPAL); });
  ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(lay.bx + 5, GY - 1, 31, 2);
  ctx.drawImage(dezCanvas(), lay.bx, lay.by);
  drawKey(ctx);
}

/* ================= the key: in his hand, flying, going into the keyhole, turning ================= */
function holdingKey() { return !keyAnim && !keyInLock && (screen === 'key' || (screen === 'door' && selected)); }
// The key is drawn at 2x so it matches the chunky door. Its tip stays in the keyhole
// while the rest slides in after it, so you see it disappear into the lock.
const K = 2;
function keyGoingIn(g, kx, ky, len) {
  const x0 = kx - len * K;
  stamp(g, BOW, x0 - 5 * K, ky - 2 * K, KPAL, K);
  for (let x = x0; x < kx; x += K) { g.fillStyle = KPAL.o; g.fillRect(x, ky - K, K, K); g.fillRect(x, ky + K, K, K); g.fillStyle = KPAL.G; g.fillRect(x, ky, K, K); }
}
function drawKey(g) {
  const { u } = bounce(), hx = lay.bx + 13, hy = lay.by + 46 + u;
  const kx = lay.lockX, ky = lay.lockY - 1, cx = lay.lockX + 1;   // the keyhole (its tip goes in at kx)
  if (keyInLock && doorOpen < .05) { const T = TURN[2]; stamp(g, T.rows, cx + T.x * K, ky + T.y * K, KPAL, K); return; }
  if (holdingKey()) { stamp(g, KEY_HANG, hx + Math.round(Math.sin(f / 14)), hy, KPAL); return; }
  if (!keyAnim) return;
  const a = keyAnim; a.t++;
  if (a.t <= 24) {                                   // 1. fly over in an arc, tip lined up with the keyhole
    const k = a.t / 24, e = 1 - (1 - k) ** 3, sc = k < .35 ? 1 : K;      // grows as it comes toward the door
    stamp(g, KEY_SIDE, Math.round(hx + (kx - 17 * sc - hx) * e), Math.round(hy + (ky - 3 * sc - hy) * e - Math.sin(k * Math.PI) * 16), KPAL, sc);
    if (a.t === 1) SFX.jingle();
  } else if (a.t <= 36) {                            // 2. push it into the keyhole
    if (a.t === 25) SFX.insert();
    keyGoingIn(g, kx, ky, Math.round(12 * (36 - a.t) / 11));
  } else {                                           // 3. turn it
    const step = a.t < 41 ? 0 : a.t < 45 ? 1 : 2, T = TURN[step];
    stamp(g, T.rows, cx + T.x * K, ky + T.y * K, KPAL, K);
    if (a.t === 41) SFX.turn();
    if (a.mode === 'lock') {
      if (a.t > 46) bolt = Math.min(1, (a.t - 46) / 6);
      if (a.t === 54) onLocked(a.site);
      if (a.t > 54 && a.t < 66) { g.fillStyle = '#fff6cf'; const r = a.t - 54; [[r, 0], [-r, 0], [0, r], [0, -r]].forEach(([x, y]) => g.fillRect(kx + x, ky + y, 1, 1)); }
      if (a.t > 80) { keyAnim = null; $('tag').classList.remove('flying'); busy = false; }
    } else {
      if (a.t > 46) bolt = Math.max(0, 1 - (a.t - 46) / 6);
      if (a.t === 58) { keyInLock = true; keyAnim = null; openDoor(); }
    }
  }
}

/* ================= bouncer sprite cache ================= */
const cache = new Map();
function dezCanvas() {
  const typing = f - lastType < 60, { u, hb } = bounce();
  const st = { mood, u, hb, blink: (f % 140) < 5 && mood !== 'nope', look: typing || screen === 'key' ? -1 : 0, f: Math.floor(f / 3) % 8, holdKey: holdingKey() };
  const key = JSON.stringify(st);
  if (!cache.has(key)) { const sp = sprite(40, 72); drawDez(sp, st); cache.set(key, bake(sp)); if (cache.size > 300) cache.clear(); }
  return cache.get(key);
}

/* ================= HTML on the pixel grid ================= */
const $ = id => document.getElementById(id);
const pos = (el, x, y, w, h) => { el.style.setProperty('--x', x); el.style.setProperty('--y', y); el.style.setProperty('--w', w); if (h) el.style.setProperty('--h', h); };
function place() {
  const { dx, dy, dw, bx, by, rackX, rackY } = lay;
  pos($('plate'), dx + 5, dy + 6, dw - 12);
  pos($('note'), dx + 4, dy + 20, dw - 14, 26);
  pos($('knock'), dx + 8, dy + 52, 22);
  pos($('tag'), bx - 20, by + 58, 34);
  pos($('rack'), rackX - 1, rackY + 15 + Math.floor(Math.max(0, locked.length - 1) / 4) * 14, 34);
  const b = $('bubble'); b.style.left = (bx + 31) * S + 'px'; b.style.bottom = (H - (by + 14)) * S + 'px';
  const over = (bx + 31) * S + b.offsetWidth - innerWidth + 12; if (over > 0) b.style.left = (bx + 31) * S - over + 'px';
}
function renderRack() {
  const rack = $('rack'), spots = $('spots'); rack.innerHTML = ''; spots.innerHTML = '';
  locked.forEach((site, i) => {
    const t = document.createElement('button'); t.type = 'button';
    t.className = 'px' + (site === selected && screen === 'door' ? ' using' : '') + (site === pendingAsk && screen === 'key' ? ' asking' : '');
    t.textContent = site; t.onclick = () => clickKey(site);
    if (screen === 'key') {
      t.title = `ask Dez to let you into ${site}`;
      const row = document.createElement('div'); row.className = 'row';
      const x = document.createElement('button'); x.type = 'button'; x.className = 'px x' + (site === pendingRemove ? ' trash' : '');
      x.textContent = site === pendingRemove ? 'sure?' : '×'; x.setAttribute('aria-label', `stop locking ${site}`); x.onclick = () => removeKey(site);
      row.append(t, x); rack.appendChild(row);
    } else rack.appendChild(t);
    const sp = document.createElement('button'); sp.type = 'button'; sp.className = 'spot'; sp.setAttribute('aria-label', `use the ${site} key`);
    Object.assign(sp.style, { left: (lay.rackX + (i % 4) * 6) * S + 'px', top: (lay.rackY + 1 + Math.floor(i / 4) * 14) * S + 'px', width: 7 * S + 'px', height: 13 * S + 'px' });
    sp.onclick = () => clickKey(site); spots.appendChild(sp);
  });
  place();
}

/* ================= talking ================= */
const pick = a => a[Math.floor(Math.random() * a.length)];
function speak(text) { $('say').textContent = text; const b = $('bubble'); b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop'); place(); }
function setMood(m, text) {
  mood = m; if (text) speak(text);
  if (m === 'nope') { SFX.nope(); const n = $('note'); n.classList.remove('shake'); void n.offsetWidth; n.classList.add('shake'); }
}

/* ================= clicking a key on the rack ================= */
async function clickKey(site) {
  audio();
  if (busy) return;
  if (screen === 'key') {                          // on the key rack: click twice to take that key to the door
    if (pendingAsk !== site) {
      pendingAsk = site; pendingRemove = null; SFX.jingle(); speak(`want in to ${site}? click it again and meet me at the door.`); renderRack();
      setTimeout(() => { if (pendingAsk === site) { pendingAsk = null; renderRack(); } }, 4000); return;
    }
    pendingAsk = null; busy = true; speak(`the ${site} key? aight, meet me at the door.`);
    setTimeout(() => { location.href = `bouncer.html?site=${encodeURIComponent(site)}&url=${encodeURIComponent('https://' + site + '/')}`; }, 700);
    return;
  }
  selected = site; SFX.jingle(); mood = 'idle';
  $('site').value = site; $('found').textContent = `using the ${site} key`;
  speak(pick([`the ${site} key? aight. why tho.`, `${site}, huh. convince me.`, `ok ${site}. what's the reason?`]));
  renderRack(); $('why').focus();
}
async function removeKey(site) {                   // the x next to a tag: click twice to stop locking a site
  audio(); if (busy) return;
  if (pendingRemove !== site) {
    pendingRemove = site; pendingAsk = null; SFX.jingle(); speak(`stop locking ${site}? you sure? click it again.`); renderRack();
    setTimeout(() => { if (pendingRemove === site) { pendingRemove = null; renderRack(); } }, 4000); return;
  }
  pendingRemove = null;
  const { blocked } = await getState();
  await chrome.storage.local.set({ blocked: blocked.filter(s => s !== site) });
  SFX.nope(); speak(`aight. ${site} is free now. hope you know what you're doing.`);
}

/* ================= tutorial (first time only, can be replayed) ================= */
const rectOf = (x, y, w, h) => ({ left: x * S, top: y * S, width: w * S, height: h * S });
const elRect = id => { const r = $(id).getBoundingClientRect(); return { left: r.left - 8, top: r.top - 8, width: r.width + 16, height: r.height + 16 }; };
const TOUR = [
  { at: () => rectOf(lay.bx, lay.by, 40, 72), say: "yo. i'm Dez. i guard the websites that eat your time." },
  { at: () => elRect('tag'), say: "write a website on this tag, like youtube or reddit, then press Enter. i lock it." },
  { at: () => elRect('rack'), say: "every locked site gets a key here. click a tag when you actually need in. × stops locking it." },
  { at: () => rectOf(lay.dx - 4, lay.dy - 4, lay.dw + 8, lay.dh + 4), say: "open a locked site and you end up at this door. you tell me why. i decide." },
  { at: () => rectOf(lay.bx, lay.by, 40, 72), say: "school stuff? say the class + what for. a break? earn it. i remember everything for 24 hours." },
  { at: () => rectOf(lay.bx, lay.by, 40, 72), say: "i'm not here to be nice. i'm here so you finish early. now lock something." },
];
let tourAt = -1;
function showTour(i) {
  tourAt = i; const step = TOUR[i];
  $('tour').hidden = false; document.body.classList.add('touring');
  const r = step.at(), px = v => Math.round(v) + 'px', right = r.left + r.width, bottom = r.top + r.height;
  Object.assign($('ring').style, { left: px(r.left), top: px(r.top), width: px(r.width), height: px(r.height) });
  Object.assign($('dimT').style, { left: 0, top: 0, width: '100vw', height: px(Math.max(0, r.top)) });
  Object.assign($('dimB').style, { left: 0, top: px(bottom), width: '100vw', bottom: 0 });
  Object.assign($('dimL').style, { left: 0, top: px(r.top), width: px(Math.max(0, r.left)), height: px(r.height) });
  Object.assign($('dimR').style, { left: px(right), top: px(r.top), right: 0, height: px(r.height) });
  $('tourStep').textContent = `${i + 1} / ${TOUR.length}`;
  $('tourBack').disabled = i === 0; $('tourNext').textContent = i === TOUR.length - 1 ? "let's go" : 'next';
  speak(step.say); $('tourNext').focus();
}
async function endTour() {
  tourAt = -1; $('tour').hidden = true; document.body.classList.remove('touring');
  await chrome.storage.local.set({ tutorialDone: true });
  speak('which website we locking up?'); $('lockSite').focus();
}
$('tourNext').onclick = () => { audio(); tourAt < TOUR.length - 1 ? showTour(tourAt + 1) : endTour(); };
$('tourBack').onclick = () => tourAt > 0 && showTour(tourAt - 1);
$('tourSkip').onclick = endTour;
addEventListener('keydown', e => { if (tourAt >= 0 && e.key === 'Escape') endTour(); });

/* ================= key rack screen: lock a new site ================= */
$('keyUI').onsubmit = async e => {
  e.preventDefault(); audio(); if (busy) return;
  const site = guessSite($('lockSite').value);
  if (!site) { speak('write a real site on the tag, chief.'); return; }
  if (locked.includes(site)) { speak(`${site} is already locked. relax.`); return; }
  if (locked.length >= 8) { speak('rack\'s full. throw a key away first.'); return; }
  // Save the lock straight away. The animation is just for show, and Chrome slows
  // animations down if you switch tabs, so we never wait for it before saving.
  const { blocked } = await getState();
  if (!blocked.includes(site)) await chrome.storage.local.set({ blocked: [...blocked, site] });
  busy = true; $('tag').classList.add('flying'); bolt = 0; keyAnim = { t: 0, site, mode: 'lock' }; speak('say less.');
};
function onLocked(site) {
  $('lockSite').value = '';
  speak(pick([`${site}? locked. nobody gets in without a reason.`, `done. ${site} is behind me now.`, `${site} locked. good call ngl.`]));
}

/* ================= door screen: ask to get in ================= */
$('site').addEventListener('input', () => {
  lastType = f; const s = guessSite($('site').value) || '';
  if (locked.includes(s)) { if (selected !== s) { selected = s; SFX.jingle(); renderRack(); } $('found').textContent = `using the ${s} key`; }
  else { if (selected) { selected = null; renderRack(); } $('found').textContent = s ? `${s} isn't locked. no key needed.` : ''; }
});
$('why').addEventListener('input', () => { lastType = f; });
let pass = null;
$('doorUI').onsubmit = async e => {
  e.preventDefault(); audio();
  if (busy) return;
  if (!selected) { setMood('sus', 'grab the key for where you\'re going first. rack\'s right there →'); return; }
  const reason = $('why').value.trim();
  if (!reason) { setMood('sus', 'you gotta tell me why tho.'); return; }
  busy = true; $('knock').disabled = true; setMood('sus', 'hmm…');
  const history = await getHistory();
  const [verdict] = await Promise.all([judge(reason, selected, history), new Promise(r => setTimeout(r, 1000))]);
  history.reasons = [{ text: reason, site: selected, at: Date.now() }, ...history.reasons].slice(0, 12);
  if (verdict.allowed) history.grants.push({ site: selected, at: Date.now(), minutes: verdict.minutes, isBreak: !!verdict.isBreak });
  await saveHistory(history);
  logEvent({ kind: verdict.allowed ? 'yes' : 'no', site: selected, reason, reply: verdict.message, minutes: verdict.minutes, isBreak: !!verdict.isBreak });
  if (!verdict.allowed) { busy = false; $('knock').disabled = false; setMood('nope', verdict.message); $('why').select(); return; }
  pass = { site: selected, minutes: verdict.minutes };
  setMood('yes', verdict.message);
  // tuck the note + plate away first so nothing covers the keyhole, then send the key in
  setTimeout(() => { $('doorUI').classList.add('opened'); }, 150);
  setTimeout(() => { keyAnim = { t: 0, site: selected, mode: 'unlock' }; }, 650);
};
async function openDoor() {
  doorOpenTarget = 1; SFX.door(); $('doorUI').classList.add('opened');
  await grantPass(pass.site, pass.minutes);
  // after the door swings open, walk through it
  const go = pass.site === targetSite && safeTarget ? safeTarget : 'https://' + pass.site;
  setTimeout(() => location.replace(go), 2200);
}

/* ================= start up ================= */
async function loadKeys() {
  locked = (await getState()).blocked;
  if (selected && !locked.includes(selected)) selected = null;
  renderRack();
}
chrome.storage.onChanged.addListener(changes => { if (changes.blocked) loadKeys(); });

$('snd').textContent = MUTED ? 'sound: off' : 'sound: on';
$('snd').onclick = () => { MUTED = !MUTED; localStorage.setItem('fb-muted', MUTED ? '1' : '0'); $('snd').textContent = MUTED ? 'sound: off' : 'sound: on'; $('snd').setAttribute('aria-pressed', !MUTED); if (!MUTED) { audio(); SFX.jingle(); } };
$('leave').onclick = async () => { const tab = await chrome.tabs.getCurrent(); if (tab) chrome.tabs.remove(tab.id); else history.back(); };

$('doorUI').hidden = screen !== 'door'; $('keyUI').hidden = screen !== 'key';
$('tourBtn').hidden = $('resetBtn').hidden = screen !== 'key';
$('rackBtn').hidden = screen !== 'door';
$('rackBtn').onclick = () => { location.href = 'bouncer.html?mode=keys'; };   // back to the key rack (add, remove, ask)
$('statsBtn').onclick = () => { location.href = 'stats.html'; };
$('tourBtn').onclick = () => { audio(); showTour(0); };
let resetArmed = false;
$('resetBtn').onclick = async () => {                // for testing: forget every pass and excuse
  audio();
  if (!resetArmed) { resetArmed = true; $('resetBtn').textContent = 'click again to reset'; speak('wipe every pass and excuse i remember? click again.'); setTimeout(() => { resetArmed = false; $('resetBtn').textContent = 'reset passes'; }, 4000); return; }
  resetArmed = false; $('resetBtn').textContent = 'reset passes';
  await chrome.storage.local.set({ passes: {}, history: { grants: [], reasons: [] } });
  SFX.turn(); speak('clean slate. i forgot everything. don\'t make me regret it.');
};
if (screen === 'key') {
  bolt = 0;
  $('hudStep').textContent = 'THE KEY RACK';
  $('hudText').textContent = 'write a website on the key tag + Enter to lock it. click a tag to ask to get in.';
  document.title = 'Focus Bouncer: key rack';
} else {
  $('hudStep').textContent = targetSite ? `YOU TRIED TO OPEN ${targetSite.toUpperCase()}` : 'AT THE DOOR';
  $('hudText').textContent = 'say why you need in. he decides.';
  getHistory().then(h => { const m = minutesToday(h); if (m) $('hudText').textContent = `today so far: ${m} min on locked sites. say why you need in.`; });
}
addEventListener('resize', layout);
layout();
await loadKeys();
if (screen === 'door' && targetSite && locked.includes(targetSite)) { selected = targetSite; $('site').value = targetSite; $('found').textContent = `using the ${targetSite} key`; renderRack(); speak(pick([`${targetSite}? where you think you're going?`, `woah. ${targetSite}? why tho.`, `${targetSite} again? convince me.`])); $('why').focus(); }
else if (screen === 'door') speak('pick a key off the rack. which one you want?');
else {
  speak('which website we locking up?'); $('lockSite').focus();
  const { tutorialDone } = await chrome.storage.local.get('tutorialDone');
  if (!tutorialDone) setTimeout(() => showTour(0), 400);
}
// Draw ~30 times a second, but only while you can see the page. requestAnimationFrame
// stops by itself when the tab is hidden or the window is minimized, so Dez never
// uses your computer's power in the background.
let lastFrame = 0;
function loop(now) {
  requestAnimationFrame(loop);
  if (document.hidden || now - lastFrame < 1000 / 30 - 2) return;
  lastFrame = now;
  if (W > 0 && H > 0) frameScene();
}
requestAnimationFrame(loop);
document.fonts && document.fonts.ready.then(place);
