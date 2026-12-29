import * as THREE from 'three';
import { config } from './config.js';
import { makeHelper, makeFisher, makeRawFish } from './models.js';
import { kitchen, takeTankFish, deliverRaw, fly } from './stations.js';
import { helperMul } from './events.js';
import { speedBonus } from './village.js';
import * as crops from './crops.js';
import { napper, rest, pose, zzz } from './nap.js';

// Ajudantes: pescador (melhoria 'pescador': anima e joga peixes no buraco; o regen é somado em stations.tankRegen) e
// carregadores (melhoria 'carregador'): buscam o que falta na bancada (matérias-primas nos canteiros, peixe no tanque),
// até `cap` de cada item por viagem. Estados: idle -> go -> load (uma parada por item) -> toDrop -> unload -> toHome
const carriers = [];
let scene, fisher = null, time = 0;

const popScale = t => { const k = Math.min(1, t / 0.45); return k < 1 ? k * (1 + Math.sin(k * Math.PI) * 0.25) : 1; };

function addCarrier(i) {
  const model = makeHelper(crops.recipe), H = config.helpers.carrier;
  const home = H.homes[i];
  model.group.position.set(home.x, 0, home.z);
  scene.add(model.group);
  carriers.push({ i, model, home, state: 'idle', t: 0, plan: {}, held: {}, stops: [], heading: 0, moving: false, born: 0, nap: napper() });
}

// caminho reto até (tx,tz) com leve desvio lateral (sem colisão); true ao chegar
function moveTo(c, tx, tz, dt, speed) {
  const p = c.model.group.position, dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz), step = speed * dt;
  if (d <= step + 0.01) { p.x = tx; p.z = tz; c.moving = false; return true; }
  const side = Math.cos(time * 2.2 + c.i * 2) * config.helpers.carrier.wobble * dt * Math.min(1, d / 2);
  p.x += dx / d * step - dz / d * side; p.z += dz / d * step + dx / d * side;
  c.moving = true;
  c.heading = Math.atan2(dx, dz);
  return false;
}

const total = o => Object.values(o).reduce((a, n) => a + n, 0);
const show = c => c.model.setCarry(c.held.raw ?? 0, total(c.held) - (c.held.raw ?? 0));

/** o que este carregador vai buscar agora: { item: quantos } (vazio = nada a fazer) */
function plan(cap) {
  const want = {};
  for (const id of crops.recipe) {   // canteiro é longe: só vai quando vale meia carga
    const n = Math.min(cap, crops.short(id));
    if (n >= Math.ceil(cap / 2)) want[id] = n;
  }
  const inbound = carriers.reduce((a, o) => a + (o.plan.raw ?? 0), 0);   // já a caminho da bancada
  const fish = Math.min(cap, Math.floor(kitchen.tankStock), config.rawLimit - kitchen.rawStock - inbound);
  if (fish >= 1) want.raw = fish;
  return want;
}

function updateCarrier(c, dt, state) {
  const H = config.helpers.carrier, { speed, cap } = H;
  const pos = c.model.group.position;
  c.born += dt;
  c.model.group.scale.setScalar(popScale(c.born));
  switch (c.state) {
    case 'idle': {
      moveTo(c, c.home.x, c.home.z, dt, speed);
      if (Math.hypot(pos.x - c.home.x, pos.z - c.home.z) >= 0.3) break;
      const want = plan(cap);
      if (!total(want)) break;
      c.plan = want; c.held = {}; crops.book(c, want);
      c.stops = [...crops.recipe.filter(id => want[id]), ...(want.raw ? ['raw'] : [])];   // o tanque é o último: é o mais perto da bancada
      c.state = 'go';
      break;
    }
    case 'go': {
      const k = c.stops[0], s = k === 'raw' ? null : config.crops.spots[crops.recipe.indexOf(k)];
      if (moveTo(c, s ? s.x + (c.i ? 0.8 : -0.8) : c.home.x, s ? s.z + 1.5 : c.home.z, dt, speed)) { c.state = 'load'; c.t = 0; }
      break;
    }
    case 'load': {
      const k = c.stops[0];
      c.moving = false; c.t += dt;
      while (c.t >= H.loadStep && (c.held[k] ?? 0) < c.plan[k]) {
        c.t -= H.loadStep;
        if (k === 'raw') { if (!takeTankFish(1)) { c.plan.raw = c.held.raw ?? 0; break; } }   // tanque secou: leva o que pegou
        else if (!crops.harvest(k, pos.x, pos.z)) break;   // tudo rebrotando: espera
        c.held[k] = (c.held[k] ?? 0) + 1; show(c);
      }
      if ((c.held[k] ?? 0) >= c.plan[k]) { c.stops.shift(); c.state = c.stops.length ? 'go' : total(c.held) ? 'toDrop' : 'idle'; }
      break;
    }
    case 'toDrop':
      if (moveTo(c, H.drops[c.i].x, H.drops[c.i].z, dt, speed)) { c.state = 'unload'; c.t = 0; c.heading = 0; }
      break;
    case 'unload':
      c.t += dt;
      while (c.t >= H.dropStep && total(c.held) > 0) {
        c.t -= H.dropStep;
        const k = Object.keys(c.held).find(id => c.held[id] > 0), from = new THREE.Vector3(pos.x, 0.9, pos.z - 0.4);
        c.held[k]--; c.plan[k]--; show(c);
        if (k === 'raw') deliverRaw(from, 1, state); else crops.unload(k, from);
      }
      if (!total(c.held)) { c.plan = {}; crops.book(c, null); c.state = 'toHome'; }
      break;
    case 'toHome':
      if (moveTo(c, c.home.x, c.home.z, dt, speed)) c.state = 'idle';
      break;
  }
  // animação: vira para o destino, balança ao andar
  const b = c.model.body, d = Math.atan2(Math.sin(c.heading - b.rotation.y), Math.cos(c.heading - b.rotation.y));
  b.rotation.y += d * Math.min(1, dt * 10);
  b.position.y = c.moving ? Math.abs(Math.sin(time * 11 + c.i)) * 0.06 : 0;
}

