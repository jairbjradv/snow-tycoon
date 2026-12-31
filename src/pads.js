import { config } from './config.js';
import { makeUpgradeField, coinIcon } from './models.js';
import { fly } from './stations.js';
import { fmt } from './state.js';
import * as up from './upgrades.js';
import { canMove } from './village.js';
import { bottomStack } from './hud.js';
import * as THREE from 'three';

// Melhorias: um mestre (um bicho) por melhoria, em fila junto à cerca de cima, cada um com o nome e um totem.
// Parado na frente paga o próximo nível; depois de comprar é preciso sair e voltar. Perto aparece o cartão com o efeito.
const payRate = cost => Math.max(config.padPayRate, cost / config.padPayTime);
const pads = [];   // { def, i, pos, paid, left, lv, acc, pop, dwell, hold, locked }
let field = null;
let st = null, card = null, cardKey = '';
let payAcc = 0;    // $ pagos que ainda não completaram a nota do topo da torre

const price = p => (up.maxed(p.def) ? 0 : up.cost(p.def));
// quanto falta = preço de agora (sobe a cada compra) - o que já foi pago; nível novo zera o pago
function sync(p) {
  if (p.lv !== up.lv(p.def.id)) { p.lv = up.lv(p.def.id); p.paid = 0; p.acc = 0; }
  p.left = up.maxed(p.def) ? 0 : Math.max(1, price(p) - p.paid);
}

function draw(p) {
  const d = p.def, max = up.maxLv(d), done = up.maxed(d), lock = done ? null : up.lock(d);
  p.locked = !!lock;
  field.lock(p.i, p.locked);
  const cost = p.left + p.paid;
  field.set(p.i, {
    style: done ? 'max' : lock ? 'locked' : 'gray',
    sub: `Nv ${up.lv(d.id)}/${max}`,
    text: done ? 'MÁX' : lock ? lock.short : fmt(p.left, Math.ceil),
    coin: !done && !lock,
    frac: done ? 1 : p.paid > 0 ? Math.round(100 * p.paid / cost) / 100 : 0,
  });
}

function buy(p) {
  const d = p.def, band = st.band, could = canMove(st), closed = pads.filter(o => o.locked);
  const unlock = up.raise(st, d.id);
  sync(p);
  p.pop = 0; p.hold = true;
  field.cheer(p.i);
  st.emit('padBought', { id: d.id, lv: p.lv, max: p.lv >= up.maxLv(d), label: d.label, pos: p.pos, unlock, travel: !could && canMove(st) });
  if (st.buys >= 2) st.tip('pace');   // uma vez só
  if (st.band > band) st.emit('tip', { text: config.demand.tip });
  for (const o of closed) if (o !== p && !up.lock(o.def)) st.emit('tip', { text: `Liberado: ${o.def.label}!` });
}

/** ladrilhos que dá para pagar agora: { id, pos, left, cost } (tutorial, admin e bot) */
export const open = () => pads.filter(p => !up.maxed(p.def) && !up.lock(p.def)).map(p => ({ id: p.def.id, pos: p.pos, left: p.left, cost: up.cost(p.def), label: p.def.label }));
/** o mais perto de quitar: o alvo da seta do tutorial */
export const current = () => open().sort((a, b) => a.left - b.left)[0] ?? null;

/** save: o que já foi pago do próximo nível de cada melhoria, com o preço da época */
export const snapshot = () => Object.fromEntries(pads.filter(p => !up.maxed(p.def) && p.paid > 0).map(p => [p.def.id, [p.left, p.left + p.paid]]));

/** restaura níveis (save novo) ou converte um save antigo; devolve { refund, free } */
export function restore(d) {
  let out = { refund: 0, free: false };
  if (d.nv) up.restore(d.nv, d.extra);
  else {
    const m = up.migrate(d);
    up.restore(m.nv, m.extra);
    out = m;
  }
  up.apply(st);
  for (const p of pads) {
    p.lv = -1; sync(p);
    const [left, cost] = d.falta?.[p.def.id] ?? [];
    // o que já foi pago continua pago, mesmo se o preço mudou; se o nível arredondou até o máximo, volta para o bolso
    if (cost > left && left > 0) {
      if (up.maxed(p.def)) out.refund += cost - left;
      else {   // preço que caiu abaixo do já pago: a sobra volta para o bolso e fica faltando 1 moeda
        p.paid = Math.min(cost - left, price(p) - 1);
        out.refund += cost - left - p.paid;
        sync(p);
      }
    }
    draw(p);
  }
  for (const id of Object.keys(st.unlocked)) st.emit('padRestored', { id });
  return out;
}

