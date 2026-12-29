import * as THREE from 'three';
import { config } from './config.js';
import { makeGoldenFish, makeGoldenGlow, makeArrow } from './models.js';
import { fly } from './stations.js';
import { prize } from './retention.js';
import { popText } from './fx.js';
import { fmt } from './state.js';
import { look } from './village.js';

// Peixe dourado: o que só o jogador faz. Aparece saltando no buraco (lago nos países), um por vez; encostou na área de
// pesca, leva sobre a cabeça; entrou na área de uma barraca, vende. O prêmio entra por addMoney, sem evento de venda:
// não conta na renda que o destino junta enquanto o jogador está fora (retention.rate só soma vendas).
const G = config.golden;
export const golden = { wait: G.every, phase: 'none' };   // phase: 'none' | 'water' (no buraco) | 'held' (com o jogador)

/** save: quanto falta para o próximo; um que está na água ou na mão volta a aparecer no buraco */
export const snapshot = () => (golden.phase === 'none' ? Math.round(golden.wait) : 0);
export function restore(wait) {
  if (Number.isFinite(wait)) golden.wait = Math.min(G.every, Math.max(5, wait));
}

let fish, glow, arrow, time = 0;
const HOME = { x: config.tank.x + 1.8, z: config.tank.z };   // do lado de cá do buraco, para aparecer na tela em pé
const near = (p, c, r) => Math.hypot(p.x - c.x, p.z - c.z) < r;
const water = () => (look().country ? 'lago' : 'buraco');

export function init(ctx) {
  fish = makeGoldenFish(); fish.scale.setScalar(1.5);
  glow = makeGoldenGlow();
  arrow = makeArrow(0xffcb3d, 1);
  fish.visible = glow.visible = arrow.visible = false;
  ctx.scene.add(fish, glow, arrow);
  window.__golden = golden;
}

function sell(ctx, tray) {
  const { state, player } = ctx, p = player.group.position, value = prize(G.seconds);
  golden.phase = 'none'; golden.wait = G.every;
  state.addMoney(value);
  fly(makeGoldenFish(), new THREE.Vector3(p.x, 2.4, p.z), new THREE.Vector3(tray.x, 0.7, tray.z), () => {}, 0.45, 1);
  popText(tray.x, 2.4, tray.z, 'Dourado +', { coin: fmt(value), size: config.feel.floatText.size + 6 });
  state.emit('goldenSold', { amount: value, x: tray.x, z: tray.z });
}

export function update(dt, ctx) {
  const { state, player, modal } = ctx;
  if (modal || !dt) return;   // painel aberto: o relógio não corre
  time += dt;
  const p = player.group.position, Z = config.tank.zone;
  if (golden.phase === 'none') {
    if (state.buys >= G.unlockPads && (golden.wait -= dt) <= 0) {
      golden.phase = 'water';
      state.emit('goldenSpawn');
      state.emit('tip', { text: `✨ Peixe dourado no ${water()}! Só você pega: vá até lá.` });
    }
  } else if (golden.phase === 'water') {
    if (near(p, Z, Z.radius)) {
      golden.phase = 'held';
      state.emit('tankPick', { x: HOME.x, z: HOME.z });
      state.emit('tip', { text: '✨ Leve o peixe dourado a uma barraca: vale um prêmio!' });
    }
  } else {
    const cr = config.crowds.find(c => c.active && near(p, c.tray, c.tray.radius));
    if (cr) sell(ctx, cr.tray);
  }

  const phase = golden.phase, bob = Math.abs(Math.sin(time * 3));
  fish.visible = glow.visible = arrow.visible = phase !== 'none';
  if (phase === 'water') {   // salta no buraco, com a seta em cima
    fish.position.set(HOME.x, 0.55 + bob * 0.9, HOME.z);
    fish.rotation.set(Math.cos(time * 3) * 0.6, time * 1.5, 0);
    arrow.position.set(HOME.x, 2.3 + bob * 0.3, HOME.z);
  } else if (phase === 'held') {   // sobre a cabeça, com a seta na barraca mais perto
    fish.position.set(p.x, 2.35 + bob * 0.1, p.z);
    fish.rotation.set(0, time * 2.5, 0);
    let best = null;
    for (const c of config.crowds) if (c.active && (!best || Math.hypot(c.tray.x - p.x, c.tray.z - p.z) < Math.hypot(best.x - p.x, best.z - p.z))) best = c.tray;
    arrow.position.set(best.x, 2.6 + bob * 0.4, best.z);
  }
  glow.position.copy(fish.position);
}
