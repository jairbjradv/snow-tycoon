import * as THREE from 'three';
import { config } from './config.js';
import { makeBill, makeBillInstances, makeChests, makeRegister } from './models.js';
import { fly } from './stations.js';
import { popText } from './fx.js';
import { fmt } from './state.js';
import { motion } from './feel.js';
import { allMaxed, def } from './upgrades.js';

const C = config.chest, R = config.register;
// um baú por barraca: value = moedas guardadas (save); incoming = parte ainda voando até ele; n = vendas guardadas
export const chests = config.crowds.map(c => ({ x: c.cash.x, z: c.cash.z, value: 0, incoming: 0, n: 0, lid: 0, open: 0 }));
/** moedas que já dá para recolher de um baú */
export const ready = c => c.value - c.incoming;

const views = [];     // malhas dos baús (mesma ordem)
const flights = [];   // moedas instanciadas em voo: { from, to, t, dur, arc, done }
let im, register, tCollect = 0, tAuto = 0, pending = 0;   // pending: já saiu do baú (à mão ou pela caixa) e ainda está voando (entra no save)
let burst = 0, burstIdle = 0, drainT = 0;   // soma do "+$" a mostrar
const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), pos = new THREE.Vector3(), sc = new THREE.Vector3(1, 1, 1), Y = new THREE.Vector3(0, 1, 0);

/** save: conteúdo de cada baú; o que está em voo vai junto no 1º (não se perde se fechar no meio do voo) */
export const snapshot = () => chests.map((c, i) => Math.round(c.value + (i ? 0 : pending)));
export function restore(list) {
  if (!Array.isArray(list)) return;   // save antigo: baús vazios
  chests.forEach((c, i) => {
    c.value = Number.isFinite(list[i]) && list[i] > 0 ? Math.floor(list[i]) : 0;
    c.incoming = 0; c.n = c.value ? C.maxCoins : 0;
  });
}

const throwCoin = (from, to, dur, arc, done, delay = 0) => flights.push({ from, to, t: -delay / dur, dur, arc, done });

/** jorro de moedas só de enfeite, junto da que leva o valor: sobem abertas e caem no baú em fila */
function spray(from, c, n) {
  const around = (v, d) => v + (Math.random() - 0.5) * d;
  for (let k = 0; k < n && flights.length < C.sprayMax; k++) {
    throwCoin(new THREE.Vector3(around(from.x, 1), from.y + Math.random() * 0.5, around(from.z, 1)), new THREE.Vector3(around(c.x, 0.3), C.mouthY, around(c.z, 0.2)),
      C.flyIn * (1.05 + Math.random() * 0.5), C.arc * (1.2 + Math.random() * 1.8), () => { c.open = C.lidTime; }, k * 0.035);
  }
}

export function init(ctx) {
  im = makeBillInstances(C.max);
  ctx.scene.add(im);
  const lote = makeChests(chests.length);
  ctx.scene.add(...lote.meshes);
  for (const [i, c] of chests.entries()) {
    const v = lote.make(i);
    v.group.position.set(c.x, 0, c.z);
    v.group.visible = false;
    ctx.scene.add(v.group);
    views.push(v);
  }
  register = makeRegister();
  register.group.position.set(R.x, 0, R.z);
  register.group.visible = false;
  ctx.scene.add(register.group);

  // a venda manda a moeda para dentro do baú da barraca
  ctx.state.on('sale', ({ amount, pos: from, crowd, vip }) => {
    const c = chests[crowd];
    c.value += amount; c.n = Math.min(C.maxCoins, c.n + 1);
    if (flights.length >= C.max) return;   // sem desenho: entra direto
    c.incoming += amount;
    throwCoin(new THREE.Vector3(from.x, from.y, from.z), new THREE.Vector3(c.x, C.mouthY, c.z), C.flyIn, C.arc, () => { c.incoming -= amount; c.open = C.lidTime; });
    if (!motion.reduce) spray(from, c, vip ? C.sprayVip : C.spray);
  });
  ctx.state.on('moneyCollected', ({ amount, auto }) => { if (!auto) { burst += amount; burstIdle = 0; } });
}

// "+moedas" flutuante (DOM) sobre o jogador
function floatText(player, amount) {
  const p = player.group.position;
  popText(p.x, 2.6, p.z, '+', { coin: fmt(amount) });   // pool de textos em fx.js (sem criar DOM por evento)
}

