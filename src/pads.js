import { config } from './config.js';
import { makePad } from './models.js';
import { fly } from './stations.js';
import { fmt } from './state.js';
import * as THREE from 'three';

const payRate = cost => Math.max(config.padPayRate, cost / config.padPayTime);
const POP_TIME = 0.35;
const pads = [];   // { def, pad, left, acc, pop, done }
let cur = 0;       // índice da próxima plataforma (progressão: uma por vez)
let st = null;     // state (guardado no init)
let payAcc = 0;    // $ pagos que ainda não completaram a nota do topo da torre

// Aplica o efeito declarado em config.pads (chaves 'state.x', 'config.x' ou mais fundas, ex. 'config.wood.max')
function resolve(key) {
  const [ns, ...path] = key.split('.'), k = path.pop();
  return [path.reduce((o, p) => o[p], ns === 'state' ? st : config), k];
}
function applyEffect(e) {
  for (const [k, v] of Object.entries(e.add || {})) { const [o, n] = resolve(k); o[n] += v; }
  for (const [k, v] of Object.entries(e.mul || {})) { const [o, n] = resolve(k); o[n] *= v; }
  for (const k of e.round || []) { const [o, n] = resolve(k); o[n] = Math.round(o[n]); }
  for (const [k, v] of Object.entries(e.clamp || {})) { const [o, n] = resolve(k); o[n] = Math.min(o[n], v); }
  if (e.chefs) st.chefCount += e.chefs;
  if (e.crowd != null) config.crowds[e.crowd].active = true;
}

// silent = restauração do save: mesmo efeito, mas sem animação/som/toast (evento 'padRestored' em vez de 'padBought')
function buy(p, silent = false) {
  p.done = true;
  p.left = 0;
  applyEffect(p.def.effect);
  st.unlocked[p.def.id] = true;
  cur = pads.findIndex(o => !o.done);
  if (cur < 0) cur = pads.length;
  if (silent) { p.pad.group.visible = false; st.emit('padRestored', { id: p.def.id, pos: p.def.pos }); }
  else p.pop = 0;
  if (pads[cur]) pads[cur].pad.group.visible = true;   // só agora a próxima aparece
  if (!silent) st.emit('padBought', { id: p.def.id, label: p.def.label, pos: p.def.pos });
}

// ---- melhorias repetíveis (config.repeat): aparecem quando todos os pads fixos foram comprados ----
const reps = [];   // { def, pad, lv, left, acc, pop, hold }
const repCost = (def, lv) => Math.round(def.base * def.growth ** lv / 100) * 100;
const maxed = r => r.def.max != null && r.lv >= r.def.max;
function refreshRep(r) {
  r.pad.setLabel(`${r.def.label} ${maxed(r) ? 'MAX' : 'Nv' + (r.lv + 1)}`);
  r.pad.setText(maxed(r) ? '' : fmt(r.left, Math.ceil));
}
function buyRep(r, silent = false) {
  applyEffect(r.def.effect);
  r.lv++; r.acc = 0; r.left = repCost(r.def, r.lv);
  refreshRep(r);
  if (!silent) { r.pop = 0; r.hold = true; st.emit('padBought', { id: r.def.id, label: r.def.label, pos: r.def.pos, repeat: true }); }
}
// o que já foi pago continua pago, mesmo se o preço mudou: devolve quanto falta do preço atual
function carry(cost, oldCost, left) {
  const paid = oldCost - left;
  return paid > 0 && paid < cost ? cost - paid : cost;
}
/** níveis e valor restante de cada repetível (save) */
export const repeatState = () => Object.fromEntries(reps.map(r => [r.def.id, { lv: r.lv, left: r.left, cost: repCost(r.def, r.lv) }]));
export function restoreRepeat(data) {
  for (const r of reps) {
    const d = data?.[r.def.id];
    if (!d) continue;
    const lv = Math.min(Math.floor(d.lv) || 0, r.def.max ?? 200);
    while (r.lv < lv) buyRep(r, true);
    const [base, growth] = config.save.oldRepeat[r.def.id];   // save sem `cost`: preço da versão anterior
    const left = carry(r.left, d.cost ?? Math.round(base * growth ** lv / 10) * 10, d.left);
    if (left < r.left) { r.left = left; refreshRep(r); }
  }
}

/** ids dos pads comprados (na ordem de config.pads) */
export const boughtIds = () => pads.filter(p => p.done).map(p => p.def.id);
/** pad atual (ainda não comprado): id, quanto falta pagar e o preço */
export const progress = () => (pads[cur] ? { id: pads[cur].def.id, left: pads[cur].left, cost: pads[cur].def.cost } : null);
/** reaplica pads comprados sem cobrar e sem animação; `left` = restante do pad atual */
export function restore(ids, cur2) {
  for (const p of pads) if (ids.includes(p.def.id) && !p.done) buy(p, true);
  // por id (não só o atual): um pad novo inserido no meio da sequência não apaga o que já foi pago
  const c = cur2 && pads.find(p => p.def.id === cur2.id);
  if (c && !c.done && cur2.left > 0) { c.left = carry(c.def.cost, cur2.cost ?? config.save.oldCosts[c.def.id], cur2.left); c.pad.setText(fmt(c.left, Math.ceil)); }
}
/** próximo pad a comprar: { def } ou null (tutorial) */
export const current = () => (pads[cur] && !pads[cur].done ? pads[cur] : null);

