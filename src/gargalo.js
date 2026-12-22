import { config } from './config.js';
import { kitchen } from './stations.js';
import { crowds, crowdCap } from './customers.js';
import { wood } from './firewood.js';
import { usesWood } from './village.js';
import { chests, ready } from './money.js';
import * as pads from './pads.js';
import * as crops from './crops.js';

// Indicador discreto do gargalo atual, para o jogador escolher onde investir. Amostra a cadeia (peixe -> preparo ->
// entrega -> coleta) a cada config.bottleneck.every s e mostra o que mais se repete.
const B = config.bottleneck;
export const LABELS = {
  peixe: '🎣 Falta peixe', transporte: '📦 Falta levar peixe', preparo: '🍳 Preparo lento', lenha: '🪵 Falta lenha',
  entrega: '🚚 Entrega lenta', fila: '👥 Fila cheia', coleta: '💰 Moedas paradas', clientes: '📣 Poucos clientes',
  ...Object.fromEntries(crops.recipe.map(id => [id, `${config.crops.kinds[id].emoji} Falta ${config.crops.kinds[id].name}`])),
};
/** matéria-prima que está parando o preparo (há peixe esperando) */
const lacking = () => (kitchen.rawStock >= 1 ? crops.missing() : null);
const score = Object.fromEntries(Object.keys(LABELS).map(k => [k, 0]));
export const bottleneck = { cur: null };
let chip = null, t = 0;

/** o que está segurando a cadeia agora (ou null) */
export function sample(state) {
  const active = crowds.filter(cr => cr.cfg.active);
  if (lacking()) return lacking();
  if (active.some(cr => cr.queue.length && kitchen.trays[cr.i].stock < 1)) {   // tem fila sem comida na barraca
    if (kitchen.cooked >= Math.max(8, config.chef.batch * 2)) return 'entrega';   // pilha parada, não o lote que acabou de sair
    if (usesWood(state) && wood.fuel.slice(0, state.chefCount).some(f => f < config.wood.perBatch)) return 'lenha';
    if (kitchen.rawStock >= config.chef.batch) return 'preparo';
    return kitchen.tankStock < state.carryCap * 0.6 ? 'peixe' : 'transporte';   // nem meia viagem no buraco
  }
  const next = pads.current();
  if (!state.registerLv && next && state.money < next.left && chests.reduce((a, c) => a + ready(c), 0) >= next.left) return 'coleta';
  if (active.every(cr => cr.queue.length >= crowdCap(cr))) return 'fila';
  if (active.every(cr => cr.queue.length <= 2 && kitchen.trays[cr.i].stock >= 6)) return 'clientes';
  return null;
}

export function init(ctx) {
  chip = document.createElement('div');
  chip.id = 'gargalo';
  chip.style.cssText = 'display:none;position:absolute;right:calc(env(safe-area-inset-right) + 8px);bottom:calc(env(safe-area-inset-bottom) + 68px);padding:3px 10px;border-radius:12px;background:rgba(16,30,62,.78);border:1px solid rgba(255,255,255,.45);color:#fff;font:800 12px system-ui,sans-serif;white-space:nowrap;pointer-events:none;';
  document.getElementById('hud').appendChild(chip);
  window.__gargalo = { bottleneck, sample: () => sample(ctx.state), score };
}

export function update(dt, { state, modal }) {
  if (modal || (t += dt) < B.every) return;
  t = 0;
  const now = state.buys ? sample(state) : lacking();   // antes da 1ª compra quem guia é o tutorial
  for (const k in score) score[k] += ((now === k ? 1 : 0) - score[k]) * B.smooth;
  const top = Object.keys(score).reduce((a, k) => (score[k] > score[a] ? k : a));
  if (score[top] >= B.show) bottleneck.cur = top;
  else if (bottleneck.cur && score[bottleneck.cur] < B.hide) bottleneck.cur = null;
  const text = bottleneck.cur ? LABELS[bottleneck.cur] : '';
  if (chip.textContent !== text) { chip.textContent = text; chip.style.display = text ? 'block' : 'none'; }
}
