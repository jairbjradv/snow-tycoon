import { config } from './config.js';
import { fmt } from './state.js';
import { coinIcon, rarePortrait, stampIcon } from './models.js';
import { album, has, albumReward, original, avatarDef, setAvatar, stallDef, cycleStall } from './album.js';
import { setBlocked } from './input.js';
import { motion, setReduce } from './feel.js';
import { tut } from './tutorial.js';
import { save, moveVillage, goTo, hasSave, resetGame } from './save.js';
import { village, look, villageName, nextStop, preview, nextStars, priceBonus, speedBonus, canMove, moveBuys, ahead, waiting, cashAway, isOpen, pay, totalStars, levelStars, levelBonus } from './village.js';
import { start as startEvent } from './events.js';
import { volta, goalText, goalReady, goalReward, claimGoal, claimAway, daily, dailyReward, claimDaily } from './retention.js';
import { ranking, online, cleanName } from './ranking.js';
import * as log from './log.js';

// Painéis em DOM (metas, volta, prêmio diário, álbum, ranking e admin) e os botões de troféu, álbum e ranking no canto inferior esquerdo.
// Com painel aberto: joystick bloqueado e ctx.modal = true (a missão cronometrada espera).
const R = config.retention;
const CSS = `
#volta-btn { position:absolute; left:calc(env(safe-area-inset-left) + 10px); bottom:calc(env(safe-area-inset-bottom) + 10px); width:52px; height:52px; border-radius:50%; border:2px solid #ffcb3d; background:rgba(16,30,62,.85); font-size:25px; padding:0; pointer-events:auto; cursor:pointer; }
#volta-btn i { display:none; position:absolute; top:-3px; right:-3px; width:16px; height:16px; border-radius:50%; background:#ff4d5e; border:2px solid #fff; }
#volta-btn.aviso i { display:block; animation:pulsa .7s ease-in-out infinite alternate; }
#album-btn { position:absolute; left:calc(env(safe-area-inset-left) + 70px); bottom:calc(env(safe-area-inset-bottom) + 13px); width:46px; height:46px; border-radius:50%; border:2px solid #6fe0d6; background:rgba(16,30,62,.85); font-size:21px; padding:0; pointer-events:auto; cursor:pointer; }
#album-btn i { display:none; position:absolute; top:-3px; right:-3px; width:14px; height:14px; border-radius:50%; background:#ff4d5e; border:2px solid #fff; }
#album-btn.aviso i { display:block; animation:pulsa .7s ease-in-out infinite alternate; }
#rank-btn { position:absolute; left:calc(env(safe-area-inset-left) + 14px); bottom:calc(env(safe-area-inset-bottom) + 70px); width:44px; height:44px; border-radius:50%; border:2px solid #fff6e6; background:rgba(16,30,62,.85); font-size:20px; padding:0; pointer-events:auto; cursor:pointer; }
#painel input { width:100%; box-sizing:border-box; min-height:44px; margin:4px 0 8px; padding:6px 10px; border-radius:14px; border:2px solid #6fe0d6; font:800 16px system-ui,sans-serif; color:#14264a; text-align:center; user-select:text; -webkit-user-select:text; touch-action:manipulation; }
#painel ol { list-style:none; margin:8px 0 0; padding:0; font-size:14px; }
#painel li { display:flex; gap:6px; margin-bottom:3px; padding:5px 8px; border-radius:10px; background:#e2f1f8; text-align:left; }
#painel li span { flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
#painel li.eu { background:#ffe27a; outline:2px solid #ff8a5b; }
#painel li.eu small { display:block; font-size:11px; white-space:normal; }
#painel .album { display:grid; grid-template-columns:repeat(3,1fr); gap:6px; margin:8px 0; }
#painel .album > * { min-width:0; min-height:0; padding:4px 2px; border-radius:12px; background:#e2f1f8; box-shadow:none; font:800 11px/1.15 system-ui,sans-serif; color:#5a6b86; }
#painel .album .ok { background:#ffe27a; color:#14264a; }
#painel .album .uso { outline:3px solid #1f9c94; }
#painel .album.banca { grid-template-columns:repeat(4,1fr); }
#painel .album.banca button { color:#14264a; cursor:pointer; }
#painel .album img { display:block; width:78%; margin:0 auto; }
#painel .album small { display:block; font-size:9.5px; }
#painel .album em { display:block; margin-top:3px; padding:6px 0; border-radius:10px; background:#ff8a5b; font-size:14px; font-style:normal; font-weight:900; }
#painel li img { width:22px; height:22px; margin:-3px 0; }
#painel { position:absolute; inset:0; z-index:9; display:flex; align-items:center; justify-content:center; padding:calc(env(safe-area-inset-top) + 12px) 12px calc(env(safe-area-inset-bottom) + 12px); box-sizing:border-box; background:rgba(8,14,36,.66); pointer-events:auto; }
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
#painel.reset, #painel.admin { z-index:11; }
#painel dl { display:grid; grid-template-columns:auto 1fr; gap:3px 8px; margin:8px 0; font-size:13px; text-align:left; }
#painel dt { color:#5a6b86; }
#painel dd { margin:0; }
#painel li.longa { background:#ffe27a; outline:2px solid #ff8a5b; }
#painel .admin-lista li span { white-space:normal; }
#painel textarea { width:100%; height:180px; box-sizing:border-box; margin-top:8px; padding:6px; border-radius:12px; border:2px solid #6fe0d6; font:12px/1.3 ui-monospace,monospace; color:#14264a; user-select:text; -webkit-user-select:text; -webkit-touch-callout:default; touch-action:pan-y; }
#hud.titulo > #painel { opacity:1 !important; }
#painel .perigo { background:#fff; color:#b3261e; border:3px solid #b3261e; min-height:60px; margin-top:18px; }
#painel .cancelar { min-height:68px; font-size:22px; }
#painel .rota { display:grid; grid-template-columns:repeat(4,1fr); gap:6px; margin:8px 0; }
#painel .rota div { position:relative; padding:4px 1px; border-radius:12px; border:2px dashed #9fb8c8; font-size:11px; line-height:1.2; color:#5a6b86; }
#painel .rota div > img { display:block; width:80%; margin:0 auto; }
#painel .rota b, #painel .rota small { display:block; }
#painel .rota small { font-size:9.5px; }
#painel .rota .ok { border-style:solid; background:#e2f1f8; color:#14264a; }
#painel .rota .aqui { border-style:solid; border-color:#ff8a5b; background:#ffe27a; color:#14264a; }
#painel .rota .prox { border-style:solid; border-color:#1f9c94; background:#bfe8e0; color:#14264a; }
#painel .rota em { position:absolute; left:50%; top:30%; transform:translate(-50%,-50%) rotate(-14deg); padding:1px 3px; border:2px solid #c02e24; border-radius:4px; background:rgba(255,255,255,.85); color:#c02e24; font-size:9px; font-style:normal; font-weight:900; white-space:nowrap; }
#painel .destaque { display:flex; gap:8px; align-items:center; text-align:left; }
#painel .destaque img { width:88px; flex:none; }
#painel .destaque p { font-size:13.5px; }
#painel .grossa { height:16px; }
#painel .marcos { display:grid; grid-template-columns:repeat(3,1fr); gap:6px; }
#painel .marcos div { padding:5px 2px; border-radius:12px; background:#e2f1f8; font-size:11px; }
#painel .marcos .ok { background:#bfe8e0; color:#14625c; }
#previa { position:fixed; z-index:20; right:10px; bottom:calc(env(safe-area-inset-bottom) + 10px); min-height:52px; padding:4px 14px; border-radius:18px; border:2px solid #14264a; background:#ffe27a; color:#14264a; font:900 14px/1.25 system-ui,sans-serif; box-shadow:0 3px 0 #14264a; cursor:pointer; }
#previa small { display:block; font-size:12px; color:#8a2f10; }
#vila-btn { position:absolute; left:calc(env(safe-area-inset-left) + 124px); right:calc(env(safe-area-inset-right) + 10px); bottom:calc(env(safe-area-inset-bottom) + 13px); max-width:340px; min-height:46px; padding:2px 8px; border-radius:23px; border:2px solid #fff3b0; background:linear-gradient(#ffe27a,#ff9a4a); color:#4a1f00; font:900 min(15px,4vw)/1.2 system-ui,sans-serif; white-space:nowrap; overflow:hidden; pointer-events:auto; cursor:pointer; box-shadow:0 3px 0 #14264a; }
`;

