import * as THREE from 'three';
import { config } from './config.js';
import { makeBill, makeBillInstances } from './models.js';
import { fly } from './stations.js';
import { popText } from './fx.js';
import { fmt } from './state.js';

const F = config.floorBills;
export const bills = [];    // notas no chão: { x, z, rot, value, from, t, arrived }
let im, camera, hudRoot, mergeIdx = 0, tCollect = 0;
let burst = 0, burstIdle = 0, drainT = 0;   // soma do "+$" a mostrar
const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), pos = new THREE.Vector3(), sc = new THREE.Vector3(1, 1, 1), Y = new THREE.Vector3(0, 1, 0);

export function init(ctx) {
  camera = ctx.camera;
  hudRoot = document.getElementById('hud');
  im = makeBillInstances(F.max);
  ctx.scene.add(im);
  // a venda solta uma nota espalhada no chão perto da bandeja da multidão
  ctx.state.on('sale', ({ amount, pos: from, crowd }) => {
    if (bills.length >= F.max) { bills[mergeIdx++ % bills.length].value += amount; return; }
    const c = config.crowds[crowd].cash, a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * F.scatterR;
    bills.push({ x: c.x + Math.cos(a) * r, z: c.z + Math.sin(a) * r, rot: Math.random() * Math.PI, value: amount, from: new THREE.Vector3(from.x, from.y, from.z), t: 0, arrived: false });
  });
  ctx.state.on('moneyCollected', ({ amount }) => { burst += amount; burstIdle = 0; });
}

// "+moedas" flutuante (DOM) sobre o jogador
function floatText(player, amount) {
  const p = player.group.position;
  popText(p.x, 2.6, p.z, '+', { coin: fmt(amount) });   // pool de textos em fx.js (sem criar DOM por evento)
}

export function update(dt, ctx) {
  const { player, state } = ctx;
  const pp = player.group.position, stack = player.stack;
  tCollect = Math.min(tCollect + dt, F.interval);

  // voo da nota até o chão
  for (const b of bills) {
    if (b.arrived) continue;
    b.t += dt / F.flyIn;
    if (b.t >= 1) b.arrived = true;
  }

  // jogador passa por cima: recolhe para a torre verde nas costas (coluna própria, até moneyCap)
  if (tCollect >= F.interval && stack.canAccept('money', config.moneyCap)) {
    let best = -1, bd = F.collectRadius;
    bills.forEach((b, i) => { if (!b.arrived) return; const d = Math.hypot(b.x - pp.x, b.z - pp.z); if (d < bd) { bd = d; best = i; } });
    if (best >= 0) {
      tCollect = 0;
      const b = bills.splice(best, 1)[0], idx = stack.reserve('money');
      state.emit('billPick', { x: b.x, z: b.z });
      const mesh = makeBill(); mesh.userData.kind = 'money'; mesh.userData.value = b.value;
      mesh.scale.setScalar(config.moneyScale);
      fly(mesh, new THREE.Vector3(b.x, 0.1, b.z), out => player.body.localToWorld(stack.slotLocal(idx, out, 'money')), m => {
        stack.push(m);
        state.addMoney(b.value);
        state.emit('moneyCollected', { amount: b.value });
      }, F.flyTime, 0.5);
    }
  }

  // fim do jogo: sem mais pads, a torre de notas não tem para onde ir -> as notas vão embora sozinhas
  if (config.pads.every(d => state.unlocked[d.id])) {
    drainT += dt;
    if (drainT >= 0.07 && stack.count('money') > 0) {
      drainT = 0;
      const from = stack.top('money').getWorldPosition(new THREE.Vector3()), bill = stack.pop('money');
      bill.scale.setScalar(config.moneyScale);
      fly(bill, from, new THREE.Vector3(pp.x, 4.2, pp.z), () => {}, 0.5, 1.2);
    }
  }

  // render instanciado
  bills.forEach((b, i) => {
    const k = Math.min(b.t, 1);
    pos.set(b.from.x + (b.x - b.from.x) * k, b.from.y + (0.06 - b.from.y) * k + Math.sin(k * Math.PI) * 0.6, b.from.z + (b.z - b.from.z) * k);
    q.setFromAxisAngle(Y, b.rot);
    im.setMatrixAt(i, m4.compose(pos, q, sc));
  });
  im.count = bills.length; im.instanceMatrix.needsUpdate = true;

  if (burst > 0) {
    burstIdle += dt;
    if (burstIdle >= config.floatText.delay) { floatText(player, burst); burst = 0; }
  }
}
