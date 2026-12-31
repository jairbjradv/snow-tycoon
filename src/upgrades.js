import { config } from './config.js';
import { village, look, perk, costRange, maxLv, recount, peso, nivel } from './village.js';
export { maxLv };

// Níveis das melhorias (config.upgrades). Os números do jogo são sempre recalculados a partir dos níveis (apply),
// nunca acumulados: assim o save só precisa dos níveis. Os ladrilhos no campo ficam em pads.js.
export const levels = {};   // id -> nível comprado neste destino
let extra = 1;              // save antigo com PREÇO repetido além do nível máximo: a sobra continua valendo
// valores de partida, lidos antes de qualquer apply
const BASE = { price: config.salePrice, spawn: config.customerSpawnInterval, rawLimit: config.rawLimit };

export const def = id => config.upgrades.find(d => d.id === id);
export const lv = id => levels[id] || 0;
export const maxed = d => lv(d.id) >= maxLv(d);
/** não há o que comprar nela: com a esteira de servir o atendente já fica na barraca */
const moot = d => d.id === 'atendente' && lv('servir') > 0;
export const allMaxed = () => config.upgrades.every(d => maxed(d) || moot(d));
export const niveis = () => config.upgrades.reduce((a, d) => a + lv(d.id), 0);
/** níveis na escala antiga (um nível de 5 conta 2): é o que mede o ritmo do jogo */
export const altura = () => config.upgrades.reduce((a, d) => a + lv(d.id) * peso(d), 0);

/** a altura que encarece as outras compras: as de 5 níveis (`peso`) não contam */
export const alturaPreco = () => config.paceFactor * config.upgrades.reduce((a, d) => a + (d.peso ? 0 : lv(d.id)), 0);

const nice = v => { const p = 10 ** Math.max(0, Math.floor(Math.log10(v)) - 1); return Math.round(v / p) * p; };
/** ritmo: cada nível comprado encarece todas as melhorias, para uma bolada não comprar uma dúzia de uma vez */
export function pace(n) {
  const P = config.pace;
  let i = 0;
  while (i < P.length - 2 && n >= P[i + 1][0]) i++;
  const [a, va] = P[i], [b, vb] = P[i + 1];
  return va * (vb / va) ** ((n - a) / (b - a));
}
/** preço do próximo nível na altura `n` (vilas seguintes cobram mais, pouco no começo e muito no fim).
 *  As de 5 níveis encarecem com tudo o que se comprou; as outras, só com as compras das outras.
 *  Nível que vale 2 custa os dois antigos somados, um depois do outro. */
export function cost(d, level = lv(d.id), n = d.peso ? altura() : alturaPreco()) {
  const w = peso(d), top = maxLv(d) * w, [a, b] = costRange();
  let total = 0;
  for (let i = 0; i < w; i++) {
    const L = level * w + i;
    const base = (d.costs ? d.costs[Math.min(L, d.costs.length - 1)] : d.base * config.upgradeGrowth ** L) * pace(n + i);
    total += nice(base * (a + (b - a) * Math.min(1, L / Math.max(1, top - 1))));
  }
  return total;
}

/** o que falta para comprar o próximo nível: { short, long } ou null */
export function lock(d) {
  if (moot(d)) return { short: 'JÁ TEM ESTEIRA', long: 'A esteira de servir já leva a comida: o atendente fica na barraca operando.' };
  for (const [id, n, alt] of d.need?.[lv(d.id) + 1] ?? []) {
    if (id === 'buys') {   // o que vier primeiro, níveis ou altura: nada do que já abriu volta a trancar
      if (niveis() < n && altura() < alt) return { short: `${n} NÍVEIS`, long: `Compre ${n} níveis no total (você tem ${niveis()}).` };
    } else if (lv(id) < n) return { short: `${def(id).label} Nv${n}`, long: `Precisa de ${def(id).label} nível ${n}.` };
  }
  return null;
}
/** frase do efeito do próximo nível (no máximo: do último) */
export const effectText = d => d.text(d, Math.min(maxLv(d), lv(d.id) + 1), config);

/** faixa de demanda pelo total de níveis */
export const bandAt = n => config.demand.bands.reduce((a, b, i) => (n >= b.at ? i : a), 0);

/** recalcula tudo a partir dos níveis */
export function apply(state) {
  const at = (id, key, fallback = 0) => def(id)?.[key][lv(id)] ?? fallback;
  const carryPerk = village.owned.reduce((a, id) => a + (look(id).souvenir?.carry ?? 0), 0);
  state.carryCap = at('carga', 'carry') + carryPerk;
  config.fishTakeInterval = config.deliverInterval = at('carga', 'interval');
  state.speedMul = at('velocidade', 'speed') * perk('speed');
  state.regenMul = at('pesca', 'regen');
  config.tank.stockMax = at('pesca', 'stock');
  config.cookTime = at('forno', 'cook') * (look().cook ?? 1);
  config.chef.batch = at('forno', 'batch');
  config.wood.max = at('forno', 'wood');
  config.salePrice = BASE.price * at('preco', 'mul') * extra;
  state.registerLv = lv('caixa');
  state.chefCount = 1 + lv('chef2');
  config.rawLimit = Math.max(BASE.rawLimit, config.chef.batch * state.chefCount * 2);
  state.niveis = niveis();
  state.buys = altura();
  state.band = bandAt(state.buys);
  config.maxQueue = at('clientes', 'queue');
  config.customerSpawnInterval = BASE.spawn / (at('clientes', 'rate') * config.demand.bands[state.band].rate);
  config.helpers.fisher.regen = at('pescador', 'add');
  const H = config.helpers.carrier;
  H.count = at('carregador', 'count'); H.cap = at('carregador', 'cap'); H.speed = at('carregador', 'speed');
  if (lv('lenhador')) Object.assign(config.wood.helper, { cap: at('lenhador', 'cap'), speed: at('lenhador', 'speed') });
  config.crowds[2].active = lv('fila') >= 1;
  config.crowds[3].active = lv('fila') >= 2;
  state.unlocked = flags();
  recount(snapshot().nv);   // estrelas dos níveis (só contam em destino deixado para trás)
}