let ctx = null, btn, albumBtn, rankBtn, vilaBtn, board = null, box = null, kind = '', key = '', wait = 0, checkDaily = true, tick = 0;
let pick = '';   // álbum: id tocado (mostra "Usar")
let taps = 0;    // toques no título das metas (abre o admin)
let busy = 0;    // dedo no painel até este instante (ms): não troca os botões no meio do toque
const coin = (v, round) => `<img alt="moedas" src="${coinIcon()}" style="width:1em;height:1em;vertical-align:-0.15em;margin-right:3px">${fmt(v, round)}`;

const pct = v => Math.round((v - 1) * 100);
const esc = v => String(v).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

// ranking: a fonte é assíncrona; a tela desenha o último resultado (board) e pede outro a cada ciclo
let asking = false;
async function refreshBoard() {
  if (asking) return;
  asking = true;
  try {
    const pontos = Math.floor(ctx.state.money) + cashAway() + village.vault;
    board = await ranking({ nome: ctx.state.nick.trim(), pontos, jogado: ctx.state.played });
  } catch (e) { console.warn(e); } finally { asking = false; }   // um erro não pode travar as próximas atualizações
  if (kind === 'ranking') render();
}
function boardHtml() {
  if (!board) return '<p>Carregando…</p>';
  const { rows, offline, refused } = board, i = rows.findIndex(r => r.eu), me = rows[i], next = rows[i - 1];
  const goal = next ? `Faltam ${coin(next.pontos - me.pontos + 1, Math.ceil)} para passar ${esc(next.nome)}` : 'Ninguém tem mais que você!';
  // apelido só nesta tela: o servidor devolve o nome automático, que é o que os outros veem
  const nick = !offline && online.joined() ? ctx.state.nick.trim() : '';
  const nome = r => (r.eu && nick ? `${esc(nick)}<small>os outros veem ${esc(r.nome)}</small>` : esc(r.nome));
  return `${offline ? '<p>Ranking online indisponível: mostrando o local.</p>' : ''}${refused ? '<p>O servidor não aceitou esta pontuação: vale a última aceita.</p>' : ''}<div class="nota">Você está em <b>${me.pos}º</b> com ${coin(me.pontos)}<br>${goal}<br><small>Caixas ${coin(Math.floor(ctx.state.money) + cashAway())} + cofre ${coin(village.vault)}</small></div>
<ol>${rows.map(r => `<li class="${r.eu ? 'eu' : ''}"><b>${r.pos}º</b>${r.eu ? `<img alt="" src="${rarePortrait(avatarDef())}">` : ''}<span>${nome(r)}</span>${coin(r.pontos)}</li>`).join('')}</ol>`;
}
// entrar e sair do ranking online: nada aparece enquanto ele estiver desligado (config.ranking.remote)
let leaving = '';
function onlineHtml() {
  if (!online.available) return '';
  if (online.joined()) return `<p>${leaving}</p><button class="larga" data-sair style="background:#cfe0ea">Sair do online e apagar meus dados</button>`;
  return `<div class="nota">🌐 <b>Ranking online</b><br>Outros jogadores verão um nome automático (como “Pinguim 4821”) e a sua pontuação. O apelido que você digitar aparece só na sua tela. É criança ou adolescente? Peça antes a um responsável. <a href="${esc(config.ranking.remote.privacy)}" target="_blank" rel="noopener noreferrer">Privacidade</a></div><button class="larga" data-entrar>Entrar no ranking online</button>`;
}
async function leaveOnline() {
  leaving = 'Apagando…'; render();
  try { await online.leave(); leaving = ''; } catch (e) { console.warn(e); leaving = 'Não deu para apagar agora. Tente de novo com internet.'; }
  board = null;
  if (kind === 'ranking') { render(); refreshBoard(); }
}
// admin (só leitura): os dados do log.js
function adminHtml() {
  const r = log.report();
  if (!r) return '<p>A prévia não registra o progresso.</p>';
  const rows = r.rows.map(e => `<li class="${e.longest ? 'longa' : ''}"><span>${esc(e.name)}${e.where ? `<br><small>${esc(e.where)}</small>` : ''}${e.longest ? '<br><small>maior espera</small>' : ''}</span><b>${log.time(e.t)}${e.gap == null ? '' : `<br><small>+${log.time(e.gap)}</small>`}</b></li>`).join('');
  return `<dl>${r.info.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}</dl>
${r.before ? `<div class="nota"><b>Antes da medição:</b> ${esc(r.before)}</div>` : ''}<p>Compras (tempo jogado, + desde a anterior)</p>
${rows ? `<ol class="admin-lista">${rows}</ol>` : '<p><small>Nenhuma desde o começo da medição.</small></p>'}`;
}

