import { config } from './config.js';
import { fmt } from './state.js';
import { coinIcon, rarePortrait } from './models.js';
import { album, has, albumReward } from './album.js';
import { setBlocked } from './input.js';
import { motion, setReduce } from './feel.js';
import { tut } from './tutorial.js';
import { save, moveVillage, hasSave, resetGame } from './save.js';
import { village, look, villageName, starsFor, priceBonus, speedBonus, canMove } from './village.js';
import { volta, goalText, goalReady, claimGoal, claimAway, daily, dailyReward, claimDaily } from './retention.js';

// Painéis em DOM (metas, volta, prêmio diário e álbum) e os botões de troféu e álbum no canto inferior esquerdo.
// Com painel aberto: joystick bloqueado e ctx.modal = true (a missão cronometrada espera).
const R = config.retention;
const CSS = `
#volta-btn { position:absolute; left:10px; bottom:calc(env(safe-area-inset-bottom) + 10px); width:52px; height:52px; border-radius:50%; border:2px solid #ffcb3d; background:rgba(16,30,62,.85); font-size:25px; padding:0; pointer-events:auto; cursor:pointer; }
#volta-btn i { display:none; position:absolute; top:-3px; right:-3px; width:16px; height:16px; border-radius:50%; background:#ff4d5e; border:2px solid #fff; }
#volta-btn.aviso i { display:block; animation:pulsa .7s ease-in-out infinite alternate; }
#album-btn { position:absolute; left:70px; bottom:calc(env(safe-area-inset-bottom) + 13px); width:46px; height:46px; border-radius:50%; border:2px solid #6fe0d6; background:rgba(16,30,62,.85); font-size:21px; padding:0; pointer-events:auto; cursor:pointer; }
#album-btn i { display:none; position:absolute; top:-3px; right:-3px; width:14px; height:14px; border-radius:50%; background:#ff4d5e; border:2px solid #fff; }
#album-btn.aviso i { display:block; animation:pulsa .7s ease-in-out infinite alternate; }
#painel .album { display:grid; grid-template-columns:repeat(4,1fr); gap:6px; margin:8px 0; }
#painel .album div { padding:4px 1px; border-radius:12px; background:#e2f1f8; font-size:11px; line-height:1.15; color:#5a6b86; }
#painel .album .ok { background:#ffe27a; color:#14264a; }
#painel .album img { display:block; width:100%; }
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
#painel .nota { margin:6px 0; padding:8px; border-radius:14px; background:#e2f1f8; font-size:14px; text-align:left; }
#painel.reset { z-index:11; }
#hud.titulo > #painel { opacity:1 !important; }
#painel .perigo { background:#fff; color:#b3261e; border:3px solid #b3261e; min-height:60px; margin-top:18px; }
#painel .cancelar { min-height:68px; font-size:22px; }
#vila-btn { position:absolute; left:50%; transform:translateX(-50%); bottom:calc(env(safe-area-inset-bottom) + 13px); min-height:46px; padding:0 16px; border-radius:23px; border:2px solid #fff3b0; background:linear-gradient(#ffe27a,#ff9a4a); color:#4a1f00; font:900 16px system-ui,sans-serif; white-space:nowrap; pointer-events:auto; cursor:pointer; box-shadow:0 3px 0 #14264a; }
`;

let ctx = null, btn, albumBtn, vilaBtn, box = null, kind = '', key = '', wait = 0, checkDaily = true, tick = 0;
const coin = v => `<img alt="moedas" src="${coinIcon()}" style="width:1em;height:1em;vertical-align:-0.15em;margin-right:3px">${fmt(v)}`;

