import { config } from './config.js';
import { kitchen } from './stations.js';
import * as pads from './pads.js';
import * as up from './upgrades.js';
import * as money from './money.js';
import * as audio from './audio.js';
import { tut } from './tutorial.js';
import { wood } from './firewood.js';
import * as retention from './retention.js';
import { ev } from './events.js';
import { mission } from './missions.js';
import * as albumMod from './album.js';
import { watchVersion } from './update.js';
import { cleanName } from './ranking.js';
import { village, villageName, keyOf, preview, nextStop, nextStars, waiting, canMove, isOpen } from './village.js';
import { fmt } from './state.js';
import * as log from './log.js';
import * as crops from './crops.js';
import * as attendants from './attendants.js';
import * as golden from './golden.js';

// Progresso em localStorage (chave versionada). Salva a cada config.save.interval s e em visibilitychange/pagehide.
// Restaura: dinheiro, renda total, pads (via pads.restore, silencioso), nível, estoques da cozinha, posição e som.
// ?reset na URL apaga o save. O botão "Reiniciar jogo" (título e metas, panels.js) usa resetGame().
// Prévia (?pais=, village.js): nada aqui lê, grava ou apaga o save de verdade.
const S = config.save;
let ctx = null, timer = 0, resetting = false, notice = '';
let last = null;   // texto do save que esta página leu ou gravou por último
// o que é de um destino só (vai para `destinos` quando se sai dele); o resto do save vale para o jogo todo
const LOCAL = ['money', 'totalEarned', 'level', 'nv', 'extra', 'falta', 'livre', 'chests', 'kitchen', 'player', 'reputation', 'wood', 'gasto', 'village', 'pais', 'giro', 'missoes', 'eventWait'];

export function snapshot() {
  const { state, player } = ctx, p = player.group.position;
  return {
    v: S.version, t: retention.seenAt(),
    money: state.money, totalEarned: state.totalEarned, level: state.level,
    ...up.snapshot(), falta: pads.snapshot(), livre: village.free,   // níveis (nv) e o que já foi pago do próximo
    chests: money.snapshot(),
    kitchen: { raw: kitchen.rawStock, cooked: kitchen.cooked + attendants.held(), trays: kitchen.trays.map(t => t.stock), tank: kitchen.tankStock, pantry: crops.snapshot() },
    player: { x: p.x, z: p.z },
    muted: audio.isMuted(), tutorialDone: tut.done,
    // campos dos desafios: opcionais (saves antigos usam os padrões), por isso a versão continua 1
    reputation: state.reputation, wood: wood.fuel, tips: Object.keys(state.tips),
    volta: retention.snapshot(),
    album: albumMod.album.found, avatar: albumMod.album.avatar, atendentes: [...albumMod.stalls], eventWait: ev.wait, missoes: mission.done,
    village: village.n, stars: village.stars,   // saves antigos não têm: vila 0, sem estrelas
    dourado: golden.snapshot(),   // s até o próximo peixe dourado (vale para o jogo todo)
    avisadas: village.told,   // estrelas dos níveis já avisadas (o total delas se recalcula pelos níveis)
    cofre: village.vault, apelido: state.nick, tempo: Math.floor(state.played),   // ranking (opcionais)
    pais: village.id, giro: village.lap, selos: village.stamps,   // destino, volta da rota e carimbos do passaporte
    compras: village.owned, pago: village.paid, marcos: village.marks, gasto: village.spent,   // países comprados, pagamento parcial e marcos
    reg: log.snapshot(),   // registro de ritmo (opcional)
    destinos: village.dest,   // progresso dos outros destinos (opcional)
  };
}

