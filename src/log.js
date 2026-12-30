import { config } from './config.js';
import { state, fmt } from './state.js';
import * as pads from './pads.js';
import * as up from './upgrades.js';
import * as retention from './retention.js';
import { input } from './input.js';
import { village, villageName, look, keyOf, nextStop, preview, canMove, isOpen, waiting, totalStars, peso, progresso } from './village.js';

// Registro de ritmo: quando cada compra aconteceu, em segundos jogados (state.played). Só neste aparelho, nada vai pela rede.
// Vai no save, no campo opcional `reg`: d = tempo jogado quando a medição começou, p = parado (sem toque), o = fora do jogo,
// a = o que já existia antes da medição, v = 1ª venda já contada, x = eventos antigos descartados,
// e = [[código, jogado, saldo, destino]]; código: '$' 1ª venda, 'id:n' melhoria no nível n (escala antiga, como o save), '=id' país pago, '>id' viagem
// a um destino novo; destino = chave de onde aconteceu (keyOf; eventos antigos não têm e são deduzidos pelas viagens).
// Saves antigos têm os códigos dos ladrilhos de antes dos níveis ('carry', 'r_price:2'...).
const L = config.log;
const OLD = { carry: 'CARGA +6', speed: 'VELOCIDADE', pesca2: 'PESCA x1.6', oven: 'FORNO', belt: 'ESTEIRA', caixa2: 'CAIXA Nv2', caixa3: 'CAIXA Nv3',
  queue1: 'CLIENTES', queue2: 'FILA MAIOR', expand: 'EXPANDIR', expand2: 'EXPANDIR 2', hazard: 'ESTEIRA+', serve: 'ESTEIRA SERVIR', serve2: 'SERVIR+',
  price: 'PREÇO x1.5', carregador2: 'CARREGADOR 2', r_speed: 'VELOCIDADE', r_carry: 'CARGA +2', r_oven: 'FORNO', r_price: 'PREÇO +8%' };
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
  reg.e.push([code, Math.floor(state.played), Math.floor(state.money), keyOf(village.id, village.lap)]);
  while (reg.e.length > L.max) { reg.e.shift(); reg.x++; }
}

// o que o save já tinha quando a medição começou
function fresh() {
  const a = config.upgrades.filter(d => up.lv(d.id)).map(d => `${d.id}:${up.lv(d.id) * peso(d)}`);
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
  state.on('padBought', e => add(`${e.id}:${e.lv * peso(e.id)}`));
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

// nome do destino a partir da chave 'id' ou 'id:volta'
const place = key => { const [id, lap] = key.split(':'); return villageName(id, Number(lap) || 0); };

function label(code) {
  if (code === '$') return 'Primeira venda';
  if (code[0] === '=') return `País pago: ${look(code.slice(1)).name}`;
  if (code[0] === '>') return `Viagem: ${place(code.slice(1))}`;
  const [id, lv] = code.split(':');
  return `${(lv && up.def(id)?.label) || OLD[id] || up.def(id)?.label || id}${lv ? ` Nv${Math.ceil(lv / peso(id))}` : ''}`;
}

// próximo objetivo: o país (patamar de níveis atingido) ou a melhoria liberada que falta menos
function goal() {
  if (canMove(state)) {
    const to = nextStop(), price = look(to.id).ticket;
    if (isOpen(to.id)) return { name: `viajar para ${villageName(to.id, to.lap)}`, price: 0, left: 0 };
    return { name: `país ${look(to.id).name}`, price, left: price - (village.paid[to.id] ?? 0) };
  }
  const p = pads.current();
  return p ? { name: `${p.label} Nv${up.lv(p.id) + 1}`, price: p.cost, left: p.left } : null;
}

/** { info: [[rótulo, valor]], before, rows: [{ name, where, t, gap, money, longest }] }; null na prévia */
export function report() {
  if (!reg) return null;
  const played = Math.floor(state.played), measured = Math.max(0, played - reg.d), idle = Math.min(measured, Math.round(reg.p));
  let prev = reg.x ? null : reg.d;   // com eventos descartados, o 1º que sobrou não tem intervalo
  let at = reg.a.find(c => c[0] === '>')?.slice(1) ?? config.villages.list[0].id;
  const rows = reg.e.map(([code, t, money, dest]) => {
    const gap = prev == null ? null : Math.max(0, t - prev);
    prev = t;
    if (code[0] === '>') at = code.slice(1);
    const where = code[0] === '>' ? '' : place(typeof dest === 'string' ? dest : at);
    return { name: label(code), where, t, gap, money: num(money), longest: false };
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
    ['Níveis comprados', `${state.niveis} (viajar: ${config.travel.levels})`],
    ['Moedas', fmt(state.money)],
    ...Object.values(village.dest).sort((a, b) => a.village - b.village).map(r => [
      `Guardado: ${villageName(r.pais, r.giro)}`,
      `${progresso(r.nv).niveis} níveis, caixa ${fmt(r.money || 0)}, esperando ${fmt(waiting(r) + (r.pending || 0))}`,
    ]),
    ['Cofre', fmt(village.vault)],
    ['Estrelas', village.bonus ? `${totalStars()} (viagem ${village.stars} + níveis ${village.bonus})` : String(village.stars)],
    ['Renda por minuto', fmt(Math.round(perSec * 60))],
    ['Próximo objetivo', next],
  ];
  if (rows.length) info.push(['Desde a última compra', time(played - reg.e[reg.e.length - 1][1])]);
  return { info, before: reg.a.map(label).join(', '), rows };
}

export function text() {
  const r = report();
  if (!r) return 'Snow Tycoon: a prévia não registra o progresso.';
  const list = r.rows.map((e, i) => `${i + 1}. ${time(e.t)}${e.gap == null ? '' : ` (+${time(e.gap)})`} ${e.name}${e.where ? ` [${e.where}]` : ''} · saldo ${fmt(e.money)}${e.longest ? '  << maior espera' : ''}`);
  return [
    'Snow Tycoon: meu progresso',
    ...r.info.map(([k, v]) => `${k}: ${v}`),
    ...(r.before ? [`Antes da medição: ${r.before}`] : []),
    'Compras (tempo jogado, +intervalo desde a anterior):',
    ...(list.length ? list : ['nenhuma desde o começo da medição']),
  ].join('\n');
}