// encostou no baú: uma moeda por vez voa até o pinguim (a torre nas costas vai até moneyCap; o excesso soma na do topo)
function collect(ctx, c) {
  const { player, state } = ctx, stack = player.stack;
  const total = ready(c), n = Math.max(1, c.n), v = n > 1 ? Math.max(1, Math.round(total / n)) : total;
  c.value -= v; pending += v; c.n = c.value - c.incoming > 0 ? n - 1 : 0; c.open = C.lidTime;
  state.emit('billPick', { x: c.x, z: c.z });
  const mesh = makeBill(); mesh.userData.kind = 'money'; mesh.userData.value = v;
  mesh.scale.setScalar(config.moneyScale);
  const room = stack.canAccept('money', config.moneyCap);
  const idx = room ? stack.reserve('money') : config.moneyCap - 1;
  fly(mesh, new THREE.Vector3(c.x, C.mouthY, c.z), out => player.body.localToWorld(stack.slotLocal(idx, out, 'money')), m => {
    if (room) stack.push(m);
    else if (stack.top('money')) stack.top('money').userData.value += v;
    pending -= v;
    state.addMoney(v);
    state.emit('moneyCollected', { amount: v });
  }, C.flyTime, 0.5);
}

// caixa registradora: esvazia todos os baús; o dinheiro entra quando as moedas chegam nela
function autoCollect(state) {
  const to = new THREE.Vector3(R.x, register.mouthY, R.z);
  let sum = 0, delay = 0;
  chests.forEach(c => {
    const v = ready(c);
    if (v <= 0) return;
    const n = Math.min(R.autoCoins, Math.max(1, c.n), v), part = Math.floor(v / n);
    c.value -= v; c.n = 0; c.open = C.lidTime; pending += v; sum += v;
    for (let k = 0; k < n; k++, delay += R.stagger) {
      const amount = k ? part : v - part * (n - 1);
      throwCoin(new THREE.Vector3(c.x, C.mouthY, c.z), to, R.flyTime, R.arc, () => {
        pending -= amount;
        state.addMoney(amount);
        state.emit('moneyCollected', { amount, auto: true });
        register.ring();
      }, delay);
    }
  });
  if (sum > 0) popText(R.x, 2.4, R.z, '+', { coin: fmt(sum) });
}

export function update(dt, ctx) {
  const { player, state } = ctx;
  const pp = player.group.position, stack = player.stack;
  tCollect = Math.min(tCollect + dt, C.interval);

  if (tCollect >= C.interval) {
    const c = chests.find(o => ready(o) > 0 && Math.hypot(o.x - pp.x, o.z - pp.z) < C.collectRadius);
    if (c) { tCollect = 0; collect(ctx, c); }
  }

  const intervals = def('caixa').intervals, lv = Math.min(state.registerLv, intervals.length);
  register.group.visible = lv > 0;
  if (lv > 0) {
    register.tick(dt);
    tAuto += dt;
    if (tAuto >= intervals[lv - 1]) { tAuto = 0; autoCollect(state); }
  }

  // fim do jogo: tudo no máximo, a torre de notas não tem para onde ir -> as notas vão embora sozinhas
  if (allMaxed()) {
    drainT += dt;
    if (drainT >= 0.07 && stack.count('money') > 0) {
      drainT = 0;
      const from = stack.top('money').getWorldPosition(new THREE.Vector3()), bill = stack.pop('money');
      bill.scale.setScalar(config.moneyScale);
      fly(bill, from, new THREE.Vector3(pp.x, 4.2, pp.z), () => {}, 0.5, 1.2);
    }
  }

  // moedas em voo (instanciadas: um só desenho)
  let n = 0;
  for (let i = flights.length - 1; i >= 0; i--) {
    const f = flights[i];
    f.t += dt / f.dur;
    if (f.t >= 1) { flights.splice(i, 1); f.done(); continue; }
    if (f.t < 0 || n >= C.max) continue;   // ainda na fila para sair
    pos.lerpVectors(f.from, f.to, f.t); pos.y += Math.sin(f.t * Math.PI) * f.arc;
    q.setFromAxisAngle(Y, f.t * 9);
    im.setMatrixAt(n++, m4.compose(pos, q, sc));
  }
  im.count = n; im.instanceMatrix.needsUpdate = true;

  chests.forEach((c, i) => {
    const v = views[i];
    v.group.visible = config.crowds[i].active;
    if (!v.group.visible) return;
    c.open = Math.max(0, c.open - dt);
    c.lid += ((c.open > 0 ? 1 : 0) - c.lid) * Math.min(1, dt * 14);
    const shown = ready(c);
    v.set(c.lid, shown > 0, shown > 0 ? fmt(shown) : '');
  });

  if (burst > 0) {
    burstIdle += dt;
    if (burstIdle >= config.floatText.delay) { floatText(player, burst); burst = 0; }
  }
}
