import { config } from './config.js';
import { priceMul, patienceOn } from './customers.js';
import { mission, missionText } from './missions.js';
import { spoil } from './spoil.js';
import { coinIcon } from './models.js';
import { fmt } from './state.js';
import { village, villageName, preview, totalStars, behind, levelStars } from './village.js';
import { motion, spring } from './feel.js';
import { open as openPanel } from './panels.js';
import { recipe } from './crops.js';

// Painel: barra superior em 2 linhas (som/dinheiro/nível e estrelas/missão/pilha), pilha de avisos embaixo,
// toasts no centro e tela de título. A barra é transparente e flutua sobre o cenário (world.js compensa o enquadramento).
const NAVY = 'rgba(16,30,62,.82)';
const coin = (px = 16) => `<img alt="moedas" src="${coinIcon()}" style="width:${px}px;height:${px}px;vertical-align:-0.15em;margin-right:3px">`;
const el = (css, parent, tag = 'div') => { const d = document.createElement(tag); d.style.cssText = css; parent?.appendChild(d); return d; };

const CSS = `
#hud { font-family: system-ui, sans-serif; }
#hudbar { position:absolute; top:0; left:env(safe-area-inset-left); right:env(safe-area-inset-right); height:calc(env(safe-area-inset-top) + 118px); pointer-events:none; }
#hudbar::before { content:''; position:absolute; left:0; right:0; top:0; height:calc(env(safe-area-inset-top) * 1.4); background:linear-gradient(rgba(13,22,56,.45), rgba(13,22,56,0)); }
@media (prefers-reduced-motion: reduce) { #titulo p, #volta-btn i, #album-btn i { animation:none !important; } }
#hud.titulo > :not(#titulo) { opacity:0 !important; }
#hudbar .chip { border-radius:12px; background:${NAVY}; color:#fff; font-weight:800; text-align:center; box-sizing:border-box; height:46px; flex:none; width:72px; display:flex; flex-direction:column; justify-content:center; line-height:1.15; }
#titulo { position:absolute; inset:0; z-index:10; pointer-events:auto; cursor:pointer; display:flex; flex-direction:column; align-items:center; text-align:center; transition:opacity .45s; background:linear-gradient(rgba(13,22,56,.35), rgba(13,22,56,0) 38%, rgba(13,22,56,0) 62%, rgba(13,22,56,.65)); }
#titulo h1 { margin:calc(env(safe-area-inset-top) + 7vh) 12px 0; font-size:min(15vw, 11vh, 92px); line-height:.95; font-weight:900; letter-spacing:-.02em; color:#fff6e6; -webkit-text-stroke:3px #14264a; paint-order:stroke fill; text-shadow:0 6px 0 #14264a, 0 0 26px rgba(95,224,192,.8); }
#titulo h2 { margin:12px 0 0; padding:5px 18px; border-radius:20px; background:#ff8a5b; color:#14264a; font-size:min(5vw, 22px); font-weight:900; letter-spacing:.12em; }
#titulo p { margin:auto 0 calc(env(safe-area-inset-bottom) + 12vh); padding:14px 30px; border-radius:30px; background:#fff6e6; color:#14264a; font-size:20px; font-weight:900; box-shadow:0 5px 0 #14264a; animation:pulsa 1.1s ease-in-out infinite alternate; }
#titulo button { position:absolute; bottom:calc(env(safe-area-inset-bottom) + 2.5vh); min-height:48px; padding:0 22px; border-radius:24px; border:2px solid #fff6e6; background:rgba(16,30,62,.85); color:#fff6e6; font:900 16px system-ui,sans-serif; cursor:pointer; }
@keyframes pulsa { to { transform:scale(1.08); } }
`;

// ---- avisos empilhados no rodapé (também usado pelo tutorial.js), sem sobrepor uns aos outros ----
let stackEl = null;
export function bottomStack() {
  if (!stackEl) stackEl = el('position:absolute;left:0;right:0;bottom:calc(env(safe-area-inset-bottom) + 120px);display:flex;flex-direction:column;align-items:center;gap:8px;pointer-events:none;', document.getElementById('hud'));
  return stackEl;
}

// cartões dos desafios: estrelas (reputação), missão, aviso de peixe estragando e toast de 1ª vez
let repEl, misEl, warnEl, tipEl, tipT = 0, lastRep = '', lastMis = '';
const tipQueue = [];

