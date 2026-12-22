import * as THREE from 'three';
import { config } from './config.js';
import { makeArrow } from './models.js';
import { kitchen } from './stations.js';
import { chests, ready } from './money.js';
import * as pads from './pads.js';
import { bottomStack } from './hud.js';
import { preview, look } from './village.js';

// Tutorial dos primeiros passos: seta 3D pulsando sobre o alvo + dica curta.
// Cada passo avança por evento/estado (flags `seen`), então pular etapas não trava. `tut.done` vai no save.
export const tut = { done: false, step: 0 };
const T = config.tutorial;
const seen = { fish: 0, raw: 0, cooked: 0, tray: 0, bill: 0, pad: 0 };
let arrow, tip, hideT = 0, time = 0, ctxRef = null;
const target = new THREE.Vector3();

const tank = config.tank.zone, rawP = config.rawPad, cookedP = config.cookedPad;
const inZone = (p, x, z, r) => Math.hypot(p.x - x, p.z - z) < r;

// cada passo: dica, alvo (x,z) e condição de conclusão
const STEPS = [
  { tip: () => (look().country ? 'Vá até o lago de pesca!' : 'Vá até o buraco de pesca!'), at: () => tank, ok: (p) => inZone(p, tank.x, tank.z, tank.radius + 0.4) || seen.fish > 0 },
  { tip: 'Pesque alguns peixes!', at: () => tank, ok: () => seen.fish >= 3 || seen.raw > 0 },
  { tip: 'Leve os peixes ao ladrilho de peixe cru!', at: () => (ctxRef.state.unlocked.belt ? config.table : rawP), ok: () => seen.raw > 0 },
  { tip: () => (kitchen.cooked > 0 ? config.food.take : config.food.busy), at: () => cookedP, ok: () => seen.cooked > 0 },
  { tip: 'Leve até a barraca!', at: () => config.crowds[0].tray, ok: () => seen.tray > 0 },
  { tip: 'Encoste no baú para pegar as moedas!', at: () => chests.find(c => ready(c) > 0) || chests[0], ok: () => seen.bill > 0 },
  { tip: () => { const c = pads.current(); return c ? `Melhorias na cerca de cima: pare em ${c.label}!` : 'Junte moedas!'; }, at: () => pads.current()?.pos ?? config.crowds[0].cash, ok: () => seen.pad > 0 },
];

function finish(ctx) {
  tut.done = true;
  arrow.visible = false;
  tip.textContent = 'Muito bem! Cada melhoria traz mais clientes: veja o que está faltando.';
  hideT = 4.5;
}

export function init(ctx) {
  ctxRef = ctx;
  if (tut.done || preview) { tut.done = true; return; }   // já feito (save.js) ou prévia: não aparece
  arrow = makeArrow(T.arrowColor, T.arrowSize);
  arrow.visible = false;
  ctx.scene.add(arrow);
  tip = document.createElement('div');
  tip.style.cssText = 'max-width:84%;padding:9px 20px;border-radius:22px;background:rgba(244,253,255,.94);border:2px solid #ff8a5b;color:#14264a;font:800 17px system-ui,sans-serif;text-align:center;box-shadow:0 3px 10px rgba(0,0,0,.18);transition:opacity .5s;pointer-events:none;';
  bottomStack().appendChild(tip);
  const on = (e, k, f) => ctx.state.on(e, x => { seen[k] = f ? f(x) : seen[k] + 1; });
  on('fishTaken', 'fish', e => Math.max(seen.fish, e.count));
  on('rawDelivered', 'raw'); on('cookedTaken', 'cooked'); on('trayDelivered', 'tray');
  on('moneyCollected', 'bill'); on('padBought', 'pad');
}

export function update(dt, ctx) {
  time += dt;
  if (tip && hideT > 0) { hideT -= dt; if (hideT <= 0) { tip.style.opacity = '0'; setTimeout(() => tip.remove(), 600); } return; }
  if (tut.done) { if (arrow) arrow.visible = false; return; }   // ex.: save restaurado com o jogo já aberto
  const p = ctx.player.group.position;
  // comprou um pad (mesmo pulando etapas ou por restauração silenciosa): tutorial concluído
  if (seen.pad > 0 || ctx.state.buys) tut.step = STEPS.length;
  while (tut.step < STEPS.length && STEPS[tut.step].ok(p)) tut.step++;
  if (tut.step >= STEPS.length) { finish(ctx); return; }
  const s = STEPS[tut.step], at = s.at();
  const txt = typeof s.tip === 'function' ? s.tip() : s.tip;
  if (tip.textContent !== txt) tip.textContent = txt;
  const bob = Math.abs(Math.sin(time * 4));
  target.set(at.x, T.arrowHeight + bob * 0.5, at.z);
  arrow.position.copy(target);
  arrow.scale.setScalar((T.arrowSize / 1.25) * (1 + 0.12 * Math.sin(time * 8)));   // pulsa
  arrow.visible = true;
}
