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

// village antes do mundo (ajusta o config conforme a vila do save antes de qualquer malha ou preço); input segue em 1º.
// stations (cozinha/bandeja) antes de chef e customers; pads depois de money, antes de hud.
// save depois de pads/level (restaura os pads) e antes de tutorial (que não aparece com save carregado) e hud.
// retention depois de save (calcula a ausência com os ajudantes restaurados); panels depois de hud.
const systems = [input, village, world, playerMod, stations, firewood, chef, helpers, serve, customers, spoil, missions, events, money, pads, level, save, retention, tutorial, fx, audio, hud, panels];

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

let last = performance.now();
function frame(now) {
  const dt = Math.min((now - last) / 1000, config.maxDt);
  last = now;
  if (ctx.paused) world.update(dt, ctx);
  else systems.forEach(s => s.update?.(dt, ctx));
  world.render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
