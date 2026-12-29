import { fmt } from './state.js';
import * as THREE from 'three';
import { config } from './config.js';
import { makeParticles, makeFlashRing, makeBillInstances, makeEmoji, coinIcon } from './models.js';
import { motion, spring } from './feel.js';

// squash/stretch do pinguim (só a malha; posição e zonas não mudam)
const J = config.juice.player, squash = spring(22, 8);
const SALE = { ring: false, y: 1, spd: 0.45, up: 0.9, size: 0.6 };   // faíscas da venda

// Partículas (pool fixo + 1 InstancedMesh), anéis de onda (pool), textos flutuantes (pool DOM), chuva de notas, estrelas VIP.
// Nada é alocado por evento: burst() só escreve em arrays pré-alocados.
const F = config.feel;
const MAX = 260;
const CONFETTI = [0xff5a4a, 0xffd23a, 0x4aa8ff, 0x5be06e, 0xff8ad0];
const PAD_COLORS = [0x4aa8ff, 0xffd23a, 0xff8ad0, 0x5be06e];
const stars = [];   // sprites de estrela do VIP: { s, t } (t<0 = livre)
let camRef = null, hudRoot = null;
let im;
const white = new THREE.Color(1, 1, 1);
const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), pos = new THREE.Vector3(), sc = new THREE.Vector3(), col = new THREE.Color();

// ---- pool de partículas (arrays tipados; remoção por troca com o último) ----
const P = { x: new Float32Array(MAX), y: new Float32Array(MAX), z: new Float32Array(MAX), vx: new Float32Array(MAX), vy: new Float32Array(MAX), vz: new Float32Array(MAX),
  life: new Float32Array(MAX), max: new Float32Array(MAX), k: new Float32Array(MAX), size: new Float32Array(MAX), grav: new Float32Array(MAX), color: new Uint32Array(MAX) };
let pn = 0;
const KEYS = Object.keys(P);
function spawnP(x, y, z, vx, vy, vz, max, k, color, size, grav) {
  if (pn >= MAX) return;
  const i = pn++;
  P.x[i] = x; P.y[i] = y; P.z[i] = z; P.vx[i] = vx; P.vy[i] = vy; P.vz[i] = vz;
  P.life[i] = 0; P.max[i] = max; P.k[i] = k; P.size[i] = size; P.grav[i] = grav; P.color[i] = color;
}
/** o: { y, spd (x velocidade), up (x impulso vertical), size, grav, ring (default true) } */
function burst(x, z, color = 0x4aa8ff, n = 24, o = {}) {
  const y = o.y ?? 0.3, spd = o.spd ?? 1, up = o.up ?? 1, size = o.size ?? 1, grav = o.grav ?? 9;
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, s = (1.5 + Math.random() * 2.5) * spd;
    spawnP(x, y, z, Math.cos(a) * s, (2.5 + Math.random() * 3) * up, Math.sin(a) * s, 0.7 + Math.random() * 0.4, Math.random() * 0.6, color, size, grav);
  }
  if (o.ring !== false) ringAt(x, z, color);
}

// ---- anéis de onda (pool) ----
const rings = [];   // { m, t (<0 = delay, >=1 = livre), size }
function ringAt(x, z, color, size = F.ring.size, delay = 0) {
  const r = rings.find(o => o.t >= 1) || rings[0];
  r.m.position.set(x, 0.06, z); r.t = -delay; r.size = size; r.m.material.color.setHex(color);
}

// ---- textos flutuantes (pool DOM pré-alocado) ----
const texts = []; let textIdx = 0;
const tv = new THREE.Vector3();
/** Número/texto subindo com easing, contorno grosso. Posição em coordenadas de mundo. */
export function popText(wx, wy, wz, str, { color = '#ffdf6a', stroke = '#5a3a00', size = F.floatText.size, coin = null } = {}) {
  if (!texts.length) return;
  const idx = textIdx++, el = texts[idx % texts.length], jx = ((idx % 3) - 1) * 26, R = F.floatText.rise;
  const big = motion.reduce ? 1 : 1.45;
  tv.set(wx, wy, wz).project(camRef);
  el.getAnimations().forEach(a => a.cancel());
  el.textContent = str;
  if (coin != null) {
    const img = new Image(); img.src = coinIcon(); img.alt = 'moedas';
    img.style.cssText = 'width:.95em;height:.95em;vertical-align:-0.12em;margin:0 3px';
    el.append(img, String(coin));
  }
  const s = el.style, cv = document.getElementById('game');
  s.display = 'block'; s.left = (tv.x * 0.5 + 0.5) * 100 + '%'; s.top = (-tv.y * 0.5 + 0.5) * cv.clientHeight + 'px';
  s.color = color; s.fontSize = size + 'px'; s.webkitTextStroke = `${Math.max(4, size / 6)}px ${stroke}`; s.textShadow = `0 3px 0 ${stroke},0 0 14px ${color}`;
  const T = `translate(-50%,-50%) translate(${jx}px,`;
  el.animate([
    { opacity: 0, transform: `${T}0px) scale(.3)` },
    { opacity: 1, transform: `${T}${-R * 0.2}px) scale(${big})`, offset: 0.16, easing: 'cubic-bezier(.2,.8,.3,1)' },
    { opacity: 1, transform: `${T}${-R * 0.7}px) scale(1)`, offset: 0.65, easing: 'ease-out' },
    { opacity: 0, transform: `${T}${-R}px) scale(.9)` },
  ], { duration: F.floatText.time, easing: 'linear' }).onfinish = () => { el.style.display = 'none'; };
}

