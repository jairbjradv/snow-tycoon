import { config } from './config.js';
import { state, fmt } from './state.js';
import * as pads from './pads.js';
import * as retention from './retention.js';
import { input } from './input.js';
import { village, villageName, look, nextStop, preview, canMove, isOpen } from './village.js';

// Registro de ritmo: quando cada compra aconteceu, em segundos jogados (state.played). Só neste aparelho, nada vai pela rede.
// Vai no save, no campo opcional `reg`: d = tempo jogado quando a medição começou, p = parado (sem toque), o = fora do jogo,
// a = o que já existia antes da medição, v = 1ª venda já contada, x = eventos antigos descartados,
// e = [[código, jogado, saldo]]; código: '$' 1ª venda, 'id' ladrilho, 'id:n' repetível nível n, '=id' país pago, '>id' viagem.
const L = config.log;
let reg = null;   // null na prévia
let quiet = 0, held = false, hiddenAt = null;

const num = v => (Number.isFinite(v) && v > 0 ? v : 0);

export const snapshot = () => (reg ? { ...reg, p: Math.round(reg.p), o: Math.round(reg.o) } : undefined);

/** r = campo `reg` do save; t = quando o jogo foi visto pela última vez (o intervalo até agora conta como fora) */
export function restore(r, t) {
  if (preview || !r || !Array.isArray(r.e)) return;   // save antigo: init começa a medir agora
  reg = {
    d: num(r.d), p: num(r.p), o: num(r.o) + (Number.isFinite(t) ? num((Date.now() - t) / 1000) : 0),
    a: Array.isArray(r.a) ? r.a.filter(c => typeof c === 'string') : [], v: r.v ? 1 : 0, x: num(r.x),
    e: r.e.filter(x => Array.isArray(x) && typeof x[0] === 'string' && Number.isFinite(x[1])),
  };
}

export function add(code) {
  if (!reg) return;
  reg.e.push([code, Math.floor(state.played), Math.floor(state.money)]);
  while (reg.e.length > L.max) { reg.e.shift(); reg.x++; }
}

// o que o save já tinha quando a medição começou
function fresh() {
  const a = pads.boughtIds();
  for (const [id, r] of Object.entries(pads.repeatState())) if (r.lv) a.push(`${id}:${r.lv}`);
  for (const id of village.owned) a.push('=' + id);
  if (village.n) a.push('>' + village.id);
  const sold = state.totalEarned > 0 || village.n > 0;
  if (sold) a.unshift('$');
  return { d: Math.floor(state.played), p: 0, o: 0, a, v: sold ? 1 : 0, x: 0, e: [] };
}

export function init() {
  if (preview) return;
  reg ??= fresh();
  state.on('sale', () => { if (!reg.v) { reg.v = 1; add('$'); } });
  state.on('padBought', e => add(e.repeat ? `${e.id}:${pads.repeatState()[e.id].lv}` : e.id));
  state.on('countryPaid', e => add('=' + e.id));
  const up = () => { held = false; quiet = 0; };
  window.addEventListener('pointerdown', () => { held = true; quiet = 0; }, true);
  window.addEventListener('pointerup', up, true);
  window.addEventListener('pointercancel', up, true);
  window.addEventListener('keydown', () => { quiet = 0; }, true);
  window.addEventListener('blur', up);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { hiddenAt ??= Date.now(); return; }
    if (hiddenAt) reg.o += num((Date.now() - hiddenAt) / 1000);
    hiddenAt = null; up();
  });
}

export function update(dt) {
  if (!reg) return;
  if (held || input.active) { quiet = 0; return; }
  quiet += dt;
  if (quiet > L.idle) reg.p += Math.min(dt, quiet - L.idle);
}

// ---- relatório (tela Admin e texto copiado) ----
export function time(s) {
  s = Math.max(0, Math.round(s));
  const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, ss = String(s % 60).padStart(2, '0');
  return h ? `${h}h${String(m).padStart(2, '0')}m${ss}s` : m ? `${m}m${ss}s` : `${s}s`;
}

