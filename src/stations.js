import * as THREE from 'three';
import { config } from './config.js';
import { makeTank, makeTankLabel, makePad, makeCrate, makeConveyor, makeTable, makeRawFish, makeCookedFish, makeFishInstances, makeZoneRing } from './models.js';
import { helperMul, regenAdd } from './events.js';
import { spring } from './feel.js';

// Estado compartilhado da cozinha (lido por chef.js, customers.js, hud.js)
export const kitchen = {
  tankStock: config.tank.stockMax,   // peixes no tanque (float; recarrega sozinho, esvazia ao pegar)
  rawStock: 0,       // crus na plataforma CRU (fila do chef)
  rawClaimed: 0,     // crus já reservados por chefs a caminho
  cooked: 0,         // cozidos na plataforma COZIDO
  // uma bandeja por multidão: stock (cozidos esperando atendimento) e alert (0..1 pisca vermelho, escrito por customers.js)
  trays: config.crowds.map(() => ({ stock: 0, alert: 0 })),
};

let scene;

// ---- voos curtos (item de A até B, destino pode ser dinâmico) ----
const flights = [];
const tmpV = new THREE.Vector3();
/** to: Vector3 ou fn(out)->Vector3. onDone(mesh) é chamado ao chegar (o mesh já foi removido da cena). */
export function fly(mesh, from, to, onDone, dur = config.fishFlyTime, arc = 0.8) {
  mesh.position.copy(from);
  scene.add(mesh);
  flights.push({ mesh, from: from.clone(), to, onDone, t: 0, dur, arc });
}

// ---- pilha visual (InstancedMesh) de peixes: grade ou torre (cols=rows=1). redFrom: índices >= ficam vermelhos ----
function makePile(kind, cx, cz, max, o) {
  const im = makeFishInstances(kind, max);
  scene.add(im);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(o.scale, o.scale, o.scale), p = new THREE.Vector3();
  const white = new THREE.Color(1, 1, 1), red = new THREE.Color(1, 0.25, 0.25);
  const per = o.cols * o.rows;
  const pile = {
    max, shown: -1, redFrom: Infinity,
    slot(i, out) {
      const k = i % per, layer = Math.floor(i / per);
      return out.set(cx + (k % o.cols - (o.cols - 1) / 2) * o.dx, o.y0 + layer * o.dy, cz + (Math.floor(k / o.cols) - (o.rows - 1) / 2) * o.dz);
    },
    setCount(n, redFrom = Infinity) {
      n = Math.min(n, max);
      if (n === this.shown && redFrom === this.redFrom) return;
      this.shown = n; this.redFrom = redFrom;
      for (let i = 0; i < n; i++) {
        this.slot(i, p);
        e.set(0, Math.PI / 2 + (o.tower ? (i % 2) * 0.5 : 0) + Math.sin(i * 12.9) * 0.15, 0); q.setFromEuler(e);
        im.setMatrixAt(i, m.compose(p, q, s));
        im.setColorAt(i, i >= redFrom ? red : white);
      }
      im.count = n; im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
    },
  };
  return pile;
}

let tank, tankLabel, rawPad, rawPile, cookedPile, belt, beltFish, table, tablePile, falling = 0;   // falling: crus em queda da esteira até a mesa
const crates = [], trayPiles = [], trayRings = [];
const beltItems = [];
const stallPop = [];   // mola de cada barraca (pulinho na venda)
const tmpSlot = new THREE.Vector3();
let tEmpty = 0, tTank = 0, tRaw = 0, tCooked = 0, tTray = 0, beltT = 0, time = 0, beltStyle = 'blue';

