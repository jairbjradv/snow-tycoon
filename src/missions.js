import { config } from './config.js';
import { crowds, patienceOn, promoteVip } from './customers.js';
import { fmt } from './state.js';

// Missões com tempo, uma por vez: { type, goal, have, time, left, reward }. hud.js desenha o cartão.
// Tipos: 'serve' (peixes), 'orders' (pedidos completos), 'vip' (VIPs atendidos), 'keep' (não perder clientes).
const M = config.missions;
export const mission = { cur: null, wait: M.firstDelay, last: '', flash: 0, result: '' };
const served = [];   // instantes dos peixes servidos (janela de 60 s)
let sales = [], time = 0;

export const missionText = m => ({
  serve: `Sirva ${m.goal} ${config.food.many}`, orders: `Complete ${m.goal} pedidos`, vip: `Atenda ${m.goal} VIPs`, keep: 'Não perca nenhum cliente',
})[m.type];

function start(state, type) {
  if (!type) {
    const pool = ['serve', 'orders', 'vip', ...(patienceOn(state) ? ['keep'] : [])].filter(t => t !== mission.last);
    type = pool[Math.floor(Math.random() * pool.length)];
  }
  const d = M[type], clamp = v => Math.min(d.max, Math.max(d.min, Math.round(v)));
  let goal = d.time;
  if (type === 'serve') goal = clamp(served.length * d.factor * d.time / 60);
  if (type === 'orders') goal = clamp(sales.length * d.factor * d.time / 60);
  if (type === 'vip') { goal = promoteVip(d.count); if (!goal) return start(state, 'serve'); }
  const reward = M.reward.base + M.reward.perLevel * (state.level - 1);
  mission.cur = { type, goal, have: 0, time: d.time, left: d.time, reward };
  mission.last = type;
  state.tip('mission');
  state.emit('missionStart', mission.cur);
}

function end(state, ok) {
  const m = mission.cur;
  mission.cur = null; mission.wait = M.gap; mission.flash = 3; mission.result = ok ? `Missão cumprida! +${fmt(m.reward)} moedas` : 'Missão falhou';
  if (ok) state.addMoney(m.reward);
  state.emit('missionEnd', { ok, reward: m.reward });
}

const progress = (state, type, n = 1) => {
  const m = mission.cur;
  if (!m || m.type !== type) return;
  m.have += n;
  if (m.have >= m.goal) end(state, true);
};

export function init({ state }) {
  state.on('fishServed', () => { served.push(time); progress(state, 'serve'); });
  state.on('sale', e => { sales.push(time); progress(state, 'orders'); if (e.vip) progress(state, 'vip'); });
  state.on('customerLost', () => { if (mission.cur?.type === 'keep') end(state, false); });
  window.__mission = { mission, start: t => start(state, t) };
}

export function update(dt, { state, modal }) {
  if (modal) return;   // painel aberto: o tempo da missão não corre
  time += dt;
  while (served.length && served[0] < time - 60) served.shift();
  while (sales.length && sales[0] < time - 60) sales.shift();
  mission.flash = Math.max(0, mission.flash - dt);
  const m = mission.cur;
  if (!m) {
    if (Object.keys(state.unlocked).length < M.unlockPads || !crowds.some(c => c.queue.length)) return;
    mission.wait -= dt;
    if (mission.wait <= 0) start(state);
    return;
  }
  m.left -= dt;
  if (m.type === 'keep') { m.have = Math.min(m.goal, Math.floor(m.time - m.left)); if (m.left <= 0) end(state, true); }
  else if (m.left <= 0) end(state, false);
}