// Payoff: chuva de notas (InstancedMesh) sobre a área do jogador — só visual
const RAIN = config.rain;
const rain = [];   // { x, z, delay, spin, h }
let rainIm, rainT = -1, played5 = false, playedLast = false, gameT = 0, playerRef = null;
function startRain() {
  const c = playerRef.group.position;
  rain.length = 0;
  for (let i = 0; i < RAIN.count; i++) {
    rain.push({ x: c.x + (Math.random() - 0.5) * RAIN.spreadX, z: c.z - 2 + (Math.random() - 0.5) * RAIN.spreadZ, delay: Math.random() * (RAIN.time - RAIN.fall), spin: (Math.random() - 0.5) * 10, rot: Math.random() * 6, h: RAIN.height * (0.8 + Math.random() * 0.4) });
  }
  rainT = 0;
}
function updateRain(dt) {
  if (rainT < 0) return;
  rainT += dt;
  rain.forEach((b, i) => {
    const k = Math.min(1, Math.max(0, (rainT - b.delay) / RAIN.fall));
    const y = k <= 0 ? -5 : 0.06 + (1 - k * k) * b.h;
    sc.setScalar(k <= 0 ? 0.0001 : 1);
    q.setFromEuler(eu.set(k < 1 ? k * b.spin : 0, b.rot + k * b.spin, k < 1 ? k * b.spin * 0.6 : 0));
    rainIm.setMatrixAt(i, m4.compose(pos.set(b.x, y, b.z), q, sc));
  });
  rainIm.count = rain.length; rainIm.instanceMatrix.needsUpdate = true;
  if (rainT > RAIN.time + 1.5) { rainT = -1; rainIm.count = 0; }
}
const eu = new THREE.Euler();

export function init(ctx) {
  im = makeParticles(MAX);
  for (let i = 0; i < 4; i++) { const m = makeFlashRing(); m.visible = false; rings.push({ m, t: 1, size: F.ring.size }); ctx.scene.add(m); }
  rainIm = makeBillInstances(RAIN.count); playerRef = ctx.player;
  ctx.scene.add(im, rainIm);
  camRef = ctx.camera; hudRoot = document.getElementById('hud');
  for (let i = 0; i < 10; i++) {
    const el = document.createElement('div');
    el.style.cssText = 'position:absolute;display:none;font-family:system-ui,sans-serif;font-weight:900;pointer-events:none;white-space:nowrap;paint-order:stroke fill;will-change:transform,opacity;';
    hudRoot.appendChild(el); texts.push(el);
  }
  ctx.state.on('padBought', e => {
    if (e.travel && !playedLast) { playedLast = true; startRain(); }
    // compra: explosão colorida, anel duplo de onda
    PAD_COLORS.forEach((c, i) => burst(e.pos.x, e.pos.z, c, 10, { ring: i === 0, y: 0.5, up: 1.15 }));
    ringAt(e.pos.x, e.pos.z, 0xffe27a, F.ring.size * 0.7, 0.12);
    if (e.unlock.includes('oven')) config.chef.fires.forEach(f => burst(f.x, f.z, 0x7fd0ff, 16));
  });
  // nível: confete em volta do jogador + anel dourado
  ctx.state.on('levelUp', () => {
    const c = playerRef.group.position;
    for (let i = 0; i < 5; i++) burst(c.x + (Math.random() - 0.5) * 5, c.z + (Math.random() - 0.5) * 4, CONFETTI[i], 28, { ring: i === 0 });
    ringAt(c.x, c.z, 0xffd23a);
  });
  // moeda coletada: faíscas douradas; peixe tirado da água: respingo azul
  ctx.state.on('billPick', e => burst(e.x, e.z, 0xffd85a, F.sparkN, { ring: false, y: 0.2, spd: 0.55, up: 0.7, size: 0.5, grav: 7 }));
  ctx.state.on('tankPick', e => burst(e.x, e.z, 0x6cc8ff, F.splashN, { ring: false, y: 0.9, spd: 0.4, up: 0.8, size: 0.6 }));
  // peixe que o PESCADOR joga caindo no buraco (sem som, para não repetir o tempo todo)
  ctx.state.on('fisherSplash', e => burst(e.x, e.z, 0xbfe6ff, 6, { ring: false, y: 0.4, spd: 0.3, up: 0.8, size: 0.5 }));
  // cozido estragando: fumaça cinza subindo da pilha
  ctx.state.on('fishSpoiled', e => {
    const C = config.cookedPad;
    burst(C.x, C.z, 0x6e6e76, 10, { ring: false, y: 0.4 + Math.min(e.left, 30) * config.towerStep, spd: 0.25, up: 0.3, size: 1.8, grav: -1.5 });
  });
  // missão cumprida: confete
  ctx.state.on('missionEnd', e => {
    if (!e.ok) return;
    const c = playerRef.group.position;
    CONFETTI.forEach(col => burst(c.x, c.z, col, 10, { ring: false, y: 1 }));
  });
  ctx.state.on('moneyCollected', ({ auto }) => { if (!auto) squash.kick(J.coin); });
  ctx.state.on('fishTaken', () => squash.kick(J.fish));
  ctx.state.on('cookedTaken', () => squash.kick(J.fish));
  ctx.state.on('cropTaken', () => squash.kick(J.fish));
  ctx.state.on('cropPick', e => burst(e.x, e.z, new THREE.Color(e.color).getHex(), F.splashN, { ring: false, y: 0.5, spd: 0.35, up: 0.7, size: 0.55 }));
  ctx.state.on('padBought', () => squash.kick(J.buy));
  ctx.state.on('goldenSold', e => { squash.kick(J.sale); burst(e.x, e.z, 0xffd23a, 30, { ring: false }); });
  ctx.state.on('sale', e => { squash.kick(J.sale); burst(e.pos.x, e.pos.z, 0xffd85a, F.sparkN, SALE); });
  // VIP pagou: faíscas douradas, estrela subindo e "VIP +moedas" na tela
  for (let i = 0; i < 4; i++) { const s = makeEmoji('⭐'); s.visible = false; s.scale.set(0.9, 0.9, 1); ctx.scene.add(s); stars.push({ s, t: -1 }); }
  ctx.state.on('sale', e => {
    if (!e.vip) return;
    burst(e.pos.x, e.pos.z, 0xffd23a, 30, { ring: false });
    ringAt(e.pos.x, e.pos.z, 0xffd23a);
    const st = stars.find(o => o.t < 0) || stars[0];
    st.t = 0; st.x = e.pos.x; st.z = e.pos.z; st.s.visible = true;
    popText(e.pos.x, 2.4, e.pos.z, 'VIP +', { color: '#ffd23a', stroke: '#7a4a00', size: F.floatText.size + 6, coin: fmt(e.amount) });
  });
}

