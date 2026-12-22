// Bot de teste (dev): import('/test-bot.js') no console da página. Define window.__run(secs, stopAt).
const g = window.__game, { config, state, player, input } = g;
const K = (await import('/src/stations.js')).kitchen;
const Wd = (await import('/src/firewood.js')).wood;
const Cm = await import('/src/customers.js'), Mo = await import('/src/money.js');
const log = []; let simT = 0;
state.on('padBought', e => log.push({ t: +simT.toFixed(1), id: e.id }));
const bot = { update() {
  const s = player.stack, p = player.group.position, cap = state.carryCap;
  const nextPad = config.pads.find(d => !state.unlocked[d.id]);
  const at = (x, z, r = 1.0) => Math.hypot(p.x - x, p.z - z) < r;
  const cp = config.cookedPad, rp = config.rawPad, tz = config.tank.zone;
  const act = config.crowds.map((c, i) => ({ c, i })).filter(o => o.c.active);
  const tray = act.sort((a, b) => K.trays[a.i].stock - K.trays[b.i].stock)[0].c.tray;
  const floorVal = Mo.bills.reduce((a, b) => a + (b.arrived ? b.value : 0), 0);
  let tgt;
  const low = state.unlocked.oven && !state.unlocked.lenhador ? Wd.fuel.slice(0, state.chefCount).findIndex(f => f < 3) : -1;
  const full = Wd.fuel.slice(0, state.chefCount).findIndex(f => f < config.wood.max - 1);
  const raw = s.count('raw'), cooked = s.count('cooked'), money = s.count('money'), logs = s.count('wood');   // pilhas independentes
  if (logs > 0) { const f = config.chef.fires[Math.max(0, full)]; tgt = { x: f.x, z: f.z + config.wood.zoneDz }; if (logs >= Math.min(cap, 12)) bot.loading = false; if (bot.loading) tgt = config.wood.pile; }
  else if (low >= 0) { bot.loading = true; tgt = config.wood.pile; }
  else if (money > 0 && nextPad && state.money >= 1) tgt = nextPad.pos;
  else if (floorVal >= 18 && money < config.moneyCap) tgt = Mo.bills.filter(b => b.arrived).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0] || tz;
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
  return { simT: +simT.toFixed(1), log: log.map(l => l.id + '@' + l.t).join(' '), money: state.money, chefs: state.chefCount, q: Cm.crowds.map(c => c.queue.length), stack: Object.fromEntries(Object.keys(config.stackKinds).map(k => [k, player.stack.count(k)])), cooked: K.cooked, raw: K.rawStock, trays: K.trays.map(t => t.stock), floor: Mo.bills.length };
};
