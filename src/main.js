import { config } from './config.js';
import { state } from './state.js';
import * as input from './input.js';
import * as world from './world.js';
import * as playerMod from './player.js';
import * as stations from './stations.js';
import * as chef from './chef.js';
import * as helpers from './helpers.js';
import * as level from './level.js';
import * as serve from './serve.js';
import * as attendants from './attendants.js';
import * as customers from './customers.js';
import * as money from './money.js';
import * as firewood from './firewood.js';
import * as spoil from './spoil.js';
import * as missions from './missions.js';
import * as pads from './pads.js';
import * as fx from './fx.js';
import * as hud from './hud.js';
import * as audio from './audio.js';
import * as save from './save.js';
import * as tutorial from './tutorial.js';
import * as retention from './retention.js';
import * as panels from './panels.js';
import * as events from './events.js';
import * as village from './village.js';
import * as perf from './perf.js';
import * as log from './log.js';
import * as gargalo from './gargalo.js';
import * as crops from './crops.js';
import * as golden from './golden.js';
import * as nap from './nap.js';

// village antes do mundo (ajusta o config conforme a vila do save antes de qualquer malha ou preço); input segue em 1º.
// stations (cozinha/bandeja) antes de chef e customers; pads depois de money, antes de hud.
// save depois de pads/level (restaura os pads) e antes de tutorial (que não aparece com save carregado) e hud.
// retention depois de save (calcula a ausência com os ajudantes restaurados); panels depois de hud.
const systems = [input, village, world, playerMod, stations, firewood, crops, chef, helpers, serve, attendants, nap, customers, spoil, missions, events, golden, money, pads, level, save, log, retention, tutorial, fx, audio, hud, panels, gargalo];

// Ordem importa: world.init cria renderer; player.init adiciona à cena.
const ctx = {
  scene: world.scene,
  camera: world.camera,
  player: playerMod.player,
  state,
  config,
  input: input.input,
  systems,
  paused: true,   // tela de título: o jogo só começa no toque (hud.js zera)
};

systems.forEach(s => s.init?.(ctx));

// Útil para depuração no console
window.__game = ctx;

// um passo parado monta a cena (filas, barracas) para aparecer atrás do título
systems.forEach(s => s.update?.(0, ctx));

perf.init();

let last = performance.now(), raf = 0;
// um erro num sistema não pode congelar o jogo: os outros seguem, e o erro aparece uma vez no console
const broken = new Set();
function step(s, dt) {
  try { s.update?.(dt, ctx); } catch (e) { if (!broken.has(s)) { broken.add(s); console.error(e); } }
}
function frame(now) {
  raf = requestAnimationFrame(frame);
  const real = Math.max(0, (now - last) / 1000), dt = Math.min(real, config.maxDt);
  last = now;
  if (ctx.paused) world.update(dt, ctx);
  else for (const s of systems) step(s, dt);
  world.render();
  perf.frame(real);
}
const play = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } };
const stop = () => { cancelAnimationFrame(raf); raf = 0; };
// aba escondida: não simula nem renderiza (o som é suspenso em audio.js)
document.addEventListener('visibilitychange', () => (document.hidden ? stop() : play()));
window.addEventListener('pageshow', () => { if (!document.hidden) play(); });
play();