export function init(ctx) {
  scene = ctx.scene;
  const T = config.tank, R = config.rawPad, C = config.cookedPad;

  tank = makeTank(T.w, T.d, T.fishCount);
  tank.group.position.set(T.x, 0, T.z);
  const ring = makeZoneRing(T.zone.radius, 0x7fd0ff); ring.position.set(T.zone.x, 0.02, T.zone.z);
  tankLabel = makeTankLabel(); tankLabel.sprite.position.set(T.x, 3.3, T.z);
  scene.add(tank.group, ring, tankLabel.sprite);

  rawPad = makePad('raw', '', 'blue', R.size); rawPad.group.position.set(R.x, 0, R.z);
  const cookedPad = makePad('cooked', '', 'blue', C.size); cookedPad.group.position.set(C.x, 0, C.z);
  scene.add(rawPad.group, cookedPad.group);
  const tower = { cols: 1, rows: 1, dx: 0, dz: 0, dy: config.towerStep, y0: 0.12, scale: 0.75, tower: true };
  rawPile = makePile('raw', R.x, R.z, R.displayMax, tower);
  cookedPile = makePile('cooked', C.x, C.z, C.displayMax, tower);

  belt = makeConveyor(config.conveyor.path, undefined, config.conveyor.lift);
  belt.group.visible = false;
  beltFish = makeFishInstances('raw', 24);
  scene.add(belt.group, beltFish);

  const TB = config.table;
  table = makeTable(TB.w, TB.d, TB.h);
  table.group.position.set(TB.x, 0, TB.z);
  table.group.visible = false;
  scene.add(table.group);
  tablePile = makePile('raw', TB.x, TB.z, TB.displayMax, { cols: 3, rows: 3, dx: 0.75, dz: 0.42, dy: 0.14, y0: TB.h + 0.08, scale: 0.6 });

  config.crowds.forEach((cr, i) => {
    const Y = cr.tray, crate = makeCrate();
    crate.group.position.set(Y.x, 0, Y.z);
    const r = makeZoneRing(Y.radius, 0xffe27a); r.position.set(Y.x, 0.02, Y.z);
    scene.add(crate.group, r);
    crates.push(crate); trayRings.push(r);
    trayPiles.push(makePile('cooked', Y.x, Y.z, Y.displayMax, { cols: 2, rows: 3, dx: 0.8, dz: 0.38, dy: 0.1, y0: 0.14, scale: 0.6 }));
    stallPop.push(spring(24, 9));
  });
  ctx.state.on('sale', e => stallPop[e.crowd].kick(config.juice.stall));
}

const inRange = (p, x, z, r) => Math.hypot(p.x - x, p.z - z) < r;

// Retira o item do topo da pilha `kind` do jogador e o faz voar até `to`
export function dropTop(player, kind, to, onDone) {
  const top = player.stack.top(kind);
  const from = top.getWorldPosition(new THREE.Vector3());
  const quat = top.getWorldQuaternion(new THREE.Quaternion());
  const mesh = player.stack.pop(kind);
  mesh.scale.setScalar(0.8);
  mesh.quaternion.copy(quat);
  fly(mesh, from, to, onDone);
}

/** recarga do tanque em peixes/s: base * pads 'pesca' + pescador */
export function tankRegen(state) {
  return config.tank.regen * state.regenMul + (state.unlocked.pescador ? config.helpers.fisher.regen * helperMul() : 0) + regenAdd();
}
/** retira até n peixes inteiros do estoque do tanque; devolve quantos saíram (0 = vazio) */
export function takeTankFish(n = 1) {
  const k = Math.min(n, Math.floor(kitchen.tankStock + 1e-6));
  if (k > 0) kitchen.tankStock -= k;
  return Math.max(0, k);
}
/** ajudante entrega n crus: cada um voa de `from` até a mesa/torre CRU e soma rawStock ao pousar */
export function deliverRaw(from, n, state) {
  const R = config.rawPad;
  for (let k = 0; k < n; k++) {
    const idx = kitchen.rawStock + k;
    const to = state.unlocked.belt ? tablePile.slot(Math.min(idx, tablePile.max - 1), new THREE.Vector3()) : new THREE.Vector3(R.x, 0.5 + Math.min(idx, 20) * config.towerStep, R.z);
    const fish = makeRawFish(); fish.scale.setScalar(0.8);
    fly(fish, from, to, () => { kitchen.rawStock++; state.emit('rawDelivered', { stock: kitchen.rawStock, helper: true }); });
  }
}