export function update(dt) {
  gameT += dt;
  const sq = squash.step(dt), base = config.scale.player;
  playerRef.body.scale.set(base * (1 + sq * 0.6), base * (1 - sq), base * (1 + sq * 0.6));
  if (!played5 && gameT >= RAIN.atSeconds) { played5 = true; startRain(); }
  updateRain(dt);
  for (const o of stars) {
    if (o.t < 0) continue;
    o.t += dt;
    if (o.t >= 1.2) { o.t = -1; o.s.visible = false; continue; }
    o.s.position.set(o.x, 2.3 + o.t * 1.4, o.z);
    o.s.scale.setScalar(0.9 * (1 + Math.sin(Math.min(1, o.t * 4) * Math.PI / 2) * 0.3) * (1 - Math.max(0, o.t - 0.8) / 0.4));
  }
  for (const r of rings) {
    if (r.t >= 1) { r.m.visible = false; continue; }
    r.t = Math.min(1, r.t + dt / F.ring.time);
    r.m.visible = r.t > 0 && r.t < 1;
    const k = Math.max(0, r.t), e = 1 - (1 - k) * (1 - k);   // ease-out
    r.m.scale.setScalar(0.5 + e * r.size); r.m.material.opacity = 0.9 * (1 - k);
  }
  for (let i = pn - 1; i >= 0; i--) {
    P.life[i] += dt; P.vy[i] -= P.grav[i] * dt;
    P.x[i] += P.vx[i] * dt; P.y[i] = Math.max(0.05, P.y[i] + P.vy[i] * dt); P.z[i] += P.vz[i] * dt;
    if (P.life[i] >= P.max[i]) { const l = --pn; if (i !== l) for (const k of KEYS) P[k][i] = P[k][l]; }
  }
  for (let i = 0; i < pn; i++) {
    sc.setScalar((1 - P.life[i] / P.max[i]) * (0.8 + P.k[i]) * P.size[i]); q.setFromAxisAngle(pos.set(0, 1, 0), P.life[i] * 6);
    im.setMatrixAt(i, m4.compose(pos.set(P.x[i], P.y[i], P.z[i]), q, sc));
    im.setColorAt(i, col.setHex(P.color[i]).lerp(white, P.k[i]));
  }
  im.count = pn; im.instanceMatrix.needsUpdate = true;
  if (im.instanceColor) im.instanceColor.needsUpdate = true;
}