// copia dentro do toque; se o navegador recusar (iOS), mostra o texto selecionado para copiar à mão
function copy() {
  const text = log.text(), status = box.querySelector('.copiado'), area = box.querySelector('textarea');
  const manual = () => {
    status.textContent = 'Toque e segure o texto para copiar.';
    area.value = text; area.hidden = false;
    area.focus(); area.setSelectionRange(0, text.length); area.scrollTop = 0;
  };
  if (!navigator.clipboard?.writeText) return manual();
  navigator.clipboard.writeText(text).then(() => { status.textContent = '✔ Copiado'; area.hidden = true; }, manual);
}

const VIEWS = {
  // moldura fixa (o botão não é redesenhado no meio do toque); só o miolo muda
  admin: () => '<h3>Admin</h3><button class="larga" data-copiar>Copiar meu progresso</button><p class="copiado" role="status"></p><textarea readonly hidden aria-label="Texto do progresso"></textarea><div class="miolo"></div><button class="larga" data-fechar>Fechar</button>',
  // passaporte com a rota: o próximo destino em destaque, o resto em silhueta até ser comprado ou visitado.
  // Destinos já visitados têm botão "Ir" (o quanto há neles é preenchido em render, sem redesenhar os botões).
  // País se compra (aos poucos); depois a viagem é confirmada: o que começa do zero, o que fica e o bônus que se ganha
  viagem: () => {
    // viajando, este destino também fica para trás: os níveis dele passam a valer estrelas
    const to = nextStop(), L = look(to.id), can = canMove(ctx.state), open = isOpen(to.id), gain = nextStars(ctx.state);
    const later = levelBonus(Infinity), total = village.stars + gain + later, extra = later - village.bonus;
    const top = ahead();
    const stars = totalStars() ? `<p>⭐ Estrelas do Norte: <b>${totalStars()}</b>${village.bonus ? ` (${village.stars} das viagens + ${village.bonus} dos níveis)` : ''}</p>` : '';
    const goal = r => {   // destino antigo: estrelas que já deu e quanto falta para a próxima
      if (r.village >= Math.max(village.n, top?.village ?? 0)) return '';
      const g = levelStars(r.pais, r.nv);
      return `<br><small>⭐ ${g.stars} dos níveis · ${g.left ? `próxima: ${g.left > 1 ? 'faltam' : 'falta'} ${g.left} ${g.left > 1 ? 'níveis' : 'nível'}` : 'completo'}</small>`;
    };
    const mine = Object.entries(village.dest).sort((a, b) => a[1].village - b[1].village)
      .map(([k, r]) => `<div class="meta"><div><b>${villageName(r.pais, r.giro)}</b><br><span data-caixa="${k}"></span>${goal(r)}</div><button data-ir="${k}">Ir</button></div>`).join('');
    const visited = mine ? `<p>Seus destinos (ida e volta grátis)</p>${mine}` : '';
    const stops = config.villages.list.map((v, i) => {
      const here = v.id === village.id, next = v.id === to.id, own = village.owned.includes(v.id), seen = own || village.stamps.includes(v.id);
      const tag = here ? 'Você está aqui' : next ? 'Próximo' : own ? 'Comprado' : seen ? 'Visitado' : v.ticket ? coin(v.ticket) : '🔒';
      return `<div class="${here ? 'aqui' : next ? 'prox' : seen ? 'ok' : ''}">${own ? '<em>✔ CARIMBO</em>' : ''}<img alt="" src="${stampIcon(v.id, seen || next)}"><b>${i + 1}. ${v.name.replace(/^Vila das? /, '')}</b><small>${tag}</small></div>`;
    }).join('');
    const paid = village.paid[to.id] ?? 0, S = L.souvenir;
    const gift = S ? `<div class="nota">${S.icon} <b>Lembrança: ${S.name}</b><br>Para sempre: ${S.text}.</div>` : '';
    const buy = `<div class="barra grossa"><b style="width:${Math.floor(100 * paid / L.ticket)}%"></b></div><p>${coin(paid)} de ${coin(L.ticket)}</p>
<div class="marcos">${config.villages.marks.map((m, k) => `<div class="${k < (village.marks[to.id] ?? 0) ? 'ok' : ''}">${m.at * 100}%<br>${m.text}</div>`).join('')}</div>
<button class="larga" data-pagar ${ctx.state.money >= 1 ? '' : 'disabled'}>Pagar ${coin(Math.min(Math.floor(ctx.state.money), L.ticket - paid))}</button><p>Dá para pagar aos poucos, com o caixa de qualquer destino: o que já foi pago fica guardado.</p><button class="larga" data-fechar style="background:#cfe0ea">Fechar</button>`;
    const go = `<div class="nota">🆕 <b>O destino novo começa do zero:</b> moedas, melhorias, nível e estoques. Os preços são maiores.</div>
<div class="nota">✔ <b>Nada se perde:</b> o que é daqui fica guardado, com o caixa. Volte quando quiser; os ajudantes seguem juntando moedas.</div>
<div class="grande">+${gain} ⭐</div><p>Estrelas do Norte (total ${total}): preço +${pct(priceBonus(total))}% e velocidade +${pct(speedBonus(total))}%, para sempre.${extra > 0 ? ` Já conta +${extra} pelos níveis que ficam aqui.` : ''}</p>
<button class="larga" data-mudar>✈️ Viajar para ${villageName(to.id, to.lap)}</button><button class="larga" data-fechar style="background:#cfe0ea">Agora não</button>`;
    const need = config.travel.levels, have = Math.min(need, moveBuys(ctx.state));
    const locked = `<div class="nota">🔒 Compre ${need} níveis de melhorias ${top ? `em ${villageName(top.pais, top.giro)}` : 'neste destino'} para ${open ? 'liberar o próximo' : `começar a pagar (${coin(L.ticket)})`}.<div class="barra grossa"><b style="width:${Math.floor(100 * have / need)}%"></b></div>${have} de ${need} níveis</div><button class="larga" data-fechar>Fechar</button>`;
    return `<h3>Passaporte</h3>${stars}<div class="rota">${stops}</div>${visited}<div class="destaque"><img alt="" src="${stampIcon(to.id)}"><p><b>Próximo: ${villageName(to.id, to.lap)}</b><br>${L.rule}</p></div>${gift}${!can ? locked : open ? go : buy}`;
  },
  album: () => {
    const list = config.rares.list, n = list.filter(d => has(d.id)).length, pct = Math.round(config.rares.completeBonus * 100);
    const cell = d => {
      if (d !== original && !has(d.id)) return `<div><img alt="" src="${rarePortrait(d, false)}">???<small>Atenda na fila</small></div>`;
      const on = d === avatarDef();
      const extra = on ? '<small>✔ Em uso</small>' : pick === d.id ? '<em>Usar</em>' : '<small>Tocar</small>';
      return `<button class="ok${on ? ' uso' : ''}" data-${pick === d.id && !on ? 'usar' : 'ver'}="${d.id}"><img alt="" src="${rarePortrait(d)}">${d.name}${extra}</button>`;
    };
    return `<h3>Álbum ${n}/${list.length}</h3><p>Clientes raros aparecem de vez em quando na fila. Cada novidade atendida vale ${coin(albumReward())}. Toque num conquistado para jogar com ele.</p><div class="album">${[original, ...list].map(cell).join('')}</div><h3>Atendentes</h3><p>${n ? 'Toque para trocar quem atende cada barraca.' : 'Conquiste um cliente raro para trocar quem atende.'}</p><div class="album banca">${config.crowds.map((c, i) => (c.active ? `<button data-banca="${i}"${n ? '' : ' disabled'}><img alt="" src="${rarePortrait(stallDef(i))}">${stallDef(i).name}</button>` : '')).join('')}</div><p>${n === list.length ? `✔ Completo: preço +${pct}% para sempre` : `Complete e ganhe preço +${pct}% para sempre`}</p><button class="larga" data-fechar>Fechar</button>`;
  },
  // moldura fixa (não redesenha o campo enquanto se digita); só o miolo muda
  ranking: () => '<h3>Ranking</h3><p>Vale o dinheiro que sobra: o caixa de todos os destinos + cofre.</p><p><small>O apelido aparece só na sua tela.</small></p><input aria-label="Seu apelido" placeholder="Seu apelido" autocomplete="off" enterkeyhint="done"><div></div><button class="larga" data-fechar>Fechar</button>',
  metas: () => `<h3>Metas</h3>${volta.goals.map((g, i) => `<div class="meta"><div>${goalText(g)}<div class="barra"><b style="width:${Math.round(100 * g.have / g.need)}%"></b></div><span>${fmt(g.have)}/${fmt(g.need)} · ${coin(goalReward())}</span></div><button data-meta="${i}" ${goalReady(g) ? '' : 'disabled'}>Receber</button></div>`).join('')}${preview ? '' : '<button class="larga" data-passaporte style="background:#cfe0ea">🗺️ Passaporte</button>'}<button class="larga" data-calmo style="background:#cfe0ea">Tremida e pulos: ${motion.reduce ? 'reduzidos' : 'ligados'}</button><button class="larga" data-fechar>Fechar</button>${hasSave() ? '<button class="larga" data-reiniciar style="background:#cfe0ea">↺ Reiniciar jogo</button>' : ''}`,
  reset: () => `<h3>Reiniciar o jogo?</h3><p>Você volta para o começo. Será apagado:</p>
<div class="nota">❌ Moedas<br>❌ Melhorias<br>❌ Viagens, todos os destinos e estrelas<br>❌ Álbum<br>❌ Metas<br>❌ Sequência diária</div>
<p>Não dá para desfazer.</p><button class="larga cancelar" data-fechar>Cancelar</button><button class="larga perigo" data-apagar>Apagar e recomeçar</button>`,
  volta: () => `<h3>Bem-vindo de volta!</h3><p>Os ajudantes continuaram trabalhando enquanto você estava fora.</p><div class="grande">${coin(volta.pending)}</div><button class="larga" data-volta>Receber</button>`,
  diario: () => {
    const { day } = daily();
    return `<h3>Prêmio diário</h3><p>Volte todo dia: a sequência cresce. Faltou um dia, recomeça.</p><div class="dias">${R.daily.seconds.map((_, i) => `<div class="${i + 1 < day ? 'ok' : i + 1 === day ? 'hoje' : ''}">Dia ${i + 1}<br>${i + 1 < day ? '✔' : coin(dailyReward(i + 1))}</div>`).join('')}</div><button class="larga" data-diario>Receber ${coin(dailyReward(day))}</button>`;
  },
};

