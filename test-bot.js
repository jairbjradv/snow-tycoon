// Bot de teste (dev): import('/test-bot.js') no console da página. Define window.__run(secs, opts).
// opts.estrategia: 'barato' (compra o que falta menos), 'gargalo' (ataca o que o indicador aponta) ou
// 'so:carga' / 'so:preco,velocidade' (só essas melhorias), 'ordem:carga,preco,...' (repete uma ordem de compras).
// opts.ate: para ao chegar a N níveis. opts.dt: passo (s).
const g = window.__game, { config, state, player, input } = g;
// mesma versão (?v=) que a página carregou, para não duplicar módulos
const mod = name => import(new URL(`src/${name}.js`, location.href).href);
const K = (await mod('stations')).kitchen;
const Wd = (await mod('firewood')).wood;
const Cm = await mod('customers'), Mo = await mod('money'), P = await mod('pads');
const up = await mod('upgrades'), Gg = await mod('gargalo');
const Ret = await mod('retention'), Al = await mod('album');
const { usesWood } = await mod('village');
const Cr = await mod('crops');
const log = []; let simT = 0, strategy = 'barato';
state.on('padBought', e => log.push({ t: +simT.toFixed(1), id: `${e.id}:${e.lv}` }));
const firsts = {};
state.on('sale', () => { firsts.sale ??= +simT.toFixed(1); });
state.on('padBought', e => { firsts.buy ??= +simT.toFixed(1); if (e.travel) firsts.travel ??= +simT.toFixed(1); });