function initChallenges(ctx, row) {
  repEl = el('visibility:hidden;color:#ffd04a;font-size:13px;', row);
  repEl.className = 'chip';
  const mid = el('flex:1;min-width:0;display:flex;justify-content:center;', row);
  misEl = el('visibility:hidden;width:100%;max-width:280px;height:48px;box-sizing:border-box;padding:4px 9px;border-radius:12px;background:#f4fdff;color:#14264a;font-weight:800;font-size:min(12px,3.1vw);line-height:1.2;overflow:hidden;', mid);
  const stack = bottomStack();
  warnEl = el('display:none;padding:6px 14px;border-radius:14px;background:#cf3d63;color:#fff;font-weight:800;font-size:13px;', stack);
  warnEl.textContent = config.food.spoiled;
  tipEl = el('display:none;width:max-content;max-width:84%;padding:10px 18px;border-radius:18px;background:#14264a;border:2px solid #6fe0d6;color:#fff;font-weight:800;font-size:15px;text-align:center;box-shadow:0 3px 10px rgba(0,0,0,.3);', stack);
  ctx.state.on('tip', e => tipQueue.push(e.text));
}

// destino deixado para trás: quanto falta para a próxima estrela (recalcula só quando se compra um nível)
let goalBuys = -1, goalHtml = '';
function starGoal(state) {
  if (state.buys === goalBuys) return goalHtml;
  goalBuys = state.buys;
  const g = behind() ? levelStars(village.id, village.nv) : null;
  return (goalHtml = g?.left
    ? `<div style="display:flex;flex-direction:column;height:100%;justify-content:center;text-align:center;white-space:nowrap"><div>${g.full ? `⭐ Comprar tudo: +${config.prestige.levelStars.full}` : '⭐ Próxima estrela'}</div><div style="color:#fff">${g.left > 1 ? 'faltam' : 'falta'} ${g.left} ${g.left > 1 ? 'níveis' : 'nível'}</div></div>`
    : '');
}

function updateChallenges(dt, { state }) {
  const rep = patienceOn(state) ? state.reputation.toFixed(1) : '';
  if (rep !== lastRep) {
    lastRep = rep;
    repEl.style.visibility = rep ? 'visible' : 'hidden';
    const full = Math.round(state.reputation);
    repEl.innerHTML = `<div>${'★'.repeat(full)}<span style="opacity:.3">${'★'.repeat(5 - full)}</span></div><div style="font-size:11px;color:#fff">preço x${priceMul(state).toFixed(2)}</div>`;
  }
  const m = mission.cur;
  const goal = m || mission.flash > 0 ? '' : starGoal(state);   // sem missão, o mesmo espaço mostra a próxima estrela
  const key = m ? `${m.type}:${m.have}:${Math.ceil(m.left)}` : mission.flash > 0 ? mission.result : goal;
  if (key !== lastMis) {
    lastMis = key;
    misEl.style.visibility = key ? 'visible' : 'hidden';
    misEl.style.background = goal ? NAVY : '#f4fdff';
    misEl.style.color = goal ? '#ffe27a' : '#14264a';
    if (m) misEl.innerHTML = `<div style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${missionText(m)}</div><div style="height:6px;margin:3px 0;border-radius:4px;background:#cfe0ea;overflow:hidden"><div style="height:100%;width:${Math.round(100 * m.have / m.goal)}%;background:#1f9c94"></div></div><div style="display:flex;justify-content:space-between;white-space:nowrap;font-size:11px"><span>${m.have}/${m.goal}</span><span style="color:${m.left < 10 ? '#cf3d63' : '#14264a'}">${Math.ceil(m.left)}s</span><span style="color:#8a5a00">${coin(13)}${fmt(m.reward)}</span></div>`;
    else misEl.innerHTML = `<div style="display:flex;height:100%;align-items:center;justify-content:center;text-align:center">${key}</div>`;
  }
  const warn = spoil.warn ? 'block' : 'none';
  if (warnEl.style.display !== warn) warnEl.style.display = warn;
  if (tipT > 0) { tipT -= dt; if (tipT <= 0) tipEl.style.display = 'none'; }
  else if (tipQueue.length) { tipEl.textContent = tipQueue.shift(); tipEl.style.display = 'block'; tipT = config.tipTime; }
}

let moneyEl, moneyTxt, pileEl, toastEl, toastTimer = 0;
const J = config.juice, punch = spring(24, 10);
let shown = 0, target = 0, comboEl, comboN = 0, comboT = 0;
const comboPunch = spring(28, 11);

// contador de moedas correndo até o valor, chip com squash/stretch e selo de combo (sem criar nada por evento)
function updateMoney(dt) {
  if (shown !== target) {
    shown += (target - shown) * (1 - Math.exp(-J.moneyRoll * dt));
    if (motion.reduce || Math.abs(target - shown) < 1) shown = target;
    render(Math.round(shown));
  }
  const q = punch.step(dt);
  const t = q ? `translateX(-50%) scale(${(1 + q).toFixed(3)},${(1 - q * 0.6).toFixed(3)})` : 'translateX(-50%)';
  if (moneyEl.style.transform !== t) moneyEl.style.transform = t;
  if (comboT > 0) {
    comboT -= dt;
    if (comboT <= 0) { comboN = 0; comboEl.style.opacity = '0'; }
  }
  const c = 'translateX(-50%) scale(' + (1 + comboPunch.step(dt)).toFixed(3) + ')';
  if (comboEl.style.transform !== c) comboEl.style.transform = c;
}
let lvEl, lvTxt, lvBar, lvToast, lvTimer = 0, lastLv = '';