// nomes que os outros sistemas usam para saber o que já existe na cena
function flags() {
  const f = {};
  for (const d of config.upgrades) if (lv(d.id)) f[d.id] = true;
  const on = (name, ok) => { if (ok) f[name] = true; };
  on('oven', lv('forno'));
  on('belt', lv('esteira')); on('hazard', lv('esteira') >= 2);
  on('serve', lv('servir')); on('serve2', lv('servir') >= 2);
  on('carregador2', config.helpers.carrier.count >= 2);
  on('expand', lv('fila')); on('expand2', lv('fila') >= 2);
  return f;
}

/** compra um nível; devolve os nomes que passaram a existir (flags) */
export function raise(state, id) {
  const before = state.unlocked;
  levels[id] = lv(id) + 1;
  apply(state);
  return Object.keys(state.unlocked).filter(k => !before[k]);
}

/** nv vai para o save na escala antiga (village.nivel explica) */
export const snapshot = () => ({ nv: Object.fromEntries(Object.entries(levels).map(([id, n]) => [id, n * peso(id)])), extra });
export function restore(nv, mul) {
  for (const d of config.upgrades) levels[d.id] = nivel(d, nv?.[d.id]);
  extra = Number.isFinite(mul) && mul > 1 ? mul : 1;
}

/** save de antes dos níveis (ladrilhos únicos + repetíveis) -> { nv, extra, refund, free }.
 *  Cada nível escolhido é o menor que dá pelo menos o que o jogador já tinha. */
export function migrate(d) {
  const has = new Set(Array.isArray(d.pads) ? d.pads : []), R = d.repeat || {};
  const n = id => Math.max(0, Math.floor(R[id]?.lv) || 0);
  const reach = (id, key, ok) => {
    const t = def(id)?.[key];
    if (!t) return 0;
    const i = t.findIndex(ok);
    return i < 0 ? t.length - 1 : i;
  };
  const atLeast = (id, key, v) => reach(id, key, x => x >= v - 1e-9);
  const price = (has.has('price') ? 1.5 : 1) * 1.08 ** n('r_price');
  const priceLv = atLeast('preco', 'mul', price);
  const nv = {
    carga: peso('carga') * atLeast('carga', 'carry', 10 + (has.has('carry') ? 6 : 0) + 2 * n('r_carry')),
    velocidade: peso('velocidade') * atLeast('velocidade', 'speed', (has.has('speed') ? 1.2 : 1) * 1.05 ** n('r_speed')),
    pesca: atLeast('pesca', 'regen', (has.has('pesca') ? 2 : 1) * (has.has('pesca2') ? 1.6 : 1)),
    forno: has.has('oven') ? Math.max(1, reach('forno', 'cook', x => x <= 0.77 * 0.9 ** n('r_oven') + 1e-9), atLeast('forno', 'wood', 14 + 2 * n('r_oven'))) : 0,
    preco: priceLv,
    caixa: has.has('caixa3') ? 10 : has.has('caixa2') ? 5 : has.has('caixa') ? 1 : 0,
    clientes: has.has('queue2') ? 6 : has.has('queue1') ? 3 : 0,
    pescador: has.has('pescador') ? atLeast('pescador', 'add', 1.6) : 0,
    carregador: has.has('carregador2') ? 6 : has.has('carregador') ? 2 : 0,
    lenhador: has.has('lenhador') ? 3 : 0,
    chef2: has.has('chef2') ? 1 : 0,
    esteira: has.has('hazard') ? 2 : has.has('belt') ? 1 : 0,
    servir: has.has('serve2') ? 2 : has.has('serve') ? 1 : 0,
    fila: has.has('expand2') ? 2 : has.has('expand') ? 1 : 0,
  };
  // o que estava pago pela metade volta para o bolso
  const S = config.save;
  let refund = 0;
  const back = (cost, left) => { if (left > 0 && cost > left) refund += cost - left; };
  for (const p of [].concat(d.padProgress || [])) if (p && !has.has(p.id)) back(p.cost ?? S.oldCosts[p.id], p.left);
  for (const [id, [base, growth]] of Object.entries(S.oldRepeat)) if (R[id]) back(R[id].cost ?? Math.round(base * growth ** n(id) / 10) * 10, R[id].left);
  // quem já podia viajar continua podendo
  const free = S.oldRequired.every(id => has.has(id) || (id === 'lenhador' && look().lenha === 'nunca'));
  return { nv, extra: price / def('preco').mul[priceLv], refund: Math.floor(refund), free };
}
