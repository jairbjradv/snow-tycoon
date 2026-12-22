import { config } from './config.js';
import { fmt } from './state.js';
import { coinIcon } from './models.js';
import { setBlocked } from './input.js';
import { tut } from './tutorial.js';
import { save } from './save.js';
import { volta, goalText, goalReady, claimGoal, claimAway, daily, dailyReward, claimDaily } from './retention.js';

// Painéis em DOM (metas, volta e prêmio diário) e o botão do troféu no canto inferior esquerdo.
// Com painel aberto: joystick bloqueado e ctx.modal = true (a missão cronometrada espera).
const R = config.retention;
const CSS = `
#volta-btn { position:absolute; left:10px; bottom:calc(env(safe-area-inset-bottom) + 10px); width:52px; height:52px; border-radius:50%; border:2px solid #ffcb3d; background:rgba(16,30,62,.85); font-size:25px; padding:0; pointer-events:auto; cursor:pointer; }
#volta-btn i { display:none; position:absolute; top:-3px; right:-3px; width:16px; height:16px; border-radius:50%; background:#ff4d5e; border:2px solid #fff; }
#volta-btn.aviso i { display:block; animation:pulsa .7s ease-in-out infinite alternate; }
#painel { position:absolute; inset:0; z-index:9; display:flex; align-items:center; justify-content:center; padding:12px; box-sizing:border-box; background:rgba(8,14,36,.66); pointer-events:auto; }
#painel .card { width:100%; max-width:340px; max-height:100%; overflow:auto; touch-action:pan-y; box-sizing:border-box; padding:14px; border-radius:20px; background:#f4fdff; border:3px solid #6fe0d6; color:#14264a; text-align:center; font-weight:800; }
#painel h3 { margin:2px 0 10px; font-size:21px; font-weight:900; }
#painel p { margin:6px 0; font-size:15px; }
#painel button { min-height:48px; min-width:48px; border:0; border-radius:16px; font:900 16px system-ui,sans-serif; cursor:pointer; background:#ff8a5b; color:#14264a; box-shadow:0 3px 0 #14264a; }
#painel button:disabled { background:#cfe0ea; color:#5a6b86; box-shadow:none; cursor:default; }
#painel .larga { width:100%; margin-top:10px; }
#painel .meta { display:flex; gap:8px; align-items:center; margin-bottom:8px; padding:8px; border-radius:14px; background:#e2f1f8; text-align:left; font-size:14px; }
#painel .meta > div { flex:1; min-width:0; }
#painel .meta button { width:96px; flex:none; font-size:14px; }
#painel .barra { height:8px; margin:5px 0 3px; border-radius:5px; background:#c3d8e4; overflow:hidden; }
#painel .barra b { display:block; height:100%; background:#1f9c94; }
#painel .dias { display:grid; grid-template-columns:repeat(4,1fr); gap:6px; margin:8px 0; }
#painel .dias div { padding:7px 2px; border-radius:12px; background:#e2f1f8; font-size:12px; }
#painel .dias div:last-child { grid-column:span 2; }
#painel .dias .ok { background:#bfe8e0; color:#14625c; }
#painel .dias .hoje { background:#ffe27a; outline:3px solid #ff8a5b; }
#painel .grande { font-size:34px; font-weight:900; color:#8a5a00; margin:8px 0; }
`;

let ctx = null, btn, box = null, kind = '', key = '', wait = 0, checkDaily = true, tick = 0;
const coin = v => `<img alt="moedas" src="${coinIcon()}" style="width:1em;height:1em;vertical-align:-0.15em;margin-right:3px">${fmt(v)}`;

const VIEWS = {
  metas: () => `<h3>Metas</h3>${volta.goals.map((g, i) => `<div class="meta"><div>${goalText(g)}<div class="barra"><b style="width:${Math.round(100 * g.have / g.need)}%"></b></div><span>${fmt(g.have)}/${fmt(g.need)} · ${coin(g.reward)}</span></div><button data-meta="${i}" ${goalReady(g) ? '' : 'disabled'}>Receber</button></div>`).join('')}<button class="larga" data-fechar>Fechar</button>`,
  volta: () => `<h3>Bem-vindo de volta!</h3><p>Os ajudantes continuaram trabalhando enquanto você estava fora.</p><div class="grande">${coin(volta.pending)}</div><button class="larga" data-volta>Receber</button>`,
  diario: () => {
    const { day } = daily();
    return `<h3>Prêmio diário</h3><p>Volte todo dia: a sequência cresce. Faltou um dia, recomeça.</p><div class="dias">${R.daily.rewards.map((_, i) => `<div class="${i + 1 < day ? 'ok' : i + 1 === day ? 'hoje' : ''}">Dia ${i + 1}<br>${i + 1 < day ? '✔' : coin(dailyReward(i + 1))}</div>`).join('')}</div><button class="larga" data-diario>Receber ${coin(dailyReward(day))}</button>`;
  },
};

function render() {
  const html = VIEWS[kind]();
  if (html !== key) { key = html; box.firstChild.innerHTML = html; }
}

function open(k) {
  close();
  kind = k; key = '';
  box = document.createElement('div');
  box.id = 'painel';
  box.innerHTML = '<div class="card" role="dialog" aria-modal="true"></div>';
  box.addEventListener('pointerdown', e => e.stopPropagation());   // não inicia o joystick
  box.addEventListener('click', onClick);
  document.getElementById('hud').appendChild(box);
  ctx.modal = true; setBlocked(true);
  render();
}

function close() {
  if (!box) return;
  box.remove(); box = null; kind = '';
  ctx.modal = false; setBlocked(false);
}

function onClick(e) {
  const b = e.target.closest('button');
  if (!b || b.disabled) return;
  if (b.dataset.meta != null) { claimGoal(+b.dataset.meta); save(); render(); return; }
  if (b.dataset.volta != null) claimAway();
  if (b.dataset.diario != null) claimDaily();
  save(); close();
}

export function init(c) {
  ctx = c;
  const root = document.getElementById('hud');
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.appendChild(style);
  btn = document.createElement('button');
  btn.id = 'volta-btn';
  btn.setAttribute('aria-label', 'Metas');
  btn.innerHTML = '🏆<i></i>';
  btn.style.display = 'none';
  btn.addEventListener('pointerdown', e => e.stopPropagation());
  btn.addEventListener('click', () => open('metas'));
  root.appendChild(btn);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) checkDaily = true; });
}

export function update(dt) {
  if (ctx.paused || !tut.done) return;   // nada por cima do título nem do tutorial
  btn.style.display = '';
  btn.classList.toggle('aviso', volta.goals.some(goalReady));
  if (box) { tick += dt; if (tick >= 0.3) { tick = 0; render(); } return; }
  const due = checkDaily && daily().due;
  if (!volta.pending && !due) { wait = 0; return; }
  wait += dt;
  if (wait < R.openDelay) return;
  wait = 0;
  if (volta.pending) open('volta');
  else { checkDaily = false; open('diario'); }
}
