import { config } from './config.js';
import { makeSnowfall } from './models.js';
import { renderer } from './world.js';

// Eventos curtos, um por vez: nevasca, hora dourada e cardume. Só mexem em preço, ajudantes e tanque
// (nunca na chegada de clientes). Os outros sistemas leem saleMul / helperMul / regenAdd.
const E = config.events, F = E.flakes;
export const ev = { cur: null, left: 0, age: 0, wait: null, last: '' };
export const saleMul = () => ev.cur?.priceMul ?? 1;
export const helperMul = () => ev.cur?.helperMul ?? 1;
export const regenAdd = () => ev.cur?.regenAdd ?? 0;

const nextWait = () => E.gap[0] + Math.random() * (E.gap[1] - E.gap[0]);
let pts, chip, time = 0, shown = '', ctxRef;
const seed = Array.from({ length: F.max }, () => [Math.random(), Math.random(), Math.random()]);

export function start(type) {
  if (!type) {
    const pool = Object.keys(E.types).filter(t => t !== ev.last);
    type = pool[Math.floor(Math.random() * pool.length)];
  }
  const d = E.types[type], fl = F[type];
  ev.cur = { type, ...d }; ev.left = d.time; ev.age = 0; ev.last = type; ev.wait = null; shown = '';
  pts.material.color.setHex(fl.color);
  pts.material.size = fl.size * (renderer?.getPixelRatio() || 1);
  pts.geometry.setDrawRange(0, fl.n);
  ctxRef.state.emit('eventStart', { type });
}

function stop() { ev.cur = null; pts.visible = false; chip.style.display = 'none'; }

// flocos em caixa que se repete: em volta do jogador (neve/brilho) ou sobre o buraco de pesca (bolhas)
function moveFlakes(player) {
  const fl = F[ev.cur.type], fish = ev.cur.type === 'cardume', T = config.tank;
  const cx = fish ? T.x : player.group.position.x, cz = fish ? T.z : player.group.position.z - 3;
  const w = fish ? T.w : F.spread, d = fish ? T.d : F.spread, h = fish ? 2.2 : F.height;
  const a = pts.geometry.attributes.position.array;
  for (let i = 0; i < fl.n; i++) {
    const [sx, sy, sz] = seed[i];
    const y = ((sy * h - time * fl.fall * (0.8 + sx * 0.4)) % h + h) % h;
    const x = (((sx * w + time * fl.wind + Math.sin(time * 1.6 + sz * 9) * 0.3) % w) + w) % w;
    a[i * 3] = cx - w / 2 + x; a[i * 3 + 1] = y + 0.15; a[i * 3 + 2] = cz - d / 2 + sz * d;
  }
  pts.geometry.attributes.position.needsUpdate = true;
  pts.visible = true;
}

// aviso (3,5 s, com a explicação) que encolhe para nome + cronômetro, logo abaixo da barra do HUD
function drawChip() {
  const big = ev.age < 3.5, sec = Math.ceil(ev.left);
  const key = `${ev.cur.type}:${big}:${sec}`;
  if (key === shown) return;
  shown = key;
  const t = `0:${String(sec).padStart(2, '0')}`;
  chip.style.display = 'block';
  chip.innerHTML = big
    ? `<div style="font-size:17px">${ev.cur.icon} ${ev.cur.name}! ${t}</div><div style="font-size:12px">${ev.cur.hint}</div>`
    : `${ev.cur.icon} ${ev.cur.name} ${t}`;
}

export function init(ctx) {
  ctxRef = ctx;
  pts = makeSnowfall(F.max);
  ctx.scene.add(pts);
  chip = document.createElement('div');
  chip.id = 'evento';
  chip.style.cssText = 'display:none;position:absolute;left:50%;transform:translateX(-50%);top:calc(env(safe-area-inset-top) + 124px);padding:4px 14px;border-radius:14px;background:rgba(16,30,62,.85);border:2px solid #6fe0d6;color:#fff;font:900 13px system-ui,sans-serif;text-align:center;white-space:nowrap;pointer-events:none;';
  document.getElementById('hud').appendChild(chip);
  window.__events = { ev, start, stop };
}

export function update(dt, { state, player, modal }) {
  if (modal || !dt) return;   // painel aberto: o relógio do evento não corre
  time += dt;
  if (!ev.cur) {
    if (Object.keys(state.unlocked).length < E.unlockPads) return;
    ev.wait ??= nextWait();
    ev.wait -= dt;
    if (ev.wait <= 0) start();
    return;
  }
  ev.left -= dt; ev.age += dt;
  if (ev.left <= 0) return stop();
  moveFlakes(player);
  drawChip();
}
