import * as THREE from 'three';
import { config } from './config.js';
import { makeChef, makeStation, makeBubble, bubbleMaterial, makeCheck, makeRawFish, makeCookedFish } from './models.js';
import { kitchen, fly } from './stations.js';
import { wood, burn } from './firewood.js';
import * as crops from './crops.js';
import { usesWood } from './village.js';

// Chef: idle -> toRaw -> toFire -> cook -> toCooked -> (deposita) -> idle
const chefs = [];
let scene, time = 0, st, flying = 0;   // flying: assados em voo até a plataforma

function addChef(i) {
  const C = config.chef, f = C.fires[i % C.fires.length];
  const model = makeChef(), bubble = makeBubble('alert'), check = makeCheck();
  const oven = !!st.unlocked.oven, fire = makeStation(oven);
  fire.group.position.set(f.x, 0, f.z);
  const fireStand = { x: f.x + C.fireStandDx, z: f.z + C.fireStandDz }, face = Math.atan2(f.x - fireStand.x, f.z - fireStand.z);
  model.group.position.set(fireStand.x, 0, fireStand.z);
  model.body.scale.setScalar(config.scale.chef);
  bubble.position.set(0, 2.75, 0);
  check.position.set(0, 2.85, 0); check.visible = false;
  model.group.add(bubble, check);
  scene.add(model.group, fire.group);
  chefs.push({
    i, model, fire, bubble, check, checkT: 0, isOven: oven, f, fireStand, face,
    rawStand: C.rawStands[i % C.rawStands.length],
    cookedStand: C.cookedStands[i % C.cookedStands.length],
    state: 'idle', t: 0, heading: face, moving: false, hold: null,
  });
}

function turnTo(c, target, dt) {
  const d = Math.atan2(Math.sin(target - c.heading), Math.cos(target - c.heading));
  c.heading += d * (1 - Math.exp(-config.chef.turnRate * dt));
  c.model.body.rotation.y = c.heading;
}

function moveTo(c, tx, tz, dt) {
  const p = c.model.group.position, dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz), step = config.chef.speed * dt;
  if (d <= step + 0.01) { p.x = tx; p.z = tz; c.moving = false; return true; }
  p.x += dx / d * step; p.z += dz / d * step;
  c.moving = true;
  turnTo(c, Math.atan2(dx, dz), dt);
  return false;
}

function hold(c, mesh) {
  if (c.hold) c.model.hand.remove(c.hold);
  c.hold = mesh;
  if (mesh) { mesh.position.set(0, 0, 0); mesh.rotation.set(0, 0, 0); mesh.scale.setScalar(0.7); c.model.hand.add(mesh); }
}

// pad 'oven': troca a fogueira pelo forno-máquina
function upgradeFire(c) {
  scene.remove(c.fire.group);
  c.fire = makeStation(true);
  c.fire.group.position.set(c.f.x, 0, c.f.z);
  scene.add(c.fire.group);
  c.isOven = true;
}

// plataforma e barracas lotadas: ninguém começa outro lote (evita peixe assado sobrando às centenas)
function stallsFull() {
  const n = config.chef.batch, cooking = chefs.reduce((a, c) => a + (c.state === 'idle' ? 0 : c.n), 0);
  return kitchen.cooked + flying + cooking + n > config.spoil.limit
    && config.crowds.every((cr, i) => !cr.active || kitchen.trays[i].stock >= config.full.tray - n);
}

