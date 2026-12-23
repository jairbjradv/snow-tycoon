import * as THREE from 'three';
import { config } from './config.js';
import { makeArrow } from './models.js';
import * as up from './upgrades.js';
import { kitchen } from './stations.js';
import { crowds, crowdCap } from './customers.js';
import { wood } from './firewood.js';
import { usesWood } from './village.js';
import { chests, ready } from './money.js';
import * as pads from './pads.js';
import * as crops from './crops.js';

// Indicador discreto do gargalo atual, para o jogador escolher onde investir. Amostra a cadeia (peixe -> preparo ->
// entrega -> coleta) a cada config.bottleneck.every s e mostra o que mais se repete. Quando há uma melhoria que resolve,
// o aviso cita o totem dela e vira botão: ao tocar, uma seta leva até lá.
const B = config.bottleneck;
export const LABELS = {
  peixe: '🎣 Falta peixe', transporte: '📦 Falta levar peixe', preparo: '🍳 Preparo lento', lenha: '🪵 Falta lenha',
  entrega: '🚚 Entrega lenta', fila: '👥 Fila cheia', coleta: '💰 Moedas paradas', clientes: '📣 Poucos clientes',
  ...Object.fromEntries(crops.recipe.map(id => [id, `${config.crops.kinds[id].emoji} Falta ${config.crops.kinds[id].name}`])),
};
/** matéria-prima que está parando o preparo (há peixe esperando) */
const lacking = () => (kitchen.rawStock >= 1 ? crops.missing() : null);
// o que resolve cada gargalo, em ordem de preferência: vale o 1º grupo com algo à venda (nem no máximo nem
// bloqueado) e, dentro do grupo, o mais barato. Conferido no que cada sistema faz: o carregador só leva peixe CRU
// (quem leva o cozido é SERVIR) e forno maior gasta mais lenha (só o LENHADOR resolve a falta dela).
const FIX = {
  peixe: [['pesca', 'pescador']],
  transporte: [['esteira', 'carregador'], ['carga'], ['velocidade']],
  preparo: [['forno', 'chef2']],
  lenha: [['lenhador']],
  entrega: [['servir'], ['carga'], ['velocidade']],
  fila: [['fila']],
  coleta: [['caixa']],
  clientes: [['clientes', 'fila']],
};
/** matéria-prima dos países: pescador e carregador trazem cada um uma lontra colhedora (crops.js) */
function cropFix(id) {
  const hired = ['pescador', 'carregador'].filter(b => up.lv(b) > 0);
  // com as duas, só melhora a que cuida desse canteiro
  return [hired.length === 2 ? [hired[crops.recipe.indexOf(id)]] : ['pescador', 'carregador'], ['carga'], ['velocidade']];
}
/** melhoria à venda que resolve o gargalo (ou null) */
export function fix(cause) {
  for (const group of (crops.recipe.includes(cause) ? cropFix(cause) : FIX[cause]) ?? []) {
    const open = group.map(up.def).filter(d => d && !up.maxed(d) && !up.lock(d));
    if (open.length) return open.reduce((a, d) => (up.cost(d) < up.cost(a) ? d : a));
  }
  return null;
}

const score = Object.fromEntries(Object.keys(LABELS).map(k => [k, 0]));
export const bottleneck = { cur: null };
let chip = null, line = null, go = null, t = 0, shown = '', target = null;
let arrow = null, guide = null, time = 0;   // guide: { x, z, t } enquanto a seta está ligada
const GUIDE = { secs: 10, reach: 2.9 };     // duração e distância da seta ao jogador quando o totem está fora da tela
const DOWN = new THREE.Vector3(0, -1, 0), dir = new THREE.Vector3(), sign = new THREE.Vector3();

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

/** liga a seta até o totem da melhoria citada no aviso */
function point() {
  if (!target) return;
  const pad = config.padSlots[target.slot];
  guide = { x: pad.x, z: pad.z, t: GUIDE.secs };
}