// tela de título: toque (ou tecla) começa o jogo e libera o áudio (audio.js escuta o mesmo gesto)
function initTitle(ctx, root) {
  if (!ctx.paused) return;
  const t = el('', root);
  t.id = 'titulo';
  const trip = village.n || totalStars() || preview;   // quem já viajou e voltou à 1ª vila também vê o destino
  const sub = preview ? `PRÉVIA · ${villageName().toUpperCase()}` : trip ? `${villageName().toUpperCase()} · ⭐ ${totalStars()}` : 'BICHOS DO GELO';
  t.innerHTML = `<h1>Snow<br>Tycoon</h1><h2 style="${trip ? 'letter-spacing:.02em;font-size:min(4.1vw,20px);padding:6px 12px;white-space:nowrap' : ''}">${sub}</h2><p>Toque para começar</p>`;
  root.classList.add('titulo');
  if (ctx.loaded) {   // só com progresso salvo
    const r = el('', t, 'button');
    r.textContent = '↺ Reiniciar jogo';
    r.addEventListener('click', e => { e.stopPropagation(); openPanel('reset'); });
  }
  const start = e => {
    if (!ctx.paused || document.getElementById('painel') || e?.target?.tagName === 'BUTTON') return;
    ctx.paused = false;
    root.classList.remove('titulo');
    window.removeEventListener('keydown', start);
    t.style.opacity = '0'; t.style.pointerEvents = 'none';
    setTimeout(() => t.remove(), 500);
    window.dispatchEvent(new Event('resize'));   // abre espaço para a barra no retrato
  };
  t.addEventListener('click', start);
  window.addEventListener('keydown', start);
}

export function init(ctx) {
  const root = document.getElementById('hud');
  el('', document.head, 'style').textContent = CSS;
  const bar = el('', null);
  bar.id = 'hudbar';
  root.prepend(bar);   // fica atrás dos botões de som

  moneyEl = el(`position:absolute;top:calc(env(safe-area-inset-top) + 11px);left:max(50%,178px);transform:translateX(-50%);padding:5px 16px 5px 10px;border-radius:22px;background:${NAVY};border:2px solid #ffcb3d;color:#ffe9a8;font:900 24px system-ui,sans-serif;white-space:nowrap;`, bar);
  comboEl = el('position:absolute;left:50%;top:44%;transform:translateX(-50%);padding:2px 12px;border-radius:14px;background:#ff8a5b;border:2px solid #14264a;color:#14264a;font:900 18px system-ui,sans-serif;white-space:nowrap;opacity:0;transition:opacity .2s;pointer-events:none;', root);
  moneyEl.innerHTML = coin(24) + '<span></span>';
  moneyTxt = moneyEl.lastChild;
  // selo de nível: "NV n" + barra fina de progresso até o próximo nível
  lvEl = el(`position:absolute;top:calc(env(safe-area-inset-top) + 12px);right:8px;width:66px;padding:4px 6px 6px;box-sizing:border-box;border-radius:12px;background:${NAVY};color:#8ff0e4;font:900 14px system-ui,sans-serif;text-align:center;`, bar);
  lvTxt = el('white-space:nowrap;', lvEl); lvTxt.textContent = 'NV 1';
  const track = el('height:5px;margin-top:3px;border-radius:3px;background:rgba(255,255,255,.2);overflow:hidden;', lvEl);
  lvBar = el('height:100%;width:0;background:linear-gradient(90deg,#6fe0d6,#b9a6ee);', track);
  starEl = el('margin-top:1px;font-size:11px;line-height:12px;color:#ffe27a;white-space:nowrap;', lvEl);
  renderStars();

  // 2ª linha: estrelas | missão | pilha nas costas
  const row = el('position:absolute;left:8px;right:8px;top:calc(env(safe-area-inset-top) + 62px);display:flex;gap:6px;align-items:flex-start;', bar);
  initChallenges(ctx, row);
  pileEl = el('font-size:11px;', row);
  pileEl.className = 'chip';

  // a dica "Pegue peixes no buraco!" é o passo 2 do tutorial.js
  toastEl = el('position:absolute;top:38%;left:50%;transform:translate(-50%,-50%) scale(.6);padding:8px 26px;border-radius:18px;background:#8ff0e4;border:3px solid #14264a;color:#14264a;font:900 28px system-ui,sans-serif;white-space:nowrap;opacity:0;transition:opacity .2s,transform .35s cubic-bezier(.3,1.7,.5,1);pointer-events:none;', root);
  lvToast = el('position:absolute;top:30%;left:50%;transform:translate(-50%,-50%) scale(.5);padding:10px 32px;border-radius:24px;background:linear-gradient(#ffe27a,#ff9a4a);color:#4a1f00;font:900 46px system-ui,sans-serif;border:4px solid #fff3b0;text-shadow:0 3px 0 rgba(255,255,255,.55);opacity:0;transition:opacity .25s,transform .35s cubic-bezier(.3,1.6,.5,1);pointer-events:none;white-space:nowrap;', root);

  ctx.state.on('levelUp', ({ level }) => {
    lvToast.textContent = `NÍVEL ${level}!`;
    lvToast.style.opacity = '1'; lvToast.style.transform = 'translate(-50%,-50%) scale(1)';
    clearTimeout(lvTimer);
    lvTimer = setTimeout(() => { lvToast.style.opacity = '0'; lvToast.style.transform = 'translate(-50%,-50%) scale(.5)'; }, 2200);
  });
  shown = target = ctx.state.money;
  render(shown);
  renderPile(ctx);
  ctx.state.on('moneyChanged', v => {
    if (v > target) punch.kick(J.moneyPunch);
    target = v;
  });
  ctx.state.on('moneyCollected', ({ auto }) => {
    if (auto) return;   // a caixa registradora não conta combo
    comboN = comboT > 0 ? comboN + 1 : 1; comboT = config.audio.comboWindow;
    if (comboN < J.combo.min) return;
    comboEl.textContent = `COMBO x${comboN}`; comboEl.style.opacity = '1'; comboPunch.kick(0.3);
  });
  ctx.state.on('padBought', e => {
    toastEl.textContent = e.max ? `${e.label} MÁX!` : e.lv === 1 ? 'NOVO!' : `${e.label} Nv${e.lv}`;
    toastEl.style.opacity = '1';
    toastEl.style.transform = 'translate(-50%,-50%) scale(1)';
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.style.opacity = '0';
      toastEl.style.transform = 'translate(-50%,-50%) scale(.6)';
    }, 1500);
  });
  initTitle(ctx, root);
  window.dispatchEvent(new Event('resize'));   // o canvas considera a altura da barra
}