function updateChef(c, dt, state) {
  if (state.unlocked.oven && !c.isOven) upgradeFire(c);
  c.checkT = Math.max(0, c.checkT - dt);
  c.check.visible = c.checkT > 0;
  if (c.check.visible) c.check.position.y = 2.85 +(1 - c.checkT / config.chef.checkTime) * 0.3;
  switch (c.state) {
    case 'idle':
      if (kitchen.rawStock - kitchen.rawClaimed > 0 && crops.free() > 0 && !stallsFull()) {
        c.n = Math.min(config.chef.batch, kitchen.rawStock - kitchen.rawClaimed, crops.free());   // cozinha em lote, só com a receita completa
        kitchen.rawClaimed += c.n; crops.claim(c.n); c.state = 'toRaw'; c.checkT = config.chef.checkTime;
      }
      else if (moveTo(c, c.fireStand.x, c.fireStand.z, dt)) turnTo(c, c.face, dt);
      break;
    case 'toRaw':
      if (moveTo(c, c.rawStand.x, c.rawStand.z, dt)) {
        kitchen.rawStock -= c.n; kitchen.rawClaimed -= c.n; crops.consume(c.n);
        hold(c, makeRawFish());
        c.state = 'toFire';
      }
      break;
    case 'toFire':
      if (moveTo(c, c.fireStand.x, c.fireStand.z, dt)) c.state = 'light';
      break;
    case 'light':   // forno a lenha: sem toras o chef espera (balão de alerta)
      turnTo(c, c.face, dt);
      if (!usesWood(state) || burn(c.i)) { c.state = 'cook'; c.t = 0; state.emit('cookStart', { chef: c.i }); }
      break;
    case 'cook':
      turnTo(c, c.face, dt);
      c.t += dt;
      if (c.t >= config.cookTime) { hold(c, makeCookedFish()); c.state = 'toCooked'; }
      break;
    case 'toCooked':
      if (moveTo(c, c.cookedStand.x, c.cookedStand.z, dt)) {
        const mesh = c.hold, from = mesh.getWorldPosition(new THREE.Vector3());
        c.hold = null; c.model.hand.remove(mesh); mesh.scale.setScalar(0.7);
        const P = config.cookedPad;
        for (let k = 0; k < c.n; k++) {
          const m = k === 0 ? mesh : makeCookedFish();
          if (k) m.scale.setScalar(0.7);
          flying++;
          fly(m, from, new THREE.Vector3(P.x + (Math.random() - 0.5) * 0.6, 0.5, P.z + (Math.random() - 0.5) * 0.6), () => { flying--; kitchen.cooked++; state.emit('cooked', { stock: kitchen.cooked }); });
        }
        c.state = 'idle';
      }
      break;
  }
  // animação
  const cooking = c.state === 'cook';
  c.model.arm.rotation.x = cooking ? -0.5 + Math.sin(time * 12 + c.i) * 0.6 : c.moving ? Math.sin(time * 10) * 0.35 : 0;
  c.model.body.position.y = c.moving ? Math.abs(Math.sin(time * 12 + c.i)) * 0.06 : 0;
  const out = usesWood(state) && !cooking && wood.fuel[c.i] < config.wood.perBatch;
  c.fire.tick(time + c.i, cooking ? 1 : out ? -1 : 0);
  const full = c.state === 'idle' && stallsFull();
  if (full) state.tip('full');
  const lack = c.state === 'idle' && kitchen.rawStock - kitchen.rawClaimed > 0 ? crops.missing() : null;   // tem peixe, falta ingrediente
  c.bubble.material = bubbleMaterial(full ? 'full' : out ? 'nowood' : lack ? `crop:${lack}` : 'alert');
  c.bubble.visible = full || out || !!lack || (c.state === 'idle' && kitchen.rawStock - kitchen.rawClaimed <= 0);
  if (c.bubble.visible) c.bubble.position.y = 2.75 +Math.sin(time * 4 + c.i) * 0.06;
}

export function init(ctx) {
  scene = ctx.scene; st = ctx.state;
  for (let i = 0; i < ctx.state.chefCount; i++) addChef(i);
}

export function update(dt, ctx) {
  time += dt;
  while (chefs.length < ctx.state.chefCount) addChef(chefs.length);
  for (const c of chefs) updateChef(c, dt, ctx.state);
}