// peixe visível da vara para dentro do buraco: mostra o que o PESCADOR faz (quem enche o tanque é o regen, em stations)
function toss(state) {
  const F = config.helpers.fisher, T = config.tank, k = ++fisher.tossed;
  const from = new THREE.Vector3(F.x + 1.2, 1.5, F.z - 0.3);
  const to = new THREE.Vector3(T.x - 0.6 + Math.sin(k * 2.4) * 1.1, 0.3, T.z + Math.sin(k * 1.7) * 1.8);
  const fish = makeRawFish(); fish.scale.setScalar(0.9); fish.rotation.y = k;
  fly(fish, from, to, () => state.emit('fisherSplash', { x: to.x, z: to.z }), 0.7, 1.3);
}

function updateFisher(dt, state) {
  const F = config.helpers.fisher;
  if (kitchen.tankStock < config.tank.stockMax - 0.5 && F.regen > 0 && (fisher.wait -= dt) <= 0) {
    fisher.wait = Math.min(F.toss[1], Math.max(F.toss[0], 1 / (F.regen * helperMul())));
    toss(state);
  }
  fisher.born += dt;
  fisher.model.group.scale.setScalar(popScale(fisher.born));
  const { rod, bob } = fisher.model;
  const bite = Math.pow(Math.max(0, Math.sin(time * 2.1)), 8);   // fisgada a cada ~3 s
  // tanque cheio há um tempo: cochila; só levanta quando baixa de 90% (sem ficar levantando a cada peixe tirado)
  const fill = kitchen.tankStock / config.tank.stockMax;
  fisher.full = fisher.full ? fill > 0.9 : kitchen.tankStock >= config.tank.stockMax - 0.5;
  const k = rest(fisher.nap, fisher.full, dt), awake = 1 - k;
  fisher.model.body.position.y = 0;
  pose(fisher.model.body, k, config.helpers.fisher.x, config.helpers.fisher.z);
  rod.rotation.x = -0.75 + k * 0.4 + (Math.sin(time * 1.4) * 0.04 - bite * 0.22) * awake;   // a vara baixa junto com o sono
  bob.position.set(0.3, 2.0 - k * 0.72 + (Math.sin(time * 2.4) * 0.03 - bite * 0.3) * awake, 1.87 + k * 0.43);
}

export function init(ctx) { scene = ctx.scene; }

export function update(dt, ctx) {
  const { state } = ctx;
  time += dt;
  if (state.unlocked.pescador && !fisher) {
    const model = makeFisher(), F = config.helpers.fisher;
    model.group.position.set(F.x, 0, F.z);
    model.body.rotation.y = Math.PI / 2;   // de frente para o tanque (+x)
    scene.add(model.group);
    fisher = { model, born: 0, wait: 0, tossed: 0, full: false, nap: napper() };
  }
  if (fisher && dt) updateFisher(dt, state);
  while (carriers.length < config.helpers.carrier.count) addCarrier(carriers.length);
  for (const c of carriers) {
    updateCarrier(c, dt * helperMul() * speedBonus(), state);
    const p = c.model.group.position;
    pose(c.model.body, rest(c.nap, c.state === 'idle' && !c.moving, dt), p.x, p.z);
  }
}
