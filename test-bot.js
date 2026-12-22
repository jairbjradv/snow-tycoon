// Bot de teste (dev): import('/test-bot.js') no console da página. Define window.__run(secs, stopAt).
const g = window.__game, { config, state, player, input } = g;
const K = (await import('/src/stations.js')).kitchen;
const Wd = (await import('/src/firewood.js')).wood;
const Cm = await import('/src/customers.js'), Mo = await import('/src/money.js'), P = await import('/src/pads.js');
const { usesWood } = await import('/src/village.js');
const log = []; let simT = 0;
state.on('padBought', e => log.push({ t: +simT.toFixed(1), id: e.id }));
// Alvo de compra: o pad à mostra em que falta menos ou, com tudo comprado, o repetível em que falta menos.
// Como uma pessoa: junta moedas e só vai pagar quando dá para quitar ou quando já tem um bom maço.
let goal = null, pay = false, away = null;   // away: repetível recém-comprado (precisa sair de cima antes de voltar)
function paying(bills) {
  const cur = P.progress().sort((a, b) => a.left - b.left)[0], rep = P.repeatState();
  const def = !cur && config.repeat.filter(d => rep[d.id].slot >= 0 && (d.max == null || rep[d.id].lv < d.max)).sort((a, b) => rep[a.id].left - rep[b.id].left)[0];
  const next = cur ? { key: cur.id, pos: config.padSlots[cur.slot], left: cur.left }
    : def && { key: def.id + rep[def.id].lv, pos: config.padSlots[rep[def.id].slot], left: rep[def.id].left };
  if (goal && next && goal.key !== next.key) { pay = false; if (!cur) away = goal.pos; }
  goal = next;
  if (away && Math.hypot(player.group.position.x - away.x, player.group.position.z - away.z) > config.padRadius + 0.3) away = null;
  if (!goal || state.money < 1) return (pay = false);
  if (state.money >= goal.left || bills >= 20) pay = true;
  return pay && !away;
}
const bot = { update() {
  const s = player.stack, p = player.group.position, cap = state.carryCap;
  const at = (x, z, r = 1.0) => Math.hypot(p.x - x, p.z - z) < r;
  const cp = config.cookedPad, rp = config.rawPad, tz = config.tank.zone;
  const act = config.crowds.map((c, i) => ({ c, i })).filter(o => o.c.active);
  const tray = act.sort((a, b) => K.trays[a.i].stock - K.trays[b.i].stock)[0].c.tray;
  // baús: sem caixa o bot recolhe à mão; com a caixa, deixa para ela
  const full_chests = Mo.chests.filter(c => Mo.ready(c) > 0);
  const chestVal = state.registerLv ? 0 : full_chests.reduce((a, c) => a + Mo.ready(c), 0);
  let tgt;
  const low = usesWood(state) && !state.unlocked.lenhador ?Wd.fuel.slice(0, state.chefCount).findIndex(f => f < 3) : -1;
  const full = Wd.fuel.slice(0, state.chefCount).findIndex(f => f < config.wood.max - 1);
  const raw = s.count('raw'), cooked = s.count('cooked'), money = s.count('money'), logs = s.count('wood');   // pilhas independentes
  // fornos cheios: segue com o resto; a pilha só dá o que cabe no forno (senão o bot trava esperando mais lenha)
  if (logs > 0 && full >= 0) { const f = config.chef.fires[full]; tgt = { x: f.x, z: f.z + config.wood.zoneDz }; if (logs >= Math.min(cap, 12, Math.floor(config.wood.max - Wd.fuel[full]))) bot.loading = false; if (bot.loading) tgt = config.wood.pile; }
  else if (low >= 0) { bot.loading = true; tgt = config.wood.pile; }
  else if (paying(money)) tgt = goal.pos;
  else if (chestVal >= 18) tgt = full_chests.sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0];
  else if (cooked > 0 && !(at(cp.x, cp.z, 1.4) && cooked < cap && K.cooked > 0)) tgt = tray;
  else if (K.cooked > 0 && cooked < cap) tgt = cp;
  else if (raw > 0 && (raw >= cap || K.rawStock + K.rawClaimed >= 3 || !at(tz.x, tz.z, 1.5))) tgt = rp;
  else tgt = tz;
  const dx = tgt.x - p.x, dz = tgt.z - p.z, d = Math.hypot(dx, dz);
  if (d < 0.25) { input.x = input.z = 0; input.active = false; } else { input.x = dx / d; input.z = dz / d; input.active = true; }
} };
g.systems.splice(1, 0, bot);
Object.assign(window, { __log: log, __K: K, __Cm: Cm, __Mo: Mo });
window.__run = (secs, stopAt = 11) => {
  for (let i = 0; i < secs * 60 && log.length < stopAt; i++) { simT += 1 / 60; g.systems.forEach(s => s.update?.(1 / 60, g)); }
  return { simT: +simT.toFixed(1), log: log.map(l => l.id + '@' + l.t).join(' '), money: state.money, chefs: state.chefCount, q: Cm.crowds.map(c => c.queue.length), stack: Object.fromEntries(Object.keys(config.stackKinds).map(k => [k, player.stack.count(k)])), cooked: K.cooked, raw: K.rawStock, trays: K.trays.map(t => t.stock), chests: Mo.snapshot(), caixa: state.registerLv };
};
