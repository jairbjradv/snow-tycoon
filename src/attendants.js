import * as THREE from 'three';
import { config } from './config.js';
import { makeAttendants } from './models.js';
import { kitchen, cookedStack } from './stations.js';
import { helperMul } from './events.js';
import { speedBonus } from './village.js';
import { lv, def } from './upgrades.js';
import { stallDef } from './album.js';
import { feeding } from './serve.js';
import { napper, rest, zzz } from './nap.js';

// Um bicho em cada barraca aberta, desde o começo: atende (pulinho a cada venda) e usa um avatar do álbum (escolhe no
// álbum). Buscar comida é a melhoria ATENDENTE: da mesa pronta até a barraca. Com a esteira de SERVIR ele fica no lugar,
// operando a esteira. Os 4 são uma malha só; a comida na mão usa as instâncias da torre de cozidos (sem draw a mais).
const A = config.attendants;
let model = null, looks = '', time = 0;
const list = A.spots.map((s, i) => ({ i, x: s.x, z: s.z, yaw: 0, phase: i * 2, walk: 0, state: 'idle', t: 0, carry: 0, hop: 0, feed: 0, nap: napper() }));
const flying = [];   // { crowd, from, to, t }

export function init(ctx) {
  model = makeAttendants(list.length);
  ctx.scene.add(model.mesh);
  ctx.state.on('fishServed', e => { const a = list[e.crowd]; if (a) { a.hop = A.hopTime; a.nap.still = 0; } });
}

/** cozidos a caminho da barraca i (na mão ou no ar): contam na lotação da bandeja */
const inbound = i => list[i].carry + flying.filter(f => f.crowd === i).length;
/** tudo o que saiu da mesa e ainda não chegou: o save devolve à mesa, para nada sumir ao recarregar */
export const held = () => list.reduce((n, a) => n + a.carry, flying.length);

function walk(a, x, z, dt, speed) {
  const dx = x - a.x, dz = z - a.z, d = Math.hypot(dx, dz), s = speed * dt;
  if (d <= s + 0.01) { a.x = x; a.z = z; return true; }
  a.x += dx / d * s; a.z += dz / d * s; a.yaw = Math.atan2(dx, dz);
  a.walk = 1; a.phase += dt * 11;
  return false;
}
const face = (a, x, z, dt) => { const d = Math.atan2(x - a.x, z - a.z) - a.yaw; a.yaw += Math.atan2(Math.sin(d), Math.cos(d)) * Math.min(1, dt * 8); };

function update1(a, dt, state) {
  const i = a.i, cr = config.crowds[i], tray = kitchen.trays[i], spot = A.spots[i], pick = A.picks[i], belt = !!state.unlocked.serve;
  const level = lv('atendente'), table = def('atendente'), cap = table.cap[level], speed = (table.speed[level] || table.speed[1]) * helperMul() * speedBonus();
  a.walk = 0; a.t += dt;
  switch (a.state) {
    case 'idle':
      if (!walk(a, spot.x, spot.z, dt, speed)) break;
      face(a, belt ? config.cookedPad.x : cr.queue.x, belt ? config.cookedPad.z : cr.queue.z, dt);
      if (level && !belt && kitchen.cooked > 0 && tray.stock + inbound(i) < Math.max(cap, A.keep)) a.state = 'go';
      break;
    case 'go':
      if (walk(a, pick.x, pick.z, dt, speed)) { a.state = 'take'; a.t = 0; }
      break;
    case 'take': {
      face(a, config.cookedPad.x, config.cookedPad.z, dt);
      const room = config.full.tray - tray.stock - inbound(i);
      if (a.carry < cap && room > 0 && kitchen.cooked > 0) {
        if (a.t >= A.loadStep) { a.t = 0; a.carry++; kitchen.cooked--; }
      } else a.state = a.carry ? 'back' : 'idle';
      break;
    }
    case 'back':
      if (walk(a, spot.x, spot.z, dt, speed)) { a.state = 'give'; a.t = 0; }
      break;
    case 'give':
      face(a, cr.tray.x, cr.tray.z, dt);
      if (a.carry > 0 && a.t >= A.dropStep) {
        a.t = 0; a.carry--;
        flying.push({ crowd: i, from: new THREE.Vector3(a.x, 1.0, a.z), to: new THREE.Vector3(cr.tray.x, 0.6, cr.tray.z), t: 0 });
      }
      if (a.carry <= 0) a.state = 'idle';
      break;
  }
}

const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), sc = new THREE.Vector3(0.7, 0.7, 0.7), white = new THREE.Color(1, 1, 1);

export function update(dt, ctx) {
  const { state } = ctx;
  time += dt;
  const defs = list.map(a => stallDef(a.i)), key = defs.map(d => d.id).join();
  if (key !== looks) { looks = key; model.setLooks(defs); }
  const pile = cookedStack(), mesh = pile.mesh;
  mesh.count = Math.max(0, pile.shown);
  const put = (x, y, z, yaw) => {
    if (mesh.count >= mesh.instanceMatrix.count) return;
    q.setFromEuler(e.set(0, yaw, 0));
    mesh.setColorAt(mesh.count, white);
    mesh.setMatrixAt(mesh.count++, m.compose(p.set(x, y, z), q, sc));
  };
  for (const a of list) {
    const on = config.crowds[a.i].active;
    if (on && dt) update1(a, dt, state);
    a.hop = Math.max(0, a.hop - dt);
    const hop = a.hop > 0 ? Math.sin(Math.PI * a.hop / A.hopTime) * 0.16 : 0;
    // na esteira: braços à frente, mexendo, enquanto há comida na esteira dele
    a.feed = feeding(a.i) ? A.beltHold : Math.max(0, a.feed - dt);
    const work = a.feed > 0 ? 0.55 + 0.45 * Math.sin(time * 7 + a.i * 2) : 0;
    // contratado (ou com esteira) e sem nada para levar nem vender: senta atrás da barraca e cochila
    const hired = lv('atendente') > 0 || state.unlocked.serve;
    const k = rest(a.nap, on && !!hired && a.state === 'idle' && !a.walk && a.feed === 0, dt);
    if (k > 0.9) zzz(a.x, 1.9, a.z);
    model.set(a.i, a.x, a.z, a.yaw, on ? A.scale : 0, a.phase, a.walk, a.carry ? 1 : work, hop - k * (A.sit - 0.03 * Math.sin(time * 2.2 + a.i)));
    for (let k = 0; on && k < a.carry; k++) put(a.x + Math.sin(a.yaw) * 0.36, 0.55 + hop + k * 0.11, a.z + Math.cos(a.yaw) * 0.36, a.yaw + Math.PI / 2);
  }
  for (let k = flying.length - 1; k >= 0; k--) {
    const f = flying[k];
    f.t += dt;
    const u = Math.min(1, f.t / A.throwTime);
    if (u >= 1) {
      flying.splice(k, 1);
      const tray = kitchen.trays[f.crowd];
      tray.stock++;
      state.emit('trayDelivered', { crowd: f.crowd, stock: tray.stock, helper: true });
      continue;
    }
    p.lerpVectors(f.from, f.to, u);
    put(p.x, p.y + Math.sin(Math.PI * u) * 0.6, p.z, u * 4);
  }
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
}
