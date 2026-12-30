import { config } from './config.js';
import { state } from './state.js';
import { perk } from './village.js';
import { maxLv } from './upgrades.js';

// Motivos para voltar (só lógica; os painéis ficam em panels.js):
// metas curtas permanentes, ganhos enquanto estava fora e prêmio diário. Tudo vai no save, no campo opcional `volta`.
const R = config.retention;
export const volta = {
  goals: [],          // { type, need, have, reward }
  pending: 0,         // ganhos de ausência ainda não recebidos
  day: null,          // último dia com prêmio recebido ('AAAA-MM-DD', data local)
  streak: 0,          // 1..7
  hiddenAt: null,     // aba escondida desde quando
};
let baseRate = 0, clock = 0, lastSeen = null;
const sales = [];     // { t, v } das vendas na janela recente
volta.done = {};      // tipo de meta -> quantas já foram concluídas (cada uma dificulta a seguinte)

const num = (v, d = 0) => (Number.isFinite(v) ? v : d);
const nice = v => { const p = Math.pow(10, Math.max(0, Math.floor(Math.log10(v)) - 1)); return Math.round(v / p) * p; };

// ---- metas ----
export const goalText = g => R.goals.types[g.type].text.replace('{n}', g.need).replace('{s}', g.need > 1 ? 's' : '');

function newGoal(avoid) {
  const left = config.upgrades.reduce((a, d) => a + maxLv(d), 0) - state.niveis;   // não pede mais melhorias do que existem
  const pool = Object.keys(R.goals.types).filter(t => !avoid.includes(t) && (t !== 'upgrade' || goalNeed(t) <= left));
  const type = pool[Math.floor(Math.random() * pool.length)];
  return { type, need: goalNeed(type), have: 0 };
}
function goalNeed(type) {
  const d = R.goals.types[type], done = volta.done[type] || 0, [s0, s1] = R.goals.coinSeconds;
  const need = d.base * (1 + d.grow * (state.level - 1)) * R.goals.step ** done;
  return nice(type === 'coins' ? Math.max(need, prize(s0 + s1 * done)) : need);
}
function fillGoals() {
  while (volta.goals.length < R.goals.slots) volta.goals.push(newGoal(volta.goals.map(g => g.type)));
}
function count(type, n = 1) {
  for (const g of volta.goals) if (g.type === type) g.have = Math.min(g.need, g.have + n);
}
export const goalReady = g => g.have >= g.need;
export const goalReward = () => prize(R.goals.reward);
export function claimGoal(i) {
  const g = volta.goals[i];
  if (!g || !goalReady(g)) return;
  const v = goalReward();
  volta.done[g.type] = (volta.done[g.type] || 0) + 1;
  volta.goals[i] = newGoal(volta.goals.map(x => x.type));   // tipos diferentes dos atuais, inclusive o recém-concluído
  state.addMoney(v);
}

// ---- ganhos enquanto estava fora ----
// renda recente em moedas/s; logo após abrir o jogo ainda pesa a renda salva da sessão anterior
export function rate() {
  const W = R.away.window;
  while (sales.length && sales[0].t < clock - W) sales.shift();
  return (sales.reduce((a, s) => a + s.v, 0) + baseRate * Math.max(0, W - clock)) / W;
}
/** prêmio em moedas = `secs` segundos da renda de vendas de agora (nos primeiros minutos, pela média do que já jogou) */
export function prize(secs) {
  const W = R.away.window, perSec = rate() * (baseRate ? 1 : W / Math.min(W, Math.max(60, clock)));
  return nice(Math.max(R.floor, perSec * secs));
}
export function awayGain(ms, perSec) {
  const A = R.away, s = Math.min(A.maxSeconds, Math.max(0, num(ms) / 1000));   // relógio atrasado = 0
  return s < A.minSeconds ? 0 : Math.floor(num(perSec) * s * A.factor * perk('away'));
}
export const hasHelpers = () => R.away.helpers.some(id => state.unlocked[id]);
/** renda que o destino leva ao ser deixado: uma visita curta (só coletar) não derruba a que ele já tinha */
export const departRate = () => (clock < R.away.window ? Math.max(rate(), baseRate) : rate());
function creditAway(since) {
  if (since == null || !hasHelpers()) return;
  volta.pending += awayGain(Date.now() - since, rate());
}
export function claimAway() {
  const v = volta.pending;
  volta.pending = 0;
  if (v > 0) state.addMoney(v);
}

// ---- prêmio diário ----
const dayKey = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export function daily(now = new Date()) {
  const today = dayKey(now), yesterday = dayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));
  const due = !volta.day || today > volta.day;   // relógio voltado para trás não libera de novo
  const next = volta.day === yesterday ? (volta.streak % R.daily.seconds.length) + 1 : 1;
  return { due, day: due ? next : volta.streak, today };
}
export const dailyReward = day => prize(R.daily.seconds[day - 1]);
export function claimDaily() {
  const d = daily();
  if (!d.due) return;
  volta.day = d.today; volta.streak = d.day;
  state.addMoney(dailyReward(d.day));
}

// ---- save ----
export const seenAt = () => volta.hiddenAt ?? Date.now();   // fechar a aba escondida não zera a ausência
export const snapshot = () => ({ goals: volta.goals, done: volta.done, rate: rate(), pending: volta.pending, day: volta.day, streak: volta.streak });
export function restore(d, t) {
  lastSeen = Number.isFinite(t) ? t : null;
  if (!d) return;   // save antigo: começa do zero
  volta.goals = (Array.isArray(d.goals) ? d.goals : [])
    .filter(g => g && R.goals.types[g.type] && g.need > 0)
    .slice(0, R.goals.slots).map(g => ({ type: g.type, need: g.need, have: Math.min(g.need, Math.max(0, num(g.have))) }));
  volta.done = Object.fromEntries(Object.keys(R.goals.types).map(t => [t, Math.max(0, Math.floor(num(d.done?.[t])))]));
  baseRate = Math.max(0, num(d.rate));
  volta.pending = Math.max(0, Math.floor(num(d.pending)));
  volta.day = typeof d.day === 'string' ? d.day : null;
  const today = dayKey(new Date());
  if (volta.day > today) volta.day = today;   // o relógio já esteve adiantado: o prêmio volta amanhã, não naquela data
  volta.streak = Math.min(R.daily.seconds.length, Math.max(0, Math.floor(num(d.streak))));
}

export function init() {
  creditAway(lastSeen);
  fillGoals();
  state.on('fishServed', () => count('serve'));
  state.on('cooked', () => count('cook'));
  state.on('sale', e => { sales.push({ t: clock, v: e.amount }); count('orders'); });
  state.on('moneyCollected', e => count('coins', e.amount));
  state.on('padBought', () => count('upgrade'));
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) volta.hiddenAt ??= Date.now();
    else { creditAway(volta.hiddenAt); volta.hiddenAt = null; }
  });
  window.__volta = { volta, rate, daily, awayGain };
}

export function update(dt) { clock += dt; }
