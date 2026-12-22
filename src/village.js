import { config } from './config.js';

// Vilas e prestígio ("Estrelas do Norte"). É o 1º sistema: lê vila e estrelas direto do save e ajusta o config
// antes de o mundo, os ladrilhos e as barracas serem criados. Mudar de vila = save novo + recarregar (save.js).
const V = config.villages, P = config.prestige;
export const village = { n: 0, stars: 0 };   // n: 0 = primeira vila

export const look = (n = village.n) => V.list[n % V.list.length];
export const villageName = (n = village.n) => {
  const cycle = Math.floor(n / V.list.length);
  return look(n).name + (cycle ? ` ${cycle + 1}` : '');
};
/** multiplicador de custo do 1º e do último ladrilho na vila n (n = 0: preços originais) */
export const costRange = (n = village.n) => {
  if (!n) return [1, 1];
  const g = P.costGrow ** (n - 1);
  return [P.costStart * g, P.costEnd * g];
};
const midCost = n => { const [a, b] = costRange(n); return (a + b) / 2; };
/** estrelas que a renda desta vila rende na mudança (proporcional ao ganho, relativo aos preços da vila) */
export const starsFor = earned => Math.max(1, Math.floor(earned / (P.starEvery * midCost(village.n))));
export const priceBonus = (stars = village.stars) => 1 + P.priceStar * stars;
export const speedBonus = (stars = village.stars) => 1 + Math.min(P.speedMax, P.speedStar * stars);
/** multiplicador de venda: estrelas x regra da vila */
export const saleBonus = () => priceBonus() * (look().price ?? 1);
/** restaurante completo (a caixa registradora é opcional: não trava a mudança nem os repetíveis) */
export const canMove = state => config.pads.every(d => d.optional || state.unlocked[d.id]);

const nice = v => { const p = 10 ** Math.max(0, Math.floor(Math.log10(v)) - 1); return Math.round(v / p) * p; };

function apply() {
  const L = look();
  Object.assign(config.world, L.world);
  if (L.scarves) config.theme.scarves = L.scarves;
  config.cookTime *= L.cook ?? 1;
  config.wood.perBatch *= L.wood ?? 1;
  Object.assign(config.spoil, L.spoil);
  if (!village.n) return;
  config.tips[`vila${village.n}`] = `${villageName()}: ${L.rule}`;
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

const int = v => (Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);

export function init() {
  let d = null;
  try {
    if (!new URLSearchParams(location.search).has('reset')) d = JSON.parse(localStorage.getItem(config.save.key) || 'null');
  } catch (e) { /* sem storage */ }
  if (d && d.v === config.save.version) { village.n = int(d.village); village.stars = int(d.stars); }
  apply();
  window.__village = { village, starsFor, costRange, villageName };
}

export function update(dt, { state }) {
  if (village.n) state.tip(`vila${village.n}`);   // a regra da vila, uma vez na chegada
}