function render() {
  const html = VIEWS[kind]();
  if (html !== key) { key = html; box.firstChild.innerHTML = html; }
  if (kind === 'viagem') for (const s of box.querySelectorAll('[data-caixa]')) {   // caixa e o que espera em cada destino
    const r = village.dest[s.dataset.caixa], extra = waiting(r) + (r.pending || 0);
    const text = `Caixa ${coin(r.money || 0)}${extra ? `<br><b>esperando +${fmt(extra)}</b>` : ''}`;
    if (s.dataset.html !== text) { s.dataset.html = text; s.innerHTML = text; }
  }
  if (kind === 'admin') {
    const mid = box.querySelector('.miolo'), body = adminHtml();
    if (mid.dataset.html !== body) { mid.dataset.html = body; mid.innerHTML = body; }
  }
  if (kind !== 'ranking') return;
  const list = box.querySelector('input + div'), body = boardHtml() + onlineHtml();
  if (list.dataset.html !== body) { list.dataset.html = body; list.innerHTML = body; }
}

export function open(k) {
  close();
  kind = k; key = ''; pick = ''; taps = 0;
  box = document.createElement('div');
  box.id = 'painel';
  box.className = k;
  box.innerHTML = '<div class="card" role="dialog" aria-modal="true"></div>';
  box.addEventListener('pointerdown', e => { e.stopPropagation(); busy = Infinity; });   // não inicia o joystick
  box.addEventListener('click', onClick);
  document.getElementById('hud').appendChild(box);
  ctx.modal = true; setBlocked(true);
  render();
  if (k !== 'ranking') return;
  const input = box.querySelector('input');
  input.maxLength = config.ranking.nameMax;
  input.value = ctx.state.nick;
  input.addEventListener('input', () => { ctx.state.nick = cleanName(input.value); save(); refreshBoard(); });
  input.addEventListener('keydown', e => { if (e.key === 'Enter') input.blur(); });
  refreshBoard();
}