let lastPile = '';
const pileKinds = Object.entries(config.stackKinds).concat(recipe.map(k => [k, [config.crops.kinds[k].name.toUpperCase(), config.crops.kinds[k].color]]));
// um tipo (ou nenhum): chip grande como antes; vários: uma linha colorida por tipo, todas dentro do mesmo chip
function renderPile({ player, state }) {
  const rows = pileKinds.filter(([k]) => player.stack.count(k) > 0)
    .sort((a, b) => (a[0] === 'money') - (b[0] === 'money')).slice(0, 4)   // cabem 4 linhas; as moedas (já no saldo) saem primeiro
    .map(([k, [label, bg]]) => [label, bg, `${player.stack.count(k)}/${k === 'money' ? config.moneyCap : state.carryCap}`]);
  const key = rows.join('|') + state.carryCap;
  if (key === lastPile) return;
  lastPile = key;
  const multi = rows.length > 1;
  const [label, bg, txt] = rows[0] || ['COSTAS', NAVY, `0/${state.carryCap}`];
  pileEl.style.width = multi ? '86px' : '';
  pileEl.style.background = multi ? NAVY : bg;
  pileEl.innerHTML = multi
    ? rows.map(r => `<div style="display:flex;justify-content:space-between;margin:0 2px;padding:0 3px;border-radius:4px;background:${r[1]};font-size:9.5px;line-height:11px;white-space:nowrap"><span>${r[0]}</span><span>${r[2]}</span></div>`).join('')
    : `<div>${label}</div><div style="font-size:15px">${txt}</div>`;
}

function render(v) { moneyTxt.textContent = fmt(v); }

let starEl, lastStars = -1;
function renderStars() {
  const n = totalStars();
  if (n === lastStars) return;
  lastStars = n;
  starEl.textContent = n ? `⭐ ${n}` : '';
}

export function update(dt, ctx) {
  updateMoney(dt);
  renderPile(ctx);
  renderStars();
  updateChallenges(dt, ctx);
  const { state } = ctx, L = config.levels, lv = state.level, lo = L[lv - 1], hi = L[lv];
  const pct = hi == null ? 100 : Math.round(Math.max(0, Math.min(1, (state.totalEarned - lo) / (hi - lo))) * 100);
  const key = lv + ':' + pct;
  if (key !== lastLv) { lastLv = key; lvTxt.textContent = hi == null ? `NV ${lv} ★` : `NV ${lv}`; lvBar.style.width = pct + '%'; }
}