export function init(ctx) {
  const { scene, state } = ctx;
  st = state;
  for (const def of config.pads) {
    const pad = makePad(def.icon || 'money', fmt(def.cost), 'gray', config.padSize, def.label);
    pad.group.position.set(def.pos.x, 0, def.pos.z);
    pad.group.visible = false;
    scene.add(pad.group);
    pads.push({ def, pad, left: def.cost, acc: 0, pop: -1, done: false });
  }
  if (pads[0]) pads[0].pad.group.visible = true;
  for (const def of config.repeat) {
    const pad = makePad(def.icon, fmt(def.base), 'gray', config.padSize, def.label);
    pad.group.position.set(def.pos.x, 0, def.pos.z);
    pad.group.visible = false;
    scene.add(pad.group);
    const r = { def, pad, lv: 0, left: repCost(def, 0), acc: 0, pop: -1, hold: false };
    refreshRep(r); reps.push(r);
  }
}

// debita do jogador e gasta a torre de notas; devolve true se o valor do pad mudou
function pay(p, rate, dt, player, state) {
  if (state.money < 1) { p.acc = 0; return false; }   // sem dinheiro: não acumula débito
  p.acc += rate * dt;
  const v = Math.min(Math.floor(p.acc), p.left, Math.floor(state.money));
  if (v < 1) return false;
  p.acc -= v; p.left -= v;
  state.addMoney(-v);
  // cada nota da torre nas costas voa até o pad quando seu valor é pago; a torre encolhe
  const stack = player.stack;
  if (stack.count('money') > 0) payAcc += v;
  while (stack.count('money') > 0 && payAcc >= stack.top('money').userData.value) {
    payAcc -= stack.top('money').userData.value;
    const from = stack.top('money').getWorldPosition(new THREE.Vector3());
    const bill = stack.pop('money');
    bill.scale.setScalar(config.moneyScale);
    fly(bill, from, new THREE.Vector3(p.def.pos.x, 0.3, p.def.pos.z), () => {}, config.payFlyTime, 1.0);
  }
  return true;
}

function updateReps(dt, player, state) {
  const open = pads.every(p => p.done), pp = player.group.position;
  if (open) state.tip('repeat');
  for (const r of reps) {
    const g = r.pad.group;
    g.visible = open;
    if (!open) continue;
    if (r.pop >= 0) {
      r.pop += dt / config.feel.pop.time;
      g.scale.setScalar(r.pop >= 1 ? 1 : 1 + config.feel.pop.amp * Math.exp(-3.5 * r.pop) * Math.sin(r.pop * 22));
      if (r.pop >= 1) r.pop = -1;
    }
    const on = Math.hypot(pp.x - r.def.pos.x, pp.z - r.def.pos.z) < config.padRadius;
    if (!on) { r.hold = false; continue; }
    if (r.hold || maxed(r)) continue;   // depois de comprar, é preciso sair e voltar
    if (pay(r, payRate(repCost(r.def, r.lv)), dt, player, state)) r.pad.setText(fmt(r.left, Math.ceil));
    if (r.left <= 0) buyRep(r);
  }
}

export function update(dt, ctx) {
  const { player, state } = ctx;
  const pp = player.group.position;

  // Animação de "pop" das plataformas pagas
  for (const p of pads) {
    if (p.pop < 0) continue;
    const g = p.pad.group, k = (p.pop += dt / config.feel.pop.time);
    if (k >= 1) { p.pop = -1; g.visible = false; g.scale.setScalar(1); g.position.y = 0; }
    else {   // pulo + escala elástica (mola amortecida) e encolhe no fim
      g.position.y = Math.sin(Math.min(1, k / 0.5) * Math.PI) * 0.9;
      const s = (1 + config.feel.pop.amp * Math.exp(-3.5 * k) * Math.sin(k * 22)) * (k > 0.8 ? 1 - (k - 0.8) / 0.2 : 1);
      g.scale.setScalar(Math.max(0.01, s));
    }
  }

  updateReps(dt, player, state);
  const p = pads[cur];
  if (!p || p.done || !p.pad.group.visible) return;
  if (Math.hypot(pp.x - p.def.pos.x, pp.z - p.def.pos.z) >= config.padRadius) return;
  if (pay(p, payRate(p.def.cost), dt, player, state)) p.pad.setText(fmt(p.left, Math.ceil));
  if (p.left <= 0) buy(p);
}
