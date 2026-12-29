import * as THREE from 'three';
import { config } from './config.js';
import { makeWoodpile, makeWoodLabel, makeLog, makeZoneRing, makeLumberjack } from './models.js';
import { fly, dropTop } from './stations.js';
import { helperMul } from './events.js';
import { speedBonus, usesWood } from './village.js';
import { napper, rest, pose } from './nap.js';

// Lenha (pad 'oven'): cada forno tem sua reserva; o chef só assa se houver toras (chef.js usa burn()).
// O jogador pega toras na pilha e leva à frente do forno; o pad 'lenhador' faz isso sozinho.
const W = config.wood;
export const wood = {
  fuel: config.chef.fires.map(() => W.start),
  pending: config.chef.fires.map(() => 0),   // toras em voo até o forno
};
/** gasta uma fornada no forno i; false = sem lenha */
export function burn(i) {
  if (wood.fuel[i] < W.perBatch) return false;
  wood.fuel[i] -= W.perBatch;
  return true;
}

let scene, built = null, jack = null, tTake = 0, tDrop = 0, time = 0;
const zone = i => ({ x: config.chef.fires[i].x, z: config.chef.fires[i].z + W.zoneDz });
const room = i => Math.max(0, Math.floor(W.max - wood.fuel[i] - wood.pending[i]));

function build() {
  const P = W.pile, pile = makeWoodpile(), ring = makeZoneRing(P.radius, 0xd9a066);
  pile.group.position.set(P.x, 0, P.z); ring.position.set(P.x, 0.02, P.z);
  scene.add(pile.group, ring);
  built = { labels: config.chef.fires.map(f => { const l = makeWoodLabel(); l.sprite.position.set(f.x, 2.75, f.z); l.sprite.visible = false; scene.add(l.sprite); return l; }) };
}

// tora voa de `from` até o forno i
function feed(i, from) {
  const z = zone(i), m = makeLog(); m.scale.setScalar(0.7);
  wood.pending[i]++;
  fly(m, from, new THREE.Vector3(z.x, 0.6, z.z - 0.4), () => { wood.pending[i]--; wood.fuel[i] = Math.min(W.max, wood.fuel[i] + 1); });
}

export function init(ctx) { scene = ctx.scene; }

export function update(dt, ctx) {
  const { player, state } = ctx;
  if (!usesWood(state)) return;
  if (!built) { build(); state.tip('wood'); }
  time += dt;
  const n = Math.min(state.chefCount, wood.fuel.length), p = player.group.position, stack = player.stack, P = W.pile;
  const near = (x, z, r) => Math.hypot(p.x - x, p.z - z) < r;
  let need = 0;
  for (let i = 0; i < n; i++) need += room(i);
  tTake = Math.min(tTake + dt, W.takeInterval); tDrop = Math.min(tDrop + dt, W.dropInterval);

  if (near(P.x, P.z, P.radius)) {
    player.ring.visible = true;
    // só pega o que ainda cabe nos fornos (nunca sobra tora presa nas costas)
    if (tTake >= W.takeInterval && stack.canAccept('wood', Math.min(state.carryCap, need))) {
      tTake = 0;
      const idx = stack.reserve('wood'), m = makeLog(); m.scale.setScalar(0.7);
      fly(m, new THREE.Vector3(P.x, 0.9, P.z), out => player.body.localToWorld(stack.slotLocal(idx, out, 'wood')), x => { stack.push(x); state.emit('woodTaken', { count: stack.count('wood') }); });
    }
  }
  if (stack.count('wood') > 0 && tDrop >= W.dropInterval) {
    for (let i = 0; i < n; i++) {
      const z = zone(i);
      if (!near(z.x, z.z, W.zoneRadius) || room(i) < 1) continue;
      tDrop = 0; player.ring.visible = true; wood.pending[i]++;
      dropTop(player, 'wood', new THREE.Vector3(z.x, 0.6, z.z - 0.4), () => { wood.pending[i]--; wood.fuel[i] = Math.min(W.max, wood.fuel[i] + 1); state.emit('woodDelivered', { oven: i }); });
      break;
    }
    if (need <= 0 && stack.count('wood') > 0 && tDrop >= W.dropInterval) {   // fornos cheios: a sobra volta sozinha para a pilha
      tDrop = 0; dropTop(player, 'wood', new THREE.Vector3(P.x, 0.9, P.z), () => {});
    }
  }

  built.labels.forEach((l, i) => {
    l.sprite.visible = i < n;
    if (i < n) l.set(Math.ceil(wood.fuel[i]), W.max);
  });
  updateJack(dt * helperMul() * speedBonus(), state, n);
  if (jack) {
    const at = jack.model.group.position;
    pose(jack.model.body, rest(jack.nap, jack.state === 'idle' && !jack.moving, dt), at.x, at.z);
  }
}

// ---- lenhador: idle -> load -> go -> unload -> back ----
function walk(j, tx, tz, dt) {
  const p = j.model.group.position, dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz), s = W.helper.speed * dt;
  if (d <= s + 0.01) { p.x = tx; p.z = tz; j.moving = false; return true; }
  p.x += dx / d * s; p.z += dz / d * s; j.moving = true; j.model.body.rotation.y = Math.atan2(dx, dz);
  return false;
}

function updateJack(dt, state, n) {
  if (!state.unlocked.lenhador) return;
  const H = W.helper;
  if (!jack) {
    const model = makeLumberjack(); model.group.position.set(H.home.x, 0, H.home.z); scene.add(model.group);
    jack = { model, state: 'idle', t: 0, carry: 0, n: 0, oven: 0, moving: false, nap: napper() };
  }
  const j = jack;
  switch (j.state) {
    case 'idle': {
      walk(j, H.home.x, H.home.z, dt);
      let low = 0;
      for (let i = 1; i < n; i++) if (wood.fuel[i] < wood.fuel[low]) low = i;
      const want = Math.min(H.cap, room(low));
      if (!j.moving && want >= Math.min(H.cap, Math.floor(W.max / 2))) { j.oven = low; j.n = want; j.t = 0; j.state = 'load'; }
      break;
    }
    case 'load':
      j.t += dt;
      while (j.t >= H.loadStep && j.carry < j.n) { j.t -= H.loadStep; j.model.setCarry(++j.carry); }
      if (j.carry >= j.n) j.state = 'go';
      break;
    case 'go': {
      const z = zone(j.oven);
      if (walk(j, z.x, z.z + 0.6, dt)) { j.state = 'unload'; j.t = 0; j.model.body.rotation.y = Math.PI; }
      break;
    }
    case 'unload':
      j.t += dt;
      while (j.t >= H.dropStep && j.carry > 0) {
        j.t -= H.dropStep; j.model.setCarry(--j.carry);
        const p = j.model.group.position;
        feed(j.oven, new THREE.Vector3(p.x, 0.9, p.z - 0.4));
      }
      if (j.carry <= 0) j.state = 'idle';
      break;
  }
  j.model.body.position.y = j.moving ? Math.abs(Math.sin(time * 11)) * 0.06 : 0;
}