function close() {
  if (!box) return;
  box.remove(); box = null; kind = '';
  ctx.modal = false; setBlocked(false);
}

function onClick(e) {
  if (kind === 'metas' && e.target.tagName === 'H3') { if (++taps >= config.log.taps) open('admin'); return; }
  const b = e.target.closest('button');
  if (!b || b.disabled) return;
  if (b.dataset.copiar != null) { copy(); return; }
  if (b.dataset.calmo != null) { setReduce(!motion.reduce); render(); return; }
  if (b.dataset.ver != null) { pick = b.dataset.ver; render(); return; }
  if (b.dataset.usar != null) { setAvatar(b.dataset.usar); pick = ''; save(); render(); return; }
  if (b.dataset.banca != null) { cycleStall(+b.dataset.banca); save(); render(); return; }
  if (b.dataset.meta != null) { claimGoal(+b.dataset.meta); save(); render(); return; }
  if (b.dataset.mudar != null && moveVillage()) return;   // a página recarrega já no novo destino
  if (b.dataset.ir != null && goTo(b.dataset.ir)) return;   // idem, num destino já visitado
  if (b.dataset.pagar != null) {
    for (const m of pay(ctx.state, nextStop().id)) if (m.event) startEvent(m.event);
    save(); render(); return;
  }
  if (b.dataset.entrar != null) { online.join(); board = null; render(); refreshBoard(); return; }
  if (b.dataset.sair != null) { leaveOnline(); return; }
  if (b.dataset.passaporte != null) { open('viagem'); return; }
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
  rankBtn = document.createElement('button');
  rankBtn.id = 'rank-btn';
  rankBtn.setAttribute('aria-label', 'Ranking');
  rankBtn.textContent = '🥇';
  rankBtn.style.display = 'none';
  rankBtn.addEventListener('pointerdown', e => e.stopPropagation());
  rankBtn.addEventListener('click', () => { board = null; open('ranking'); });
  root.appendChild(rankBtn);
  vilaBtn = document.createElement('button');
  vilaBtn.id = 'vila-btn';
  vilaBtn.style.display = 'none';
  vilaBtn.addEventListener('pointerdown', e => e.stopPropagation());
  vilaBtn.addEventListener('click', () => open('viagem'));
  root.appendChild(vilaBtn);
  if (preview) {   // selo da prévia, fora do #hud: aparece também no título
    const sair = document.createElement('button');
    sair.id = 'previa';
    sair.innerHTML = `Prévia: ${look().name}<small>✕ Sair da prévia</small>`;
    sair.addEventListener('pointerdown', e => e.stopPropagation());
    sair.addEventListener('click', () => location.replace(location.pathname));
    document.body.appendChild(sair);
  }
  const lift = () => { busy = performance.now() + 300; };   // o click chega logo depois de soltar
  window.addEventListener('pointerup', lift); window.addEventListener('pointercancel', lift);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { checkDaily = true; busy = 0; } });
  if (new URLSearchParams(location.search).has('admin')) open('admin');
}

