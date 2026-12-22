import * as THREE from 'three';
import { config } from './config.js';
import { makeHelper, makeFisher } from './models.js';
import { kitchen, takeTankFish, deliverRaw } from './stations.js';
import { helperMul } from './events.js';
import { speedBonus } from './village.js';

// Ajudantes: pescador (pad 'pescador', só anima; o regen é somado em stations.tankRegen) e
// carregadores (pads 'carregador' / 'carregador2'): tanque -> pega até `cap` peixes -> mesa/plataforma CRU.
// Estados do carregador: idle -> load -> toDrop -> unload -> toHome -> idle
const carriers = [];
let scene, fisher = null, time = 0;

const popScale = t => { const k = Math.min(1, t / 0.45); return k < 1 ? k * (1 + Math.sin(k * Math.PI) * 0.25) : 1; };

function addCarrier(i) {
  const model = makeHelper(), H = config.helpers.carrier;
  const home = H.homes[i];
  model.group.position.set(home.x, 0, home.z);
  scene.add(model.group);
  carriers.push({ i, model, home, state: 'idle', t: 0, n: 0, carry: 0, heading: 0, moving: false, born: 0 });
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

function updateCarrier(c, dt, state) {
  const H = config.helpers.carrier, p2 = !!state.unlocked.carregador2;
  const speed = H.speed * (p2 ? H.pad2.speedMul : 1), cap = H.cap + (p2 ? H.pad2.capAdd : 0);
  const pos = c.model.group.position;
  c.born += dt;
  c.model.group.scale.setScalar(popScale(c.born));
  switch (c.state) {
    case 'idle': {
      moveTo(c, c.home.x, c.home.z, dt, speed);
      const inbound = carriers.reduce((a, o) => a + o.carry, 0);   // já a caminho da mesa
      const free = config.rawLimit - kitchen.rawStock - inbound;   // respeita rawLimit como o jogador
      const want = Math.min(cap, Math.floor(kitchen.tankStock), free);
      if (want >= 1 && Math.hypot(pos.x - c.home.x, pos.z - c.home.z) < 0.3) { c.n = want; c.carry = 0; c.t = 0; c.state = 'load'; }
      break;
    }
    case 'load':
      c.moving = false; c.t += dt;
      while (c.t >= H.loadStep && c.carry < c.n) {
        c.t -= H.loadStep;
        if (takeTankFish(1)) { c.carry++; c.model.setCarry(c.carry); } else c.n = c.carry;   // tanque secou: leva o que pegou
      }
      if (c.carry >= c.n) c.state = c.carry > 0 ? 'toDrop' : 'idle';
      break;
    case 'toDrop':
      if (moveTo(c, H.drops[c.i].x, H.drops[c.i].z, dt, speed)) { c.state = 'unload'; c.t = 0; c.heading = 0; }
      break;
    case 'unload':
      c.t += dt;
      while (c.t >= H.dropStep && c.carry > 0) {
        c.t -= H.dropStep; c.carry--; c.model.setCarry(c.carry);
        deliverRaw(new THREE.Vector3(pos.x, 0.9, pos.z - 0.4), 1, state);
      }
      if (c.carry <= 0) c.state = 'toHome';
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

function updateFisher(dt) {
  fisher.born += dt;
  fisher.model.group.scale.setScalar(popScale(fisher.born));
  const { rod, bob } = fisher.model;
  const bite = Math.pow(Math.max(0, Math.sin(time * 2.1)), 8);   // fisgada a cada ~3 s
  rod.rotation.x = -0.75 + Math.sin(time * 1.4) * 0.04 - bite * 0.22;
  bob.position.y = 2.0 + Math.sin(time * 2.4) * 0.03 - bite * 0.3;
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
    fisher = { model, born: 0 };
  }
  if (fisher) updateFisher(dt);
  const want = state.unlocked.carregador2 ? 2 : state.unlocked.carregador ? 1 : 0;
  while (carriers.length < want) addCarrier(carriers.length);
  for (const c of carriers) updateCarrier(c, dt * helperMul() * speedBonus(), state);
}