/** seta: sobre a placa do totem quando ele está na tela; senão, ao lado do jogador apontando o caminho */
function steer(dt, player, camera) {
  if (!guide) return;
  guide.t -= dt;
  const p = player.group.position;
  if (guide.t <= 0 || Math.hypot(p.x - guide.x, p.z - guide.z) < config.padRadius) { guide = null; arrow.visible = false; return; }
  const bob = Math.abs(Math.sin((time += dt) * 4));
  const size = config.tutorial.arrowSize / 1.25;
  sign.set(guide.x - 0.34, 3.5, guide.z - 1.35).project(camera);
  if (Math.abs(sign.x) < 0.85 && sign.y < 0.72 && sign.y > -0.8) {   // totem na tela (acima disso, atrás do HUD)
    arrow.position.set(guide.x - 0.34, 3.5 + bob * 0.4, guide.z - 1.35);
    arrow.quaternion.identity();
    arrow.scale.setScalar(size);
  } else {
    dir.set(guide.x - p.x, 0, guide.z - p.z).normalize();
    arrow.position.set(p.x + dir.x * (GUIDE.reach + bob * 0.3), 1.7, p.z + dir.z * (GUIDE.reach + bob * 0.3));
    dir.y = -Math.tan(THREE.MathUtils.degToRad(90 - config.camera.pitchDeg)) * dir.z;   // deitada no plano da tela: lê como seta
    arrow.quaternion.setFromUnitVectors(DOWN, dir.normalize());
    arrow.scale.set(size * 1.15, size * 1.5, size * 1.15);
  }
  arrow.visible = true;
}

export function init(ctx) {
  chip = document.createElement('button');
  chip.id = 'gargalo';
  chip.type = 'button';
  chip.style.cssText = 'display:none;position:absolute;right:calc(env(safe-area-inset-right) + 8px);bottom:calc(env(safe-area-inset-bottom) + 68px);flex-direction:column;align-items:center;justify-content:center;gap:2px;margin:0;border-radius:14px;background:rgba(16,30,62,.82);border:1px solid rgba(255,255,255,.45);color:#fff;font:800 12px system-ui,sans-serif;white-space:nowrap;-webkit-tap-highlight-color:transparent;';
  line = document.createElement('span');
  go = document.createElement('span');
  go.style.cssText = 'color:#ffe27a;font:900 13px system-ui,sans-serif;';
  chip.append(line, go);
  // o toque também chega ao joystick (arrastar a partir daqui anda normalmente); só o toque parado liga a seta
  let down = null;
  chip.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY }; });
  chip.addEventListener('click', e => {
    chip.blur();
    if (!down || !e.detail || Math.hypot(e.clientX - down.x, e.clientY - down.y) < 12) point();
  });
  document.getElementById('hud').appendChild(chip);
  arrow = makeArrow(config.tutorial.arrowColor, config.tutorial.arrowSize);
  arrow.visible = false;
  ctx.scene.add(arrow);
  window.__gargalo = { bottleneck, sample: () => sample(ctx.state), fix, score, arrow };
}

export function update(dt, { state, modal, player, camera }) {
  if (modal) return;
  steer(dt, player, camera);
  if ((t += dt) < B.every) return;
  t = 0;
  const now = state.buys ? sample(state) : lacking();   // antes da 1ª compra quem guia é o tutorial
  for (const k in score) score[k] += ((now === k ? 1 : 0) - score[k]) * B.smooth;
  const top = Object.keys(score).reduce((a, k) => (score[k] > score[a] ? k : a));
  if (score[top] >= B.show) bottleneck.cur = top;
  else if (bottleneck.cur && score[bottleneck.cur] < B.hide) bottleneck.cur = null;
  target = bottleneck.cur && state.buys ? fix(bottleneck.cur) : null;
  const text = bottleneck.cur ? LABELS[bottleneck.cur] : '', action = target ? `➜ ${target.label} · ver` : '';
  if (`${text}|${action}` === shown) return;
  shown = `${text}|${action}`;
  line.textContent = text;
  go.textContent = action;
  go.style.display = action ? 'block' : 'none';
  Object.assign(chip.style, {
    display: text ? 'flex' : 'none', pointerEvents: action ? 'auto' : 'none', cursor: action ? 'pointer' : 'default',
    minHeight: action ? '48px' : '0', padding: action ? '5px 14px' : '3px 10px', borderColor: action ? '#ffcb3d' : 'rgba(255,255,255,.45)',
  });
}