/** outra aba gravou depois desta? Gravar agora apagaria o progresso dela. */
function stale() {
  const now = localStorage.getItem(S.key);
  return now !== null && now !== last;
}
function write(d) {
  if (stale()) { if (!document.hidden) otherTab(); return false; }
  const text = JSON.stringify(d);
  localStorage.setItem(S.key, text);
  last = text;
  return true;
}
/** esta aba ficou para trás: para o jogo e oferece continuar daqui, com o progresso mais novo */
function otherTab() {
  if (document.getElementById('outra-aba')) return;
  ctx.paused = true;
  const box = document.createElement('div');
  box.id = 'outra-aba';
  box.style.cssText = 'position:fixed;inset:0;z-index:30;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;padding:20px;background:rgba(8,14,36,.8);color:#fff6e6;font:900 19px/1.35 system-ui,sans-serif;text-align:center;';
  box.innerHTML = '<div>O jogo foi aberto em outra aba.</div><button style="min-height:52px;padding:0 24px;border:2px solid #14264a;border-radius:26px;background:#ff8a5b;color:#14264a;font:900 17px system-ui,sans-serif;cursor:pointer">Continuar aqui</button>';
  box.addEventListener('pointerdown', e => e.stopPropagation());   // não inicia o joystick
  box.lastChild.addEventListener('click', () => { resetting = true; location.reload(); });
  document.body.appendChild(box);
}

/** guarda o destino atual em `destinos` e devolve o que vale para o jogo todo */
function depart() {
  const d = snapshot(), r = {};
  for (const k of LOCAL) { r[k] = d[k]; delete d[k]; }
  Object.assign(r, { rate: retention.departRate(), pending: d.volta.pending, ajuda: retention.hasHelpers(), left: Date.now() });
  d.t = r.left;
  d.destinos = { ...d.destinos, [keyOf(r.pais, r.giro)]: r };
  return d;
}

/** grava o jogo no destino `r` (o que os ajudantes juntaram entra no caixa dele, uma vez) e recarrega */
function arrive(d, r) {
  const { rate = 0, pending = 0, ajuda, left, ...local } = r, gain = waiting(r);
  delete d.destinos[keyOf(r.pais, r.giro)];
  const next = { ...d, nv: {}, ...local, volta: { ...d.volta, rate, pending }, coletado: gain };
  if (gain) { next.money = (local.money || 0) + gain; next.totalEarned = (local.totalEarned || 0) + gain; }
  try { if (!write(next)) return false; } catch (e) { return false; }
  resetting = true;   // o autosave e o pagehide não podem sobrescrever
  location.reload();
  return true;
}

/** Prestígio: segue para o próximo destino, que começa zerado; o atual fica guardado. */
export function moveVillage() {
  if (preview || resetting || !ctx || !canMove(ctx.state) || !isOpen(nextStop().id)) return false;
  const to = nextStop(), stars = village.stars + nextStars(ctx.state);
  const n = 1 + Math.max(village.n, ...Object.values(village.dest).map(r => r.village));
  log.add('>' + keyOf(to.id, to.lap));
  const d = Object.assign(depart(), { stars, selos: [...new Set([...village.stamps, to.id])], tutorialDone: true });
  return arrive(d, { village: n, pais: to.id, giro: to.lap });
}

/** volta a um destino já visitado (ida e volta grátis, nada se perde) */
export function goTo(key) {
  if (preview || resetting || !ctx || !village.dest[key]) return false;
  return arrive(depart(), village.dest[key]);
}

export function save() {
  if (preview || resetting || !ctx) return false;
  try { return write(snapshot()); } catch (e) { return false; }
}

export function clearSave() {
  if (preview) return;
  resetting = true; try { localStorage.removeItem(S.key); } catch (e) { /* sem storage */ }
}

function read() {
  if (preview) return null;
  try {
    const d = JSON.parse(localStorage.getItem(S.key) || 'null');
    return d && d.v === S.version ? d : null;   // versão diferente = ignora
  } catch (e) { return null; }
}

const num = (v, d = 0) => (Number.isFinite(v) ? v : d);

