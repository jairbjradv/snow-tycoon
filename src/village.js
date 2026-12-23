import { config } from './config.js';

// Viagem e prestígio ("Estrelas do Norte"). Lê o destino direto do save quando o módulo carrega (models.js monta
// malhas já no import) e ajusta o config antes de o mundo, os ladrilhos e as barracas serem criados.
// Viajar = trocar de destino no save + recarregar (save.js). ?pais=... abre a prévia: não lê nem grava o save.
// Países são comprados com moedas do jogo (pay), uma vez só, e cada um deixa uma lembrança permanente.
// Cada destino guarda o próprio progresso: o atual fica em `village` e no state; os outros em village.dest, com os
// mesmos campos do save (village = n, pais, giro, money, nv...) mais rate, ajuda, pending e left (quando foi deixado).
const V = config.villages, P = config.prestige;
export const look = (id = village.id) => V.list.find(v => v.id === id) ?? V.list[0];

const int = v => (Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
const asked = new URLSearchParams(location.search).get('pais');
export const preview = V.list.some(v => v.country && v.id === asked) ? asked : null;

export const keyOf = (id, lap) => (lap ? `${id}:${lap}` : id);

// n = posição do destino atual na viagem (manda nos preços), id = destino atual, lap = volta da rota, stamps = já visitados,
// owned = países comprados, paid = quanto já foi pago de cada um, marks = marcos de pagamento já premiados,
// free = save antigo que já podia viajar (continua podendo neste destino),
// spent = quanto desta vila foi para o bilhete (não conta para estrelas: guardar para viajar não infla o prestígio),
// vault = cofre do ranking (sobras de viagens de antes dos destinos guardados; não dá para gastar)
export const village = { n: 0, stars: 0, vault: 0,id: preview ?? V.list[0].id, lap: 0, stamps: [preview ?? V.list[0].id], owned: [], paid: {}, marks: {}, spent: 0, free: false, dest: {} };

function load() {
  if (preview || new URLSearchParams(location.search).has('reset')) return;
  let d = null;
  try { d = JSON.parse(localStorage.getItem(config.save.key) || 'null'); } catch (e) { /* sem storage */ }
  if (!d || d.v !== config.save.version) return;
  village.n = int(d.village); village.stars = int(d.stars); village.spent = int(d.gasto); village.vault = int(d.cofre);
  village.free = !!d.livre;
  const old = V.legacy, known = V.list.some(v => v.id === d.pais);   // save sem `pais`: continua na mesma vila
  village.id = known ? d.pais : old[village.n % old.length];
  village.lap = known ? int(d.giro) : Math.floor(village.n / old.length);
  const seen = Array.isArray(d.selos) ? d.selos : old.slice(0, village.n >= old.length ? old.length : village.n + 1);
  village.stamps = V.list.map(v => v.id).filter(id => id === village.id || seen.includes(id));
  for (const r of Object.values(d.destinos ?? {})) if (V.list.some(v => v.id === r?.pais)) village.dest[keyOf(r.pais, int(r.giro))] = r;
  // quem viajou antes de os destinos serem guardados: os anteriores reabrem do zero
  village.stamps.forEach((id, i) => {
    if (id !== village.id || village.lap) village.dest[id] ??= { pais: id, giro: 0, village: Math.max(0, Math.min(i, village.n - 1)), nv: {} };
  });
  for (const { id } of V.list.filter(v => v.ticket)) {
    if (Array.isArray(d.compras) && d.compras.includes(id)) village.owned.push(id);
    village.paid[id] = int(d.pago?.[id]); village.marks[id] = int(d.marcos?.[id]);
    // os preços dos países mudaram: quem já tinha pago uma parte fica com a mesma porcentagem
    if (!d.nv) village.paid[id] = Math.round(village.paid[id] * look(id).ticket / (config.save.oldTickets[id] ?? look(id).ticket));
  }
}
load();

export const villageName = (id = village.id, lap = village.lap) => look(id).name + (lap ? ` ${lap + 1}` : '');
/** o destino guardado mais adiante que o atual (null = o atual é o mais adiante): é dele que se segue viagem */
export const ahead = () => Object.values(village.dest).reduce((top, r) => (r.village > (top?.village ?? village.n) ? r : top), null);
/** próximo destino novo da rota: { id, lap } */
export const nextStop = () => {
  const a = ahead(), i = (V.list.indexOf(look(a?.pais ?? village.id)) + 1) % V.list.length;
  return { id: V.list[i].id, lap: (a ? int(a.giro) : village.lap) + (i ? 0 : 1) };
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
export const starsFor = (earned, spent = village.spent, n = village.n) => Math.max(1, Math.floor((earned - spent) / (P.starEvery * midCost(n))));
/** estrelas da próxima viagem nova: cada destino paga uma vez, quando se segue adiante dele */
export const nextStars = state => {
  const a = ahead();
  return a ? starsFor(int(a.totalEarned), int(a.gasto), a.village) : starsFor(state.totalEarned);
};
export const priceBonus = (stars = village.stars) => 1 + P.priceStar * stars;
export const speedBonus = (stars = village.stars) => 1 + Math.min(P.speedMax, P.speedStar * stars);
/** multiplicador das lembranças dos países comprados ('sale', 'away') */
export const perk = key => village.owned.reduce((m, id) => m * (look(id).souvenir?.[key] ?? 1), 1);
/** multiplicador de venda: estrelas x regra da vila x lembranças */
export const saleBonus = () => priceBonus() * (look().price ?? 1) * perk('sale');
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
  if (village.paid[id] >= price) { village.owned.push(id); state.emit('countryPaid', { id }); }
  return hit;
}
/** níveis comprados no destino mais adiante */
export const moveBuys = state => {
  const a = ahead();
  return a ? Object.values(a.nv ?? {}).reduce((s, v) => s + int(v), 0) : state.buys;
};
/** níveis suficientes para seguir viagem (ou save antigo que já podia) */
export const canMove = state => {
  const a = ahead();
  return !!(a ? a.livre : village.free) || moveBuys(state) >= config.travel.levels;
};
/** moedas que os ajudantes de um destino juntaram desde que ele foi deixado (relógio voltado = 0) */
export function waiting(r, now = Date.now()) {
  const A = config.travel.away;
  if (!r.ajuda || !r.left) return 0;
  const s = Math.min(A.maxSeconds, Math.max(0, now - r.left) / 1000);
  return Math.floor((r.rate || 0) * s * A.factor * perk('away'));
}
/** moedas em caixa nos outros destinos */
export const cashAway = () => Object.values(village.dest).reduce((s, r) => s + int(r.money), 0);

const nice = v => { const p = 10 ** Math.max(0, Math.floor(Math.log10(v)) - 1); return Math.round(v / p) * p; };

// país: nomes da comida, regra própria e textos dos ladrilhos, metas, dicas e eventos
function applyCountry(L) {
  const F = L.food, pad = id => config.upgrades.find(d => d.id === id);
  config.food = F;
  config.combo = L.combo ?? 0;
  config.fastBonus = L.fastBonus ?? 0;
  if (L.orders) config.demand.orders = L.orders[0];
  if (L.fastBonus) config.patience.unlockPads = 0;   // a pressa vale desde o 1º cliente
  if (L.lenha === 'nunca') config.upgrades = config.upgrades.filter(d => d.id !== 'lenhador');
  const oven = pad('forno'), plain = oven.text;
  oven.label = F.station;
  oven.does = `${{ Frite: 'FRITA', Corte: 'CORTA', Asse: 'ASSA', Prepare: 'PREPARA' }[F.verb] ?? 'COZINHA'} MAIS RÁPIDO`;
  pad('pesca').does = 'MAIS PEIXE NO LAGO';
  pad('servir').does = `${F.label} VAI PRA BARRACA`;
  oven.text = (u, n, c) => (n === 1 ? F.stationHint : plain(u, n, c));
  for (const id of ['pesca', 'pescador']) {
    const d = pad(id), text = d.text;
    d.text = (u, n, c) => text(u, n, c).replace('buraco', 'lago');
  }
  // a receita do país: quem contrata, e a esteira, cuidam também dos canteiros
  if (L.recipe) {
    const names = L.recipe.map(id => config.crops.kinds[id].name).join(' e ');
    const fisher = pad('pescador'), fisherText = fisher.text, carrier = pad('carregador'), carrierText = carrier.text;
    fisher.does = 'PESCA E COLHE';
    fisher.text = (u, n, c) => fisherText(u, n, c) + (n === 1 ? ' Outra lontra cuida dos canteiros.' : '');
    carrier.does = 'LEVA TUDO À BANCADA';
    carrier.text = (u, n, c) => (n === 1 ? `Contrata: leva peixe, ${names} à bancada, ${u.cap[1]} de cada por viagem.` : carrierText(u, n, c).replace('peixes por viagem', 'de cada por viagem'));
    pad('esteira').does = 'TUDO VAI SOZINHO';
    pad('esteira').text = (u, n) => (n === 1 ? `Peixe, ${names} vão sozinhos à bancada.` : 'Esteiras mais de 2x mais rápidas.');
  }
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
  Object.assign(config.world, L.world && { plank: false, ...L.world });
  if (L.scarves) config.theme.scarves = L.scarves;
  config.wood.perBatch *= L.wood ?? 1;
  Object.assign(config.spoil, L.spoil);
  if (L.country) applyCountry(L);
  if (village.n || preview) config.tips[`vila${village.n}`] = `${villageName()}: ${L.rule}`;
  if (!village.n) return;
  const mid = midCost(village.n);   // os preços das melhorias crescem em upgrades.cost
  config.levels = config.levels.map(v => nice(v * mid));
}

export function init() {
  apply();   // as lembranças (carga, passo) entram em upgrades.apply
  window.__village = { village, starsFor, costRange, villageName, nextStop, preview, pay, ahead, waiting, canMove, moveBuys };
}

export function update(dt, { state }) {
  if (config.tips[`vila${village.n}`]) state.tip(`vila${village.n}`);   // a regra do destino, uma vez na chegada
}
