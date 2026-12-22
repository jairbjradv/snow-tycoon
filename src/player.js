import * as THREE from 'three';
import { config } from './config.js';
import { makePlayer, makeCountBadge, makeZoneRing } from './models.js';

const { group, body } = makePlayer();

// Pilha de itens nas costas (peixes crus OU cozidos, nunca misturados). Itens ficam dentro de `body`.
const items = [];
let pend = 0, pendKind = null;
export const stack = {
  items,
  get count() { return items.length; },
  /** 'raw' | 'cooked' | 'money' | null (vazia) */
  get kind() { return items.length ? items[0].userData.kind : null; },
  push(mesh) {
    if (pend > 0 && --pend === 0) pendKind = null;
    items.push(mesh); body.add(mesh); layout(); return mesh;
  },
  /** cabe mais um item do tipo `k` (considera itens em voo, evitando misturar tipos)? */
  canAccept(k, cap) {
    const eff = items.length ? items[0].userData.kind : pendKind;
    return (eff === null || eff === k) && items.length + pend < cap;
  },
  /** reserva um slot para um item em voo; devolve o índice de destino */
  reserve(k) { pendKind = k; return items.length + pend++; },
  pop() { const m = items.pop(); if (m) body.remove(m); return m; },
  /** posição local do slot i (para voos até a pilha) */
  slotLocal(i, out, kind = stack.kind) {
    const h = kind === 'money' ? config.moneyItemHeight : config.stackItemHeight;
    return out.set(0, config.stackBaseY + i * h, -config.stackBackOffset);
  },
};

function layout() {
  const sc = (stack.kind === 'money' ? config.moneyScale : 0.8) * config.scale.stackItem;
  items.forEach((m, i) => { stack.slotLocal(i, m.position); m.rotation.set(0, (stack.kind === "money" ? 0 : Math.PI / 2) + (i % 2 ? 0.2 : -0.14) + Math.sin(i * 2.3) * 0.08, 0); m.scale.setScalar(sc); });
}

const badge = makeCountBadge(), ring = makeZoneRing(0.95, 0x6dff6d);
badge.sprite.position.set(0, 0.12, 0.75); ring.visible = false;
group.add(badge.sprite, ring);
/** ring: anel verde sob o jogador (stations liga quando está numa zona ativa) */
export const player = { group, body, stack, ring, speed: 0, moving: false };

let heading = 0, t = 0, sway = 0;

export function init(ctx) {
  group.position.set(config.playerStart.x, 0, config.playerStart.z);
  body.scale.setScalar(config.scale.player);   // só a malha (pilha inclusa); group/posição/zonas não mudam
  ctx.scene.add(group);
}

export function update(dt, ctx) {
  const { input } = ctx;
  const spd = config.playerSpeed * ctx.state.speedMul;
  group.position.x += input.x * spd * dt;
  group.position.z += input.z * spd * dt;
  const W = config.world;
  group.position.x = THREE.MathUtils.clamp(group.position.x, W.cx - W.sizeX / 2 + 1, W.cx + W.sizeX / 2 - 1);
  group.position.z = THREE.MathUtils.clamp(group.position.z, W.cz - W.sizeZ / 2 + 1, W.cz + W.sizeZ / 2 - 1);

  player.moving = input.active;
  if (input.active) {
    const target = Math.atan2(input.x, input.z);
    let d = target - heading;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    heading += d * (1 - Math.exp(-config.playerTurnRate * dt));
    body.rotation.y = heading;
    t += dt * config.playerBobFreq;
    body.position.y = Math.abs(Math.sin(t)) * config.playerBobAmp;
    body.rotation.z = Math.sin(t) * config.playerWaddle;   // andar gingado de pinguim
  } else {
    body.position.y *= 0.8;
    body.rotation.z *= 0.8;
  }
  badge.sprite.visible = items.length > 0;
  badge.set(items.length);
  // balanço da pilha: aumenta com a altura
  sway += ((input.active ? 1 : 0) - sway) * Math.min(1, dt * 8);
  for (let i = 0; i < items.length; i++) {
    items[i].position.x = Math.sin(t * 0.5 + i * 0.4) * config.stackSway * (i + 1) * sway;
    items[i].rotation.z = Math.sin(t * 0.5 + i * 0.4) * 0.08 * sway;
  }
}