// botão de viagem: barra de níveis até o patamar; depois "pago / preço" enquanto o próximo país não é comprado
let travel = '';
function drawTravel() {
  vilaBtn.style.display = '';
  const to = nextStop(), L = look(to.id), can = canMove(ctx.state), open = isOpen(to.id), paid = village.paid[to.id] ?? 0;
  if (can) ctx.state.tip('vila');
  const need = config.travel.levels, have = moveBuys(ctx.state), top = ahead();
  const text = !can ? (top ? `🗺️ ${villageName(top.pais, top.giro)}<br>${have} / ${need} níveis` : `✈️ Viagem: ${have} / ${need} níveis`) : open ? `✈️ Viajar para<br>${villageName(to.id, to.lap)}` : `🎟️ Próximo país: ${L.name}<br>${fmt(paid)} / ${fmt(L.ticket)}`;
  if (text === travel) return;
  travel = text;
  const p = !can ? Math.floor(100 * have / need) : open ? 100 : Math.floor(100 * paid / L.ticket);
  vilaBtn.innerHTML = text;
  vilaBtn.style.background = can && open ? '' : `linear-gradient(90deg,#ffb45a ${p}%,#fff6d8 ${p}%)`;
}

export function update(dt) {
  if (ctx.paused && kind === 'admin') render();   // ?admin no título: o passo inicial já mostrou os ladrilhos
  if (ctx.paused || !tut.done) return;   // nada por cima do título nem do tutorial
  btn.style.display = albumBtn.style.display = '';
  if (!preview) rankBtn.style.display = '';   // na prévia o dinheiro é de mentira
  albumBtn.classList.toggle('aviso', album.news);
  btn.classList.toggle('aviso', volta.goals.some(goalReady));
  if (!preview && (ctx.state.buys || Object.keys(village.dest).length)) drawTravel();
  if (box) {
    if (performance.now() < busy) return;
    tick += dt;
    if (tick >= (kind === 'ranking' || kind === 'admin' ? 1 : 0.3)) { tick = 0; if (kind === 'ranking') refreshBoard(); else render(); }
    return;
  }
  const due = !preview && checkDaily && daily().due;
  if (!volta.pending && !due) { wait = 0; return; }
  wait += dt;
  if (wait < R.openDelay) return;
  wait = 0;
  if (volta.pending) open('volta');
  else { checkDaily = false; open('diario'); }
}