export function init(ctx) {
  const { scene, state } = ctx;
  st = state;
  up.apply(st);
  field = makeUpgradeField(config.upgrades.map(d => ({ id: d.id, label: d.label, does: d.does, icon: d.icon, ...config.padSlots[d.slot] })));
  scene.add(field.group);
  config.upgrades.forEach((def, i) => {
    const p = { def, i, pos: config.padSlots[def.slot], paid: 0, left: 0, lv: -1, acc: 0, pop: -1, dwell: 0, hold: false, locked: false };
    sync(p); draw(p); pads.push(p);
  });
  st.on('countryPaid', () => up.apply(st));   // lembrança nova (carga, passo)
  card = document.createElement('div');
  card.id = 'melhoria';
  card.style.cssText = 'display:none;width:max-content;max-width:86%;padding:8px 14px;border-radius:16px;background:rgba(16,30,62,.92);border:2px solid #ffcb3d;color:#fff;font:700 13px/1.3 system-ui,sans-serif;text-align:center;box-shadow:0 3px 10px rgba(0,0,0,.3);';
  bottomStack().prepend(card);
}

// debita do jogador e gasta a torre de notas
function pay(p, rate, dt, player, state) {
  if (state.money < 1) { p.acc = 0; return; }   // sem dinheiro: não acumula débito
  p.acc += rate * dt;
  const v = Math.min(Math.floor(p.acc), p.left, Math.floor(state.money));
  if (v < 1) return;
  p.acc -= v; p.left -= v; p.paid += v;
  state.addMoney(-v);
  // cada nota da torre nas costas voa até o ladrilho quando seu valor é pago; a torre encolhe
  const stack = player.stack;
  if (stack.count('money') > 0) payAcc += v;
  while (stack.count('money') > 0 && payAcc >= stack.top('money').userData.value) {
    payAcc -= stack.top('money').userData.value;
    const from = stack.top('money').getWorldPosition(new THREE.Vector3());
    const bill = stack.pop('money');
    bill.scale.setScalar(config.moneyScale);
    fly(bill, from, field.mouth(p.i), () => {}, config.payFlyTime, 1.0);
  }
}

function showCard(p) {
  let html = '';
  if (p) {
    const d = p.def, max = up.maxLv(d), lv = up.lv(d.id), done = up.maxed(d), lock = done ? null : up.lock(d);
    const head = done ? `${d.label} · Nv ${lv}/${max} · MÁX` : `${d.label} · Nv ${lv}→${lv + 1} · <img alt="moedas" src="${coinIcon()}" style="width:1em;height:1em;vertical-align:-0.15em;margin-right:2px">${fmt(p.left, Math.ceil)}`;
    html = `<div style="color:#ffe27a;font-weight:900">${head}</div><div>${up.effectText(d)}</div>${lock ? `<div style="color:#ffb3b3">🔒 ${lock.long}</div>` : ''}`;
  }
  if (html === cardKey) return;
  cardKey = html;
  card.style.display = html ? 'block' : 'none';
  card.innerHTML = html;
}

export function update(dt, ctx) {
  const { player, state } = ctx;
  const pp = player.group.position;
  let near = null, best = config.padInfoRadius;
  for (const p of pads) {
    sync(p);
    const dist = Math.hypot(pp.x - p.pos.x, pp.z - p.pos.z);
    if (p.pop >= 0) {   // pulo elástico da compra
      p.pop += dt / config.feel.pop.time;
      const k = p.pop >= 1 ? 1 : p.pop;
      field.pop(p.i, k >= 1 ? 1 : 1 + config.feel.pop.amp * Math.exp(-3.5 * k) * Math.sin(k * 22), k >= 1 ? 0 : Math.sin(Math.min(1, k / 0.5) * Math.PI) * 0.3);
      if (k >= 1) p.pop = -1;
    }
    if (dist < best) { best = dist; near = p; }
    if (dist >= config.padRadius) { p.dwell = 0; p.hold = false; }
    else {
      p.dwell += dt;
      if (!p.hold && p.dwell >= config.padDwell && !up.maxed(p.def) && !up.lock(p.def)) {
        pay(p, payRate(up.cost(p.def)), dt, player, state);
        if (p.left <= 0) buy(p);
      }
    }
    draw(p);   // só redesenha quando algo muda
  }
  if (near) field.near(near.i);
  field.tick(ctx.camera);
  showCard(near);
}