const pct = v => Math.round((v - 1) * 100);
const VIEWS = {
  // confirmação da mudança: o que zera, o que fica e o bônus que se ganha
  vila: () => {
    const n = village.n + 1, gain = starsFor(ctx.state.totalEarned), total = village.stars + gain;
    return `<h3>${look(n).icon} ${villageName(n)}</h3><p>${look(n).rule}</p>
<div class="nota">❌ <b>Recomeça:</b> moedas, melhorias, nível e estoques. Os preços da nova vila são maiores.</div>
<div class="nota">✔ <b>Fica:</b> álbum, metas e sequência diária.</div>
<div class="grande">+${gain} ⭐</div><p>Estrelas do Norte (total ${total}): preço +${pct(priceBonus(total))}% e velocidade +${pct(speedBonus(total))}%, para sempre.</p>
<button class="larga" data-mudar>Mudar de vila</button><button class="larga" data-fechar style="background:#cfe0ea">Agora não</button>`;
  },
  album: () => {
    const list = config.rares.list, n = list.filter(d => has(d.id)).length, pct = Math.round(config.rares.completeBonus * 100);
    return `<h3>Álbum ${n}/${list.length}</h3><p>Clientes raros aparecem de vez em quando na fila. Cada novidade atendida vale ${coin(albumReward(ctx.state))}.</p><div class="album">${list.map(d => `<div class="${has(d.id) ? 'ok' : ''}"><img alt="" src="${rarePortrait(d, has(d.id))}">${has(d.id) ? d.name : '???'}</div>`).join('')}</div><p>${n === list.length ? `✔ Completo: preço +${pct}% para sempre` : `Complete e ganhe preço +${pct}% para sempre`}</p><button class="larga" data-fechar>Fechar</button>`;
  },
  metas: () => `<h3>Metas</h3>${volta.goals.map((g, i) => `<div class="meta"><div>${goalText(g)}<div class="barra"><b style="width:${Math.round(100 * g.have / g.need)}%"></b></div><span>${fmt(g.have)}/${fmt(g.need)} · ${coin(g.reward)}</span></div><button data-meta="${i}" ${goalReady(g) ? '' : 'disabled'}>Receber</button></div>`).join('')}<button class="larga" data-calmo style="background:#cfe0ea">Tremida e pulos: ${motion.reduce ? 'reduzidos' : 'ligados'}</button><button class="larga" data-fechar>Fechar</button>${hasSave() ? '<button class="larga" data-reiniciar style="background:#cfe0ea">↺ Reiniciar jogo</button>' : ''}`,
  reset: () => `<h3>Reiniciar o jogo?</h3><p>Você volta para o começo. Será apagado:</p>
<div class="nota">❌ Moedas<br>❌ Melhorias<br>❌ Vilas e estrelas<br>❌ Álbum<br>❌ Metas<br>❌ Sequência diária</div>
<p>Não dá para desfazer.</p><button class="larga cancelar" data-fechar>Cancelar</button><button class="larga perigo" data-apagar>Apagar e recomeçar</button>`,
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

export function open(k) {
  close();
  kind = k; key = '';
  box = document.createElement('div');
  box.id = 'painel';
  box.className = k;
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
  if (b.dataset.calmo != null) { setReduce(!motion.reduce); render(); return; }
  if (b.dataset.meta != null) { claimGoal(+b.dataset.meta); save(); render(); return; }
  if (b.dataset.mudar != null && moveVillage()) return;   // a página recarrega já na vila nova
  if (b.dataset.reiniciar != null) { open('reset'); return; }
  if (b.dataset.apagar != null) { resetGame(); return; }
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
  albumBtn = document.createElement('button');
  albumBtn.id = 'album-btn';
  albumBtn.setAttribute('aria-label', 'Álbum');
  albumBtn.innerHTML = '📔<i></i>';
  albumBtn.style.display = 'none';
  albumBtn.addEventListener('pointerdown', e => e.stopPropagation());
  albumBtn.addEventListener('click', () => { album.news = false; open('album'); });
  root.appendChild(albumBtn);
  vilaBtn = document.createElement('button');
  vilaBtn.id = 'vila-btn';
  vilaBtn.textContent = '🗺️ Nova vila';
  vilaBtn.style.display = 'none';
  vilaBtn.addEventListener('pointerdown', e => e.stopPropagation());
  vilaBtn.addEventListener('click', () => open('vila'));
  root.appendChild(vilaBtn);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) checkDaily = true; });
}

export function update(dt) {
  if (ctx.paused || !tut.done) return;   // nada por cima do título nem do tutorial
  btn.style.display = albumBtn.style.display = '';
  albumBtn.classList.toggle('aviso', album.news);
  btn.classList.toggle('aviso', volta.goals.some(goalReady));
  if (vilaBtn.style.display && canMove(ctx.state)) { vilaBtn.style.display = ''; ctx.state.tip('vila'); }
  if (box) { tick += dt; if (tick >= 0.3) { tick = 0; render(); } return; }
  const due = checkDaily && daily().due;
  if (!volta.pending && !due) { wait = 0; return; }
  wait += dt;
  if (wait < R.openDelay) return;
  wait = 0;
  if (volta.pending) open('volta');
  else { checkDaily = false; open('diario'); }
}