export function update(dt, ctx) {
  const { player, state } = ctx;
  time += dt;
  kitchen.tankStock = Math.min(config.tank.stockMax, kitchen.tankStock + tankRegen(state) * dt);
  const p = player.group.position, stack = player.stack, I = config.fishTakeInterval, D = config.deliverInterval;
  tTank = Math.min(tTank + dt, I); tCooked = Math.min(tCooked + dt, I);
  tRaw = Math.min(tRaw + dt, D); tTray = Math.min(tTray + dt, D);
  let inZone = false;

  // alvo dinâmico do voo até a pilha do jogador (slot de índice idx)
  const stackSlot = (idx, k) => out => player.body.localToWorld(stack.slotLocal(idx, out, k));

  // 1) Tanque: pega peixe cru (até carryCap, independe das outras pilhas)
  const Z = config.tank.zone;
  const canRaw = stack.canAccept('raw', state.carryCap);
  if (inRange(p, Z.x, Z.z, Z.radius)) {
    inZone = true;
    if (canRaw && tTank >= I && takeTankFish(1)) {
      tTank = 0;
      const fish = makeRawFish(), idx = stack.reserve('raw');
      const from = new THREE.Vector3(tank.group.position.x + (Math.random() - 0.5) * (tank.w - 1), 1.0, tank.group.position.z + (Math.random() - 0.5) * (tank.d - 1));
      fish.scale.setScalar(0.8);
      fly(fish, from, stackSlot(idx, 'raw'), m => { stack.push(m); state.emit('fishTaken', { count: stack.count('raw'), kind: 'raw' }); });
      state.emit('tankPick', { x: from.x, z: from.z });   // respingo na água (fx.js)
    }
  }
  // rede pisca vermelha quando não dá para pegar mais (cru cheio ou tanque vazio)
  const tankEmpty = kitchen.tankStock < 1;
  tEmpty = Math.max(0, tEmpty - dt);
  if (tankEmpty && canRaw && tEmpty <= 0 && inRange(p, Z.x, Z.z, Z.radius)) { tEmpty = 1.2; state.emit('tankEmpty'); }
  tank.setAlert(inRange(p, Z.x, Z.z, Z.radius + 0.6) && (!canRaw || tankEmpty) ? 0.5 + 0.5 * Math.sin(time * 14) : 0);
  tank.setFill(kitchen.tankStock / config.tank.stockMax);
  tankLabel.set(Math.floor(kitchen.tankStock), config.tank.stockMax, kitchen.tankStock < config.tank.stockMax * 0.2);

  // 2) Plataforma CRU: descarrega crus -> rawStock do chef
  const R = config.rawPad;
  if (inRange(p, R.x, R.z, R.radius)) {
    inZone = true;
    if (stack.count('raw') > 0 && tRaw >= D) {
      tRaw = 0;
      const dropTo = state.unlocked.belt ? tablePile.slot(Math.min(kitchen.rawStock, tablePile.max - 1), new THREE.Vector3()) : new THREE.Vector3(R.x, 0.5 + Math.min(kitchen.rawStock, 20) * config.towerStep, R.z);
      dropTop(player, 'raw', dropTo, () => { kitchen.rawStock++; state.emit('rawDelivered', { stock: kitchen.rawStock }); });
    }
  }

  // 3) Plataforma COZIDO: pega cozidos (até carryCap)
  const C = config.cookedPad;
  if (inRange(p, C.x, C.z, C.radius)) {
    inZone = true;
    if (stack.canAccept('cooked', state.carryCap) && kitchen.cooked > 0 && tCooked >= I) {
      tCooked = 0;
      const idx = stack.reserve('cooked');
      const from = cookedPile.slot(Math.min(kitchen.cooked, cookedPile.max) - 1, new THREE.Vector3());
      kitchen.cooked--;
      const fish = makeCookedFish(); fish.scale.setScalar(0.8);
      fly(fish, from, stackSlot(idx, 'cooked'), m => { stack.push(m); state.emit('cookedTaken', { count: stack.count('cooked'), kind: 'cooked' }); });
    }
  }

  // 4) Bandejas: descarrega cozidos na bandeja em que o jogador está -> atende aquela multidão
  config.crowds.forEach((cr, i) => {
    crates[i].group.visible = trayRings[i].visible = cr.active;
    if (!cr.active) return;
    const Y = cr.tray, tray = kitchen.trays[i];
    crates[i].setAlert(tray.alert * (0.5 + 0.5 * Math.sin(time * 12)));
    const q = stallPop[i].step(dt);
    crates[i].group.scale.set(1 + q * 0.5, 1 - q, 1 + q * 0.5);
    if (inRange(p, Y.x, Y.z, Y.radius)) {
      inZone = true;
      if (stack.count('cooked') > 0 && tTray >= D && tray.stock < config.full.tray) {
        tTray = 0;
        dropTop(player, 'cooked', new THREE.Vector3(Y.x, 0.6, Y.z), () => { tray.stock++; state.emit('trayDelivered', { crowd: i, stock: tray.stock }); });
      }
    }
  });
  player.ring.visible = inZone;

  // 5) Esteira (pad 'belt'): peixes andam do tanque até a plataforma CRU sem o jogador
  const hazard = !!state.unlocked.hazard;
  if (state.unlocked.belt) {
    if (!belt.group.visible) { belt.group.visible = true; rawPad.group.visible = false; table.group.visible = true; }
    if (hazard && beltStyle !== 'hazard') { beltStyle = 'hazard'; belt.setStyle('hazard'); }
    const B = config.conveyor, spd = hazard ? B.hazardSpeed : B.speed, itv = hazard ? B.hazardInterval : B.interval;
    belt.scroll(time * spd * 0.4);
    beltT += dt;
    if (beltT >= itv && kitchen.rawStock + beltItems.length + falling < config.rawLimit && takeTankFish(1)) { beltT = 0; beltItems.push(0); }
    for (let i = beltItems.length - 1; i >= 0; i--) {
      beltItems[i] += spd * dt;
      if (beltItems[i] >= belt.length) {   // fim da esteira: o peixe cai na mesa (estoque sobe quando pousa)
        beltItems.splice(i, 1); falling++;
        const fish = makeRawFish(); fish.scale.setScalar(0.7); fish.rotation.y = Math.PI / 2;
        const from = belt.pointAt(belt.length, new THREE.Vector3()); from.y = 0.2 + config.conveyor.lift;
        const to = tablePile.slot(Math.min(kitchen.rawStock + falling - 1, tablePile.max - 1), new THREE.Vector3());
        fly(fish, from, to, () => { falling--; kitchen.rawStock++; state.emit('rawDelivered', { stock: kitchen.rawStock, belt: true }); }, config.table.fallTime, config.table.fallArc);
      }
    }
    const mm = new THREE.Matrix4(), qq = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2), sc = new THREE.Vector3(0.7, 0.7, 0.7);
    beltItems.forEach((s, i) => { belt.pointAt(s, tmpSlot); tmpSlot.y = 0.2 + config.conveyor.lift; beltFish.setMatrixAt(i, mm.compose(tmpSlot, qq, sc)); });
    beltFish.count = beltItems.length; beltFish.instanceMatrix.needsUpdate = true;
  }

  // voos
  for (let i = flights.length - 1; i >= 0; i--) {
    const f = flights[i];
    f.t += dt / f.dur;
    const k = Math.min(f.t, 1), to = typeof f.to === 'function' ? f.to(tmpV) : f.to;
    f.mesh.position.lerpVectors(f.from, to, k);
    f.mesh.position.y += Math.sin(k * Math.PI) * f.arc;
    if (f.t >= 1) { scene.remove(f.mesh); flights.splice(i, 1); f.onDone(f.mesh); }
  }

  const over = kitchen.rawStock > config.rawLimit;
  rawPad.setStyle(over ? 'red' : 'blue');
  table.setAlert(over ? 0.5 + 0.5 * Math.sin(time * 10) : 0);
  if (state.unlocked.belt) { rawPile.setCount(0); tablePile.setCount(kitchen.rawStock, config.rawLimit); }
  else rawPile.setCount(kitchen.rawStock, config.rawLimit);
  cookedPile.setCount(kitchen.cooked);
  trayPiles.forEach((tp, i) => tp.setCount(kitchen.trays[i].stock));
}
