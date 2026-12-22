import { config } from './config.js';

// Viagem e prestígio ("Estrelas do Norte"). Lê o destino direto do save quando o módulo carrega (models.js monta
// malhas já no import) e ajusta o config antes de o mundo, os ladrilhos e as barracas serem criados.
// Viajar = save novo + recarregar (save.js). ?pais=... abre a prévia: não lê nem grava o save.
// Países são comprados com moedas do jogo (pay), uma vez só, e cada um deixa uma lembrança permanente.
const V = config.villages, P = config.prestige;
export const look = (id = village.id) => V.list.find(v => v.id === id) ?? V.list[0];

const int = v => (Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
const asked = new URLSearchParams(location.search).get('pais');
export const preview = V.list.some(v => v.country && v.id === asked) ? asked : null;

// n = nº de viagens feitas (manda nos preços), id = destino atual, lap = volta da rota, stamps = já visitados,
// owned = países comprados, paid = quanto já foi pago de cada um, marks = marcos de pagamento já premiados,
// spent = quanto desta vila foi para o bilhete (não conta para estrelas: guardar para viajar não infla o prestígio),
// vault = cofre do ranking (o que sobrou em caixa em cada viagem; não dá para gastar)
export const village = { n: 0, stars: 0, vault: 0,id: preview ?? V.list[0].id, lap: 0, stamps: [preview ?? V.list[0].id], owned: [], paid: {}, marks: {}, spent: 0 };

function load() {
  if (preview || new URLSearchParams(location.search).has('reset')) return;
  let d = null;
  try { d = JSON.parse(localStorage.getItem(config.save.key) || 'null'); } catch (e) { /* sem storage */ }
  if (!d || d.v !== config.save.version) return;
  village.n = int(d.village); village.stars = int(d.stars); village.spent = int(d.gasto); village.vault = int(d.cofre);
  const old = V.legacy, known = V.list.some(v => v.id === d.pais);   // save sem `pais`: continua na mesma vila
  village.id = known ? d.pais : old[village.n % old.length];
  village.lap = known ? int(d.giro) : Math.floor(village.n / old.length);
  const seen = Array.isArray(d.selos) ? d.selos : old.slice(0, village.n >= old.length ? old.length : village.n + 1);
  village.stamps = V.list.map(v => v.id).filter(id => id === village.id || seen.includes(id));
  for (const { id } of V.list.filter(v => v.ticket)) {
    if (Array.isArray(d.compras) && d.compras.includes(id)) village.owned.push(id);
    village.paid[id] = int(d.pago?.[id]); village.marks[id] = int(d.marcos?.[id]);
  }
}
load();

export const villageName = (id = village.id, lap = village.lap) => look(id).name + (lap ? ` ${lap + 1}` : '');
/** próximo destino da rota: { id, lap } */
export const nextStop = () => {
  const i = (V.list.indexOf(look()) + 1) % V.list.length;
  return { id: V.list[i].id, lap: village.lap + (i ? 0 : 1) };
};
/** o fogo gasta lenha agora? */
export const usesWood = state => {
  const l = look().lenha;
  return l !== 'nunca' && (l === 'sempre' || !!state.unlocked.oven);
};
/** multiplicador de custo do 1º e do último ladrilho na vila n (n = 0: preços originais) */
export const costRange = (n = village.n) => {
  if (!n) return [1, 1];
  const g = P.costGrow ** (n - 1);
  return [P.costStart * g, P.costEnd * g];
};
const midCost = n => { const [a, b] = costRange(n); return (a + b) / 2; };
/** estrelas que a renda desta vila rende na mudança (proporcional ao ganho, relativo aos preços da vila) */
export const starsFor = earned => Math.max(1, Math.floor((earned - village.spent) / (P.starEvery * midCost(village.n))));
export const priceBonus = (stars = village.stars) => 1 + P.priceStar * stars;
export const speedBonus = (stars = village.stars) => 1 + Math.min(P.speedMax, P.speedStar * stars);
/** multiplicador das lembranças dos países comprados ('sale', 'away') */
export const perk = key => village.owned.reduce((m, id) => m * (look(id).souvenir?.[key] ?? 1), 1);
/** multiplicador de venda: estrelas x regra da vila x lembranças */
export const saleBonus = () => priceBonus() * (look().price ?? 1) * perk('sale');
// lembranças que mudam o jogador (carga e passo)
function keep(state, id) {
  const s = look(id).souvenir;
  if (s.carry) state.carryCap += s.carry;
  if (s.speed) state.speedMul *= s.speed;
}
/** destino liberado? país só depois de comprado */
export const isOpen = id => !look(id).ticket || village.owned.includes(id);
/** paga o país `id` com o que houver no bolso; devolve os marcos batidos agora (moedas e estrelas já creditadas) */
export function pay(state, id) {
  const price = look(id).ticket;
  if (preview || !price || isOpen(id) || !canMove(state)) return [];
  const before = village.paid[id] ?? 0, v = Math.min(Math.floor(state.money), price - before);
  if (v <= 0) return [];
  state.addMoney(-v);
  village.paid[id] = before + v;
  village.spent += v;
  const hit = [];
  for (let k = village.marks[id] ?? 0; k < V.marks.length && village.paid[id] >= price * V.marks[k].at; k++) {
    const m = V.marks[k];
    village.marks[id] = k + 1; hit.push(m);
    if (m.coins) state.addMoney(Math.round(price * m.coins));
    if (m.stars) village.stars += m.stars;
  }
  if (village.paid[id] >= price) { village.owned.push(id); keep(state, id); state.emit('countryPaid', { id }); }
  return hit;
}
/** restaurante completo (a caixa registradora é opcional: não trava a viagem nem os repetíveis) */
export const canMove = state => config.pads.every(d => d.optional || state.unlocked[d.id]);

const nice = v => { const p = 10 ** Math.max(0, Math.floor(Math.log10(v)) - 1); return Math.round(v / p) * p; };

// país: nomes da comida, regra própria e textos dos ladrilhos, metas, dicas e eventos
function applyCountry(L) {
  const F = L.food, pad = id => config.pads.find(d => d.id === id);
  config.food = F;
  config.combo = L.combo ?? 0;
  config.fastBonus = L.fastBonus ?? 0;
  if (L.orders) config.orders.byLevel = L.orders;
  if (L.fastBonus) config.patience.unlockPads = 0;   // a pressa vale desde o 1º cliente
  if (L.lenha === 'nunca') config.pads = config.pads.filter(d => d.id !== 'lenhador');
  Object.assign(pad('oven'), { label: F.station, hint: F.stationHint });
  config.repeat.find(d => d.id === 'r_oven').label = F.station;
  for (const id of ['pesca', 'pesca2']) pad(id).hint = pad(id).hint.replace('buraco', 'lago');
  pad('price').hint = `Cada ${F.one} vale mais.`;
  config.stackKinds.cooked[0] = F.label;
  const G = config.retention.goals.types;
  G.serve.text = `Sirva {n} ${F.many}`;
  G.cook.text = `${F.verb} {n} ${F.many}`;
  config.tips.spoil = `${F.spoiled} Leve logo às barracas.`;
  config.tips.wood = 'O fogo queima lenha! Pegue toras na pilha e leve até ele.';
  const E = config.events, g = L.gust;
  Object.assign(E.types.nevasca, { name: g.name, icon: g.icon });
  E.flakes.nevasca.color = g.color;
  E.types.cardume.hint = 'O lago enche num instante';
}

function apply() {
  const L = look();
  Object.assign(config.world, L.world);
  if (L.scarves) config.theme.scarves = L.scarves;
  config.cookTime *= L.cook ?? 1;
  config.wood.perBatch *= L.wood ?? 1;
  Object.assign(config.spoil, L.spoil);
  if (L.country) applyCountry(L);
  if (village.n || preview) config.tips[`vila${village.n}`] = `${villageName()}: ${L.rule}`;
  if (!village.n) return;
  const [a, b] = costRange(), mid = (a + b) / 2, last = config.pads.length - 1;
  config.pads.forEach((d, i) => { d.cost = nice(d.cost * (a + (b - a) * i / last)); });
  config.repeat.forEach(d => { d.base = nice(d.base * b); });
  config.levels = config.levels.map(v => nice(v * mid));
  // prêmios acompanham a economia da vila para continuarem valendo a pena
  const R = config.retention, up = v => nice(v * mid);
  for (const k of ['base', 'perLevel']) { config.missions.reward[k] = up(config.missions.reward[k]); config.rares.reward[k] = up(config.rares.reward[k]); }
  for (const t of Object.values(R.goals.types)) t.reward = up(t.reward);
  R.goals.types.coins.base = up(R.goals.types.coins.base);
  R.daily.rewards = R.daily.rewards.map(up);
}

export function init({ state }) {
  apply();
  village.owned.forEach(id => keep(state, id));
  window.__village = { village, starsFor, costRange, villageName, nextStop, preview, pay };
}

export function update(dt, { state }) {
  if (config.tips[`vila${village.n}`]) state.tip(`vila${village.n}`);   // a regra do destino, uma vez na chegada
}