export function restore(d) {
  const { state, player } = ctx;
  const old = pads.restore(d);   // save antigo: ladrilhos viram níveis e o pago pela metade volta em moedas
  if (old.free) village.free = true;
  money.restore(d.chests);
  state.reputation = Math.min(5, Math.max(1, num(d.reputation, config.patience.repStart)));
  if (Array.isArray(d.wood)) d.wood.forEach((v, i) => { if (i < wood.fuel.length && Number.isFinite(v)) wood.fuel[i] = Math.min(config.wood.max, Math.max(0, v)); });
  if (Array.isArray(d.tips)) d.tips.forEach(id => { state.tips[id] = true; });
  state.nick = cleanName(d.apelido); state.played = Math.max(0, num(d.tempo));
  state.money = Math.max(0, num(d.money)) + old.refund; state.totalEarned = Math.max(0, num(d.totalEarned));
  const L = config.levels; let lv = 1;
  while (lv < L.length && state.totalEarned >= L[lv]) lv++;
  lv = Math.max(lv, Math.min(L.length, Math.floor(num(d.level, 1))));   // limiares mudaram: o nível salvo não cai
  state.level = lv; state.levelMul = 1 + config.levelPriceBonus * (lv - 1);
  state.emit('levelRestored', { level: lv });
  const k = d.kitchen || {};
  kitchen.rawStock = Math.max(0, Math.floor(num(k.raw))); kitchen.cooked = Math.max(0, Math.floor(num(k.cooked)));
  (k.trays || []).forEach((s, i) => { if (kitchen.trays[i]) kitchen.trays[i].stock = Math.max(0, Math.floor(num(s))); });
  if (Number.isFinite(k.tank)) kitchen.tankStock = Math.min(config.tank.stockMax, Math.max(0, k.tank));
  if (d.kitchen) crops.restore(k.pantry);   // destino recém-aberto não tem `kitchen`: fica com a despensa de chegada
  if (d.player && Number.isFinite(d.player.x) && Number.isFinite(d.player.z)) player.group.position.set(d.player.x, 0, d.player.z);
  if (typeof d.muted === 'boolean') audio.setMuted(d.muted);
  tut.done = d.tutorialDone !== false || state.buys > 0;   // fechou antes da 1ª compra: o tutorial continua
  retention.restore(d.volta, d.t);
  log.restore(d.reg, d.t);
  albumMod.restore(d.album, d.avatar);
  albumMod.restoreStalls(d.atendentes);
  if (Number.isFinite(d.eventWait)) ev.wait = Math.max(20, d.eventWait);
  golden.restore(d.dourado);
  mission.done = Math.max(0, Math.floor(d.missoes) || 0);
  if (d.coletado > 0) notice = `💰 Coletado em ${villageName()}: +${fmt(d.coletado)} moedas`;
  state.emit('moneyChanged', state.money);
}

export const hasSave = () => read() !== null;

/** Jogo novo de verdade: apaga todas as chaves do jogo (menos a do som) e recarrega. */
export function resetGame() {
  if (preview) return location.reload();
  resetting = true;   // o autosave e o pagehide não podem regravar antes do reload
  try {
    Object.keys(localStorage).filter(k => k.startsWith('snowTycoon.') && k !== config.audio.muteKey).forEach(k => localStorage.removeItem(k));
  } catch (e) { /* sem storage */ }
  location.reload();
}

export function init(c) {
  ctx = c;
  const q = new URLSearchParams(location.search);
  if (preview) { c.state.money = config.preview.money; c.state.emit('moneyChanged', c.state.money); }
  else if (q.has('reset')) {
    clearSave(); resetting = false;
    try { localStorage.removeItem(S.key); } catch (e) { /* sem storage */ }
    q.delete('reset');
    history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q : '') + location.hash);
  }
  const d = read();
  let ok = !!d;
  if (!preview) try { last = localStorage.getItem(S.key); } catch (e) { /* sem storage */ }
  // cópia do save como estava antes das melhorias de 5 níveis: gravada uma vez só, nunca por cima
  if (d && last) try { if (localStorage.getItem(S.key + '.antes5') === null) localStorage.setItem(S.key + '.antes5', last); } catch (e) { /* sem espaço */ }
  if (d) try { restore(d); c.loaded = true; } catch (e) { ok = false; console.error(e); }
  // save que não abre (cortado, de versão futura): guarda o original antes que o autosave escreva por cima
  if (last && !ok) try { localStorage.setItem(S.key + '.bak', last); } catch (e) { /* sem espaço */ }
  watchVersion(save);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) save();
    else if (!preview && !resetting) try { if (stale()) { resetting = true; location.reload(); } } catch (e) { /* sem storage */ }   // jogaram em outra aba: abre o mais novo
  });
  window.addEventListener('pagehide', save);
  window.__save = { save, snapshot, restore, clearSave, read };
}

export function update(dt) {
  if (notice) { ctx.state.emit('tip', { text: notice }); notice = ''; }   // no 1º passo o HUD já escuta
  timer += dt; ctx.state.played += dt;
  if (timer >= S.interval) { timer = 0; save(); }
}
