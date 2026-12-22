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
import { village, preview, nextStop, starsFor, canMove, isOpen } from './village.js';
import * as log from './log.js';

// Progresso em localStorage (chave versionada). Salva a cada config.save.interval s e em visibilitychange/pagehide.
// Restaura: dinheiro, renda total, pads (via pads.restore, silencioso), nível, estoques da cozinha, posição e som.
// ?reset na URL apaga o save. O botão "Reiniciar jogo" (título e metas, panels.js) usa resetGame().
// Prévia (?pais=, village.js): nada aqui lê, grava ou apaga o save de verdade.
const S = config.save;
let ctx = null, timer = 0, resetting = false;

export function snapshot() {
  const { state, player } = ctx, p = player.group.position;
  return {
    v: S.version, t: retention.seenAt(),
    money: state.money, totalEarned: state.totalEarned, level: state.level,
    ...up.snapshot(), falta: pads.snapshot(), livre: village.free,   // níveis (nv) e o que já foi pago do próximo
    chests: money.snapshot(),
    kitchen: { raw: kitchen.rawStock, cooked: kitchen.cooked, trays: kitchen.trays.map(t => t.stock), tank: kitchen.tankStock },
    player: { x: p.x, z: p.z },
    muted: audio.isMuted(), tutorialDone: tut.done,
    // campos dos desafios: opcionais (saves antigos usam os padrões), por isso a versão continua 1
    reputation: state.reputation, wood: wood.fuel, tips: Object.keys(state.tips),
    volta: retention.snapshot(),
    album: albumMod.album.found, avatar: albumMod.album.avatar, eventWait: ev.wait, missoes: mission.done,
    village: village.n, stars: village.stars,   // saves antigos não têm: vila 0, sem estrelas
    cofre: village.vault, apelido: state.nick, tempo: Math.floor(state.played),   // ranking (opcionais)
    pais: village.id, giro: village.lap, selos: village.stamps,   // destino, volta da rota e carimbos do passaporte
    compras: village.owned, pago: village.paid, marcos: village.marks, gasto: village.spent,   // países comprados, pagamento parcial e marcos
    reg: log.snapshot(),   // registro de ritmo (opcional)
  };
}

/** Prestígio: grava um save zerado no próximo destino (ficam álbum, metas, sequência diária, dicas e som) e recarrega. */
export function moveVillage() {
  if (preview || resetting || !ctx || !canMove(ctx.state) || !isOpen(nextStop().id)) return false;
  const to = nextStop();
  log.add('>' + to.id);
  const d = snapshot();
  const next = {
    reg: d.reg, nv: {},
    v: S.version, t: Date.now(), village: village.n + 1, stars: village.stars + starsFor(ctx.state.totalEarned),
    pais: to.id, giro: to.lap, selos: [...new Set([...village.stamps, to.id])],
    compras: d.compras, pago: d.pago, marcos: d.marcos,
    cofre: village.vault + Math.floor(d.money), apelido: d.apelido, tempo: d.tempo,   // a sobra do caixa vai para o cofre
    muted: d.muted, tutorialDone: true, tips: d.tips, album: d.album, avatar: d.avatar,
    volta: { goals: d.volta.goals, done: d.volta.done, day: d.volta.day, streak: d.volta.streak, rate: 0, pending: 0 },
  };
  try { localStorage.setItem(S.key, JSON.stringify(next)); } catch (e) { return false; }
  resetting = true;   // o autosave e o pagehide não podem sobrescrever
  location.reload();
  return true;
}

export function save() {
  if (preview || resetting || !ctx) return false;
  try { localStorage.setItem(S.key, JSON.stringify(snapshot())); return true; } catch (e) { return false; }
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
  if (d.player && Number.isFinite(d.player.x) && Number.isFinite(d.player.z)) player.group.position.set(d.player.x, 0, d.player.z);
  if (typeof d.muted === 'boolean') audio.setMuted(d.muted);
  if (d.tutorialDone) tut.done = true;
  retention.restore(d.volta, d.t);
  log.restore(d.reg, d.t);
  albumMod.restore(d.album, d.avatar);
  if (Number.isFinite(d.eventWait)) ev.wait = Math.max(20, d.eventWait);
  mission.done = Math.max(0, Math.floor(d.missoes) || 0);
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
  if (d) { restore(d); c.loaded = true; }
  watchVersion(save);
  document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
  window.addEventListener('pagehide', save);
  window.__save = { save, snapshot, restore, clearSave, read };
}

export function update(dt) {
  timer += dt; ctx.state.played += dt;
  if (timer >= S.interval) { timer = 0; save(); }
}