function label(code) {
  if (code === '$') return 'Primeira venda';
  if (code[0] === '=') return `País pago: ${look(code.slice(1)).name}`;
  if (code[0] === '>') return `Viagem: ${look(code.slice(1)).name}`;
  const [id, lv] = code.split(':');
  const def = config.pads.find(d => d.id === id) ?? config.repeat.find(d => d.id === id);
  return `${def?.label ?? id}${lv ? ` Nv${lv}` : ''}`;
}

// próximo objetivo: o país (restaurante completo) ou o ladrilho à mostra que falta menos
function goal() {
  if (canMove(state)) {
    const to = nextStop(), price = look(to.id).ticket;
    if (isOpen(to.id)) return { name: `viajar para ${villageName(to.id, to.lap)}`, price: 0, left: 0 };
    return { name: `país ${look(to.id).name}`, price, left: price - (village.paid[to.id] ?? 0) };
  }
  const p = pads.progress().map(s => ({ ...s, def: config.pads.find(d => d.id === s.id) }))
    .filter(s => !s.def.optional).sort((a, b) => a.left - b.left)[0];
  return p ? { name: p.def.label, price: p.def.cost, left: p.left } : null;
}

/** { info: [[rótulo, valor]], before, rows: [{ name, t, gap, money, longest }] }; null na prévia */
export function report() {
  if (!reg) return null;
  const played = Math.floor(state.played), measured = Math.max(0, played - reg.d), idle = Math.min(measured, Math.round(reg.p));
  let prev = reg.x ? null : reg.d;   // com eventos descartados, o 1º que sobrou não tem intervalo
  const rows = reg.e.map(([code, t, money]) => {
    const gap = prev == null ? null : Math.max(0, t - prev);
    prev = t;
    return { name: label(code), t, gap, money: num(money), longest: false };
  });
  const max = Math.max(0, ...rows.map(r => r.gap ?? 0));
  const top = max > 0 && rows.find(r => r.gap === max);
  if (top) top.longest = true;

  const perSec = retention.rate(), g = goal();
  let next = '—';
  if (g) {
    const miss = Math.max(0, g.left - Math.floor(state.money));
    const eta = !miss ? 'já dá para comprar' : perSec > 0 ? `faltam ${fmt(miss, Math.ceil)}, cerca de ${time(miss / perSec)}` : `faltam ${fmt(miss, Math.ceil)}, sem renda recente`;
    next = g.price ? `${g.name} ${fmt(g.price)} (${eta})` : g.name;
  }
  const ver = document.querySelector('script[src*="src/main.js"]')?.getAttribute('src').split('?v=')[1] ?? 'local';
  const info = [
    ['Versão', ver],
    ['Jogado', time(played)],
    ['Medido', `${time(measured)}: ativo ${time(measured - idle)}, parado ${time(idle)}`],
    ['Fora do jogo', time(reg.o)],
    ['País', villageName()],
    ['Moedas', fmt(state.money)],
    ['Cofre', fmt(village.vault)],
    ['Estrelas', String(village.stars)],
    ['Renda por minuto', fmt(Math.round(perSec * 60))],
    ['Próximo objetivo', next],
  ];
  if (rows.length) info.push(['Desde a última compra', time(played - reg.e[reg.e.length - 1][1])]);
  return { info, before: reg.a.map(label).join(', '), rows };
}

export function text() {
  const r = report();
  if (!r) return 'Snow Tycoon: a prévia não registra o progresso.';
  const list = r.rows.map((e, i) => `${i + 1}. ${time(e.t)}${e.gap == null ? '' : ` (+${time(e.gap)})`} ${e.name} · saldo ${fmt(e.money)}${e.longest ? '  << maior espera' : ''}`);
  return [
    'Snow Tycoon: meu progresso',
    ...r.info.map(([k, v]) => `${k}: ${v}`),
    ...(r.before ? [`Antes da medição: ${r.before}`] : []),
    'Compras (tempo jogado, +intervalo desde a anterior):',
    ...(list.length ? list : ['nenhuma desde o começo da medição']),
  ].join('\n');
}
