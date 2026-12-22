import * as THREE from 'three';
import { config } from './config.js';
import { makePlayer, makeRareCustomer, makeCountBadge, makeZoneRing, makeStackInstances, celebrate } from './models.js';
import { speedBonus, look } from './village.js';
import { album, avatarDef, original } from './album.js';

const { group, body, skin } = makePlayer();

// avatar: o pinguim (skin) ou um raro do álbum no lugar dele; a pilha continua filha de body
let worn = null, costume = null;
function dress() {
  worn = album.avatar;
  if (costume) body.remove(costume);
  const def = avatarDef();
  costume = def === original ? null : makeRareCustomer(def);
  skin.visible = !costume;
  if (!costume) return;
  costume.castShadow = true;
  costume.scale.setScalar(config.rares.avatarScale);
  body.add(costume);
}

// Pilhas nas costas: uma independente por tipo ('raw' | 'cooked' | 'money' | 'wood' | matérias-primas do país), em colunas. Itens ficam dentro de `body`.
const crops = look().recipe ?? [];
const KINDS = [...Object.keys(config.stackKinds), ...crops];
const tint = k => config.stackKinds[k]?.[1] ?? config.crops.kinds[k].color;
const items = Object.fromEntries(KINDS.map(k => [k, []]));
const pend = Object.fromEntries(KINDS.map(k => [k, 0]));   // itens em voo até a pilha
const carried = () => KINDS.filter(k => items[k].length + pend[k] > 0);
// desenho das pilhas: 1 InstancedMesh por tipo. Os itens continuam filhos de body (posição e voos), só que invisíveis.
const CAP = 64, drawn = Object.fromEntries(KINDS.map(k => [k, makeStackInstances(k, CAP)]));
body.add(...Object.values(drawn));
function sync(k) {
  const im = drawn[k];
  im.count = Math.min(CAP, items[k].length);
  for (let i = 0; i < im.count; i++) { const m = items[k][i]; m.updateMatrix(); im.setMatrixAt(i, m.matrix); }
  im.instanceMatrix.needsUpdate = true;
}
export const stack = {
  count: k => items[k].length,
  top: k => items[k][items[k].length - 1],
  push(mesh) {
    const k = mesh.userData.kind;
    if (pend[k] > 0) pend[k]--;
    items[k].push(mesh); body.add(mesh); mesh.visible = false; place(k, items[k].length - 1, carried()); sync(k); return mesh;
  },
  /** cabe mais um item do tipo `k` (considera itens em voo)? cada tipo tem a própria capacidade */
  canAccept: (k, cap) => items[k].length + pend[k] < cap,
  /** reserva um slot para um item em voo; devolve o índice de destino na coluna do tipo */
  reserve: k => items[k].length + pend[k]++,
  pop(k) { const m = items[k].pop(); if (m) { body.remove(m); m.visible = true; sync(k); } return m; },
  /** posição local do slot i da coluna `k` (para voos até a pilha); um tipo só = centralizado */
  slotLocal(i, out, k, cols = carried()) {
    const h = k === 'money' ? config.moneyItemHeight : config.stackItemHeight;
    const x = (Math.max(0, cols.indexOf(k)) - (cols.length - 1) / 2) * config.stackColumnGap;
    return out.set(x, config.stackBaseY + i * h, -(cols.length > 1 ? config.stackMultiBackOffset : config.stackBackOffset));
  },
};

// com um tipo o peixe fica atravessado; em colunas ele aponta para trás (mais estreito, não invade a vizinha)
function place(k, i, cols) {
  const m = items[k][i];
  stack.slotLocal(i, m.position, k, cols);
  const yaw = k === 'money' || (cols.length > 1 && k !== 'wood') ? 0 : Math.PI / 2;
  m.rotation.set(0, yaw + (i % 2 ? 0.2 : -0.14) + Math.sin(i * 2.3) * 0.08, 0);
  m.scale.setScalar((k === 'money' ? config.moneyScale : 0.8) * config.scale.stackItem);
}

const badge = makeCountBadge(), ring = makeZoneRing(0.95, 0x6dff6d);
badge.sprite.position.set(0, 0.12, 0.75); ring.visible = false;
group.add(badge.sprite, ring);
/** ring: anel verde sob o jogador (stations liga quando está numa zona ativa) */
export const player = { group, body, stack, ring, speed: 0, moving: false, face: a => { heading = body.rotation.y = a; } };

let heading = 0, t = 0, sway = 0;

export function init(ctx) {
  group.position.set(config.playerStart.x, 0, config.playerStart.z);
  body.scale.setScalar(config.scale.player);   // só a malha (pilha inclusa); group/posição/zonas não mudam
  ctx.scene.add(group);
  for (const e of ['padBought', 'levelUp', 'albumNew']) ctx.state.on(e, celebrate);   // todos comemoram
}

export function update(dt, ctx) {
  const { input } = ctx;
  if (album.avatar !== worn) dress();
  const spd = config.playerSpeed * ctx.state.speedMul * speedBonus();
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
  const cols = carried();
  const held = cols.filter(k => items[k].length);
  badge.sprite.visible = held.length > 0;
  badge.set(held.map(k => [items[k].length, tint(k)]));
  // balanço da pilha: aumenta com a altura
  sway += ((input.active ? 1 : 0) - sway) * Math.min(1, dt * 8);
  for (const k of held) {
    items[k].forEach((m, i) => {
      place(k, i, cols);
      m.position.x += Math.sin(t * 0.5 + i * 0.4) * config.stackSway * (i + 1) * sway;
      m.rotation.z = Math.sin(t * 0.5 + i * 0.4) * 0.08 * sway;
    });
    sync(k);
  }
}