// o que ajuda em cada gargalo
const HELP = {
  peixe: ['pesca', 'pescador'], transporte: ['carregador', 'esteira', 'carga', 'velocidade'], preparo: ['forno', 'chef2'],
  lenha: ['lenhador'], entrega: ['atendente', 'servir', 'carga', 'velocidade'], fila: ['fila', 'preco'], coleta: ['caixa', 'velocidade'], clientes: ['clientes', 'fila', 'preco'],
  ...Object.fromEntries(Cr.recipe.map(id => [id, ['carregador', 'pescador', 'esteira', 'carga', 'velocidade']])),
};
// Matérias-primas (países): como o peixe. Sem ninguém buscando, quando a bancada fica com menos de um lote o bot enche
// as costas do que falta e leva; com carregador, pescador ou esteira, só vai se zerar.
let harvesting = false;
function harvestTarget() {
  if (!Cr.recipe.length) return null;
  const s = player.stack, hired = up.lv('pescador') > 0 || up.lv('carregador') > 0 || state.unlocked.belt;
  const low = id => Cr.pantry[id] + s.count(id);
  if (!harvesting && Cr.recipe.some(id => (hired ? Cr.pantry[id] < 1 : low(id) < config.chef.batch))) harvesting = true;
  if (!harvesting) return null;
  const i = Cr.recipe.findIndex(id => low(id) < config.rawLimit && s.count(id) < state.carryCap);
  if (i >= 0) return config.crops.spots[i];
  if (Cr.recipe.some(id => s.count(id) > 0)) return config.rawPad;
  return (harvesting = false) || null;
}
function choose() {
  const open = P.open().sort((a, b) => a.left - b.left);
  if (strategy.startsWith('ordem:')) { const id = strategy.slice(6).split(',')[log.length]; return open.find(o => o.id === id) ?? open[0]; }
  if (strategy.startsWith('so:')) { const ids = strategy.slice(3).split(','); return open.find(o => ids.includes(o.id)); }
  if (strategy === 'gargalo') {
    const want = open.find(o => (HELP[Gg.bottleneck.cur] ?? []).includes(o.id));
    if (want && want.left <= 3 * open[0].left) return want;
  }
  return open[0];
}
// Como uma pessoa: junta moedas e só vai pagar quando dá para quitar (ou com a pilha cheia).
let goal = null, pay = false, away = null;   // away: ladrilho recém-comprado (precisa sair de cima antes de voltar)
function paying(bills) {
  const next = choose();
  const key = next && `${next.id}:${up.lv(next.id)}`;
  if (goal && goal.key !== key) { pay = false; if (up.lv(goal.id) !== goal.lv) away = goal.pos; }
  goal = next ? { ...next, key, lv: up.lv(next.id) } : null;
  if (away && Math.hypot(player.group.position.x - away.x, player.group.position.z - away.z) > config.padRadius + 0.1) away = null;
  if (!goal || state.money < 1) return (pay = false);
  if (state.money >= goal.left || bills >= config.moneyCap) pay = true;
  return pay && !away;
}
// moedas que vieram de prêmios (o resto é venda). Como uma pessoa, o bot recebe o diário e as metas prontas.
const prizes = { missao: 0, metas: 0, diario: 0, album: 0 };
state.on('missionEnd', e => { if (e.ok) prizes.missao += e.reward; });
state.on('albumNew', () => { prizes.album += Al.albumReward(); });
function claim() {
  const got = (key, fn) => { const before = state.totalEarned; fn(); prizes[key] += state.totalEarned - before; };
  if (Ret.daily().due) got('diario', Ret.claimDaily);
  Ret.volta.goals.forEach((gl, i) => { if (Ret.goalReady(gl)) got('metas', () => Ret.claimGoal(i)); });
}
let loading = false, clk = 0;
const bot = { update(dt) {
  if ((clk += dt) >= 1) { clk = 0; claim(); }
  const s = player.stack, p = player.group.position, cap = state.carryCap;
  const at = (x, z, r = 1.0) => Math.hypot(p.x - x, p.z - z) < r;
  const cp = config.cookedPad, rp = config.rawPad, tz = config.tank.zone;
  const act = config.crowds.map((c, i) => ({ c, i })).filter(o => o.c.active);
  const tray = act.sort((a, b) => K.trays[a.i].stock - K.trays[b.i].stock)[0].c.tray;
  // baús: sem caixa o bot recolhe à mão; com a caixa, deixa para ela
  const full = Mo.chests.filter(c => Mo.ready(c) > 0);
  const chestVal = state.registerLv ? 0 : full.reduce((a, c) => a + Mo.ready(c), 0);
  const low = usesWood(state) && !state.unlocked.lenhador ? Wd.fuel.slice(0, state.chefCount).findIndex(f => f < 3) : -1;
  const room = Wd.fuel.slice(0, state.chefCount).findIndex(f => f < config.wood.max - 1);
  const raw = s.count('raw'), cooked = s.count('cooked'), money = s.count('money'), logs = s.count('wood');
  const wantPay = paying(money);
  const crop = harvestTarget();
  let tgt;
  if (logs > 0 && room >= 0) { const f = config.chef.fires[room]; tgt = { x: f.x, z: f.z + config.wood.zoneDz }; if (logs >= Math.min(cap, 12, Math.floor(config.wood.max - Wd.fuel[room]))) loading = false; if (loading) tgt = config.wood.pile; }
  else if (low >= 0) { loading = true; tgt = config.wood.pile; }
  else if (crop) tgt = crop;
  else if (wantPay) tgt = goal.pos;
  else if (away) tgt = { x: away.x, z: away.z + 2.5 };
  else if (chestVal >= Math.min(60, goal?.left ?? 60) && chestVal > 0) tgt = full.sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0];
  else if (cooked > 0 && !(at(cp.x, cp.z, 1.4) && cooked < cap && K.cooked > 0) && K.trays.some((t, i) => config.crowds[i].active && t.stock < config.full.tray)) tgt = tray;
  else if (K.cooked > 0 && cooked < cap) tgt = cp;
  // com esteira/carregador cuidando do cru, o jogador fica na entrega
  else if (raw > 0 && (raw >= cap || K.rawStock + K.rawClaimed >= config.chef.batch || !at(tz.x, tz.z, 1.5))) tgt = rp;
  else if (K.rawStock >= config.rawLimit - 2) tgt = cp;
  else tgt = tz;
  const dx = tgt.x - p.x, dz = tgt.z - p.z, d = Math.hypot(dx, dz);
  if (d < 0.3) { input.x = input.z = 0; input.active = false; } else { input.x = dx / d; input.z = dz / d; input.active = true; }
} };
g.systems.splice(1, 0, bot);
Object.assign(window, { __log: log, __K: K, __Cm: Cm, __Mo: Mo, __P: P, __up: up, __Gg: Gg, __Cr: Cr });
const seen = {};   // quantas amostras (1/s) de cada gargalo
window.__run = (secs, { estrategia = strategy, ate = Infinity, dt = 1 / 60 } = {}) => {
  strategy = estrategia; g.paused = true;
  for (let t = 0, mark = 0; t < secs && state.buys < ate; t += dt) {
    simT += dt;
    g.systems.forEach(s => s.update?.(dt, g));
    if ((mark += dt) >= 1) { mark = 0; const k = Gg.bottleneck.cur ?? '-'; seen[k] = (seen[k] || 0) + 1; }
  }
  return { t: +simT.toFixed(1), buys: state.buys, earned: state.totalEarned, money: state.money, firsts: { ...firsts },
    levels: { ...up.levels }, premios: { ...prizes }, gargalos: { ...seen }, q: Cm.crowds.map(c => c.queue.length), stars: +state.reputation.toFixed(2), trays: K.trays.map(t => t.stock), raw: K.rawStock, cooked: K.cooked, tank: Math.floor(K.tankStock) };
};
