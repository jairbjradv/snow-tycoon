import * as THREE from 'three';
import { config } from './config.js';
import { makeConveyor, joinConveyor, makeCookedFish, makeFishInstances } from './models.js';
import { kitchen, fly } from './stations.js';
import { crowds } from './customers.js';

// Esteiras de servir (pads 'serve' / 'serve2'): cozidos saem da plataforma COZIDO (kitchen.cooked--),
// andam até a bandeja da multidão que mais precisa e fazem tray.stock++ ao cair nela.
const belts = [];   // { i, belt, items[s], pending, t }
let main = null, fishOn;   // a 1ª esteira desenha todas (mesmo material e mesma velocidade); os peixes são um lote só
let scene, rr = 0, time = 0, hazardOn = false;
const tmpA = new THREE.Vector3(), tmpB = new THREE.Vector3(), mm = new THREE.Matrix4(), qq = new THREE.Quaternion(), yAxis = new THREE.Vector3(0, 1, 0), sc = new THREE.Vector3(0.7, 0.7, 0.7);

function build(i) {
  const path = config.serve.belts[i];
  const b = { i, belt: makeConveyor(path), items: [], pending: 0, t: 0, start: new THREE.Vector3(path[0].x, 0.25, path[0].z) };
  if (hazardOn) b.belt.setStyle('hazard');
  if (main) joinConveyor(main, b.belt);
  else {
    main = b.belt;
    fishOn = makeFishInstances('cooked', 24 * config.serve.belts.length); fishOn.frustumCulled = false; fishOn.count = 0;
    scene.add(main.group, fishOn);
  }
  belts[i] = b;
}

export function init(ctx) { scene = ctx.scene; }

/** há comida na esteira da barraca i (o atendente dela mexe os braços) */
export const feeding = i => !!belts[i] && belts[i].items.length + belts[i].pending > 0;

export function update(dt, ctx) {
  const { state } = ctx, S = config.serve;
  if (!state.unlocked.serve) return;
  time += dt;
  const hazard = !!state.unlocked.serve2, spd = hazard ? S.hazardSpeed : S.speed, itv = 1 / (hazard ? S.hazardRate : S.rate);
  config.crowds.forEach((cr, i) => { if (cr.active && !belts[i] && S.belts[i]) build(i); });

  for (const b of belts) {
    if (!b) continue;
    if (hazard && !hazardOn) b.belt.setStyle('hazard');
    b.belt.scroll(time * spd * 0.4);
    b.t = Math.min(b.t + dt, itv);
  }
  hazardOn = hazard;

  // distribuição: entre as esteiras prontas e não lotadas, primeiro as com fila esperando, depois a bandeja com menos peixes
  // (empate: rodízio). Bandeja sem fila também é abastecida, até config.full.tray.
  const load = b => kitchen.trays[b.i].stock + b.items.length + b.pending;
  const rank = b => (crowds[b.i]?.queue.length ? 0 : 1e6) + load(b);
  while (kitchen.cooked > 0) {
    let best = null;
    for (let k = 0; k < belts.length; k++) {
      const b = belts[(k + rr) % belts.length];
      if (!b || b.t < itv || load(b) >= config.full.tray) continue;
      if (!best || rank(b) < rank(best)) best = b;
    }
    if (!best) break;
    rr = (best.i + 1) % belts.length;
    best.t = 0; best.pending++; kitchen.cooked--;
    const P = config.cookedPad, fish = makeCookedFish(); fish.scale.setScalar(0.7);
    const from = tmpA.set(P.x, 0.5 + Math.min(kitchen.cooked, 20) * config.towerStep, P.z).clone();
    fly(fish, from, best.start, () => { best.pending--; best.items.push(0); }, S.hopTime, 0.6);
    state.emit('cookedServeStart', { crowd: best.i });
  }

  let n = 0;
  for (const b of belts) {
    if (!b) continue;
    for (let k = b.items.length - 1; k >= 0; k--) {
      b.items[k] += spd * dt;
      if (b.items[k] < b.belt.length) continue;
      b.items.splice(k, 1);
      const Y = config.crowds[b.i].tray, tray = kitchen.trays[b.i], fish = makeCookedFish();
      fish.scale.setScalar(0.7);
      const from = b.belt.pointAt(b.belt.length, new THREE.Vector3()); from.y = 0.25;
      b.pending++;   // em queda: ainda conta na carga da bandeja
      fly(fish, from, new THREE.Vector3(Y.x, 0.6, Y.z), () => { b.pending--; tray.stock++; state.emit('trayDelivered', { crowd: b.i, stock: tray.stock, belt: true }); }, S.dropTime, 0.35);
    }
    b.items.forEach(s => {
      b.belt.pointAt(s, tmpA); b.belt.pointAt(s + 0.1, tmpB);
      const ang = tmpB.distanceToSquared(tmpA) > 1e-6 ? Math.atan2(tmpB.x - tmpA.x, tmpB.z - tmpA.z) : 0;
      tmpA.y = 0.25;
      if (n < fishOn.instanceMatrix.count) fishOn.setMatrixAt(n++, mm.compose(tmpA, qq.setFromAxisAngle(yAxis, ang), sc));
    });
  }
  if (fishOn) { fishOn.count = n; fishOn.instanceMatrix.needsUpdate = true; }
}
