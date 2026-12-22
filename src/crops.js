import * as THREE from 'three';
import { config } from './config.js';
import { makeCropPlots, makeCropBundle, makeHarvester, makeTool, makePantrySign, makeArrow } from './models.js';
import { kitchen, fly, dropTop } from './stations.js';
import { helperMul } from './events.js';
import { look, speedBonus } from './village.js';
import { lv, def } from './upgrades.js';

// Matérias-primas dos países: cada uma tem um canteiro (plantas somem na colheita e rebrotam), vai nas costas em feixes
// e é entregue no ladrilho CRU, para a despensa. O chef só começa um lote com a receita completa (free/claim/consume).
// Os pratos das vilas de gelo não têm receita: recipe fica vazia e nada aqui aparece.
const C = config.crops, K = C.kinds;
export const recipe = look().recipe ?? [];
const zeros = () => Object.fromEntries(recipe.map(id => [id, 0]));
export const pantry = Object.fromEntries(recipe.map(id => [id, C.start]));   // porções em estoque
const claimed = zeros();   // porções reservadas por chefs a caminho
const flying = zeros();    // porções em voo até a despensa

/** pratos que a despensa permite começar agora (sem receita: sem limite) */
export const free = () => recipe.reduce((a, id) => Math.min(a, Math.floor(pantry[id]) - claimed[id]), Infinity);
export const claim = n => { for (const id of recipe) claimed[id] += n; };
export const consume = n => { for (const id of recipe) { pantry[id] -= n; claimed[id] -= n; } };
/** a matéria-prima que está faltando (ou null) */
export const missing = () => recipe.find(id => Math.floor(pantry[id]) - claimed[id] < 1) ?? null;

export const snapshot = () => (recipe.length ? { ...pantry } : undefined);
/** save com cozinha mas sem despensa (de antes das matérias-primas): começa cheia, ninguém fica travado */
export function restore(saved) {
  for (const id of recipe) pantry[id] = Number.isFinite(saved?.[id]) ? Math.min(2 * C.max, Math.max(0, saved[id])) : C.max;
}

let scene, field = null, sign = null, arrow = null, time = 0, tTake = 0, tDrop = 0;
const plants = [];    // por matéria-prima: [{ x, z, grow (1 = madura) }]
const pickers = [];   // lontras colhedoras
const tools = {};     // ferramentas já criadas
const act = { kind: null, left: 0 };

export function init(ctx) {
  if (!recipe.length) return;
  scene = ctx.scene;
  ctx.player.body.rotation.order = 'YXZ';   // inclinar para a frente do pinguim, seja qual for o lado em que ele olha
  field = makeCropPlots(recipe, C.spots, C.radius, C.cols * C.rows);
  scene.add(field.group);
  recipe.forEach((id, i) => {
    const s = C.spots[i];
    plants[i] = Array.from({ length: C.cols * C.rows }, (_, k) => ({ x: s.x + (k % C.cols - (C.cols - 1) / 2) * 0.55, z: s.z + (Math.floor(k / C.cols) - (C.rows - 1) / 2) * 0.68, grow: 1 }));
    plants[i].forEach((p, k) => field.set(i, k, p.x, p.z, 1));
  });
  sign = makePantrySign();
  sign.sprite.position.set(config.rawPad.x, 0.45, config.rawPad.z + 1.75);
  arrow = makeArrow(0xff4a5e, 1.1); arrow.visible = false;
  scene.add(sign.sprite, arrow);
  const food = config.food.one, list = recipe.map(id => K[id].name).join(' + ');
  config.tips[`receita_${look().id}`] = `Receita do ${food}: peixe + ${list}. Colha nos canteiros atrás do fogo e entregue no ladrilho CRU.`;
}

/** colhe a planta madura mais perto de (x, z); devolve de onde saiu o feixe, ou null */
function harvest(i, x, z) {
  let best = -1, d = Infinity;
  plants[i].forEach((p, k) => { const q = p.grow >= 1 ? Math.hypot(p.x - x, p.z - z) : Infinity; if (q < d) { d = q; best = k; } });
  if (best < 0) return null;
  const p = plants[i][best];
  p.grow = 0; field.set(i, best, p.x, p.z, 0);
  return new THREE.Vector3(p.x, 0.6, p.z);
}

const bundle = id => { const m = makeCropBundle(id); m.scale.setScalar(0.8); return m; };
const padPoint = () => new THREE.Vector3(config.rawPad.x, 0.5, config.rawPad.z + 1.4);
const land = (id, helper, state) => () => { flying[id] -= C.yield; pantry[id] += C.yield; state.emit('cropDelivered', { id, helper }); };

function setAct(kind, player, x, z) {
  act.kind = kind; act.left = 0.3;
  if (!player.moving) player.face(Math.atan2(x - player.group.position.x, z - player.group.position.z));
}

// ferramenta na mão: aparece enquanto pesca, colhe ou corta, com o pinguim acompanhando o golpe
function animate(dt, player) {
  act.left = Math.max(0, act.left - dt);
  const kind = act.left > 0 ? act.kind : null;
  for (const k in tools) tools[k].visible = k === kind;
  if (!kind) { player.body.rotation.x = 0; return; }
  if (!tools[kind]) player.body.add(tools[kind] = makeTool(kind));
  const tool = tools[kind];
  tool.visible = true;
  const s = Math.sin(time * (kind === 'vara' ? 5 : 13));
  if (kind === 'vara') { tool.rotation.x = -Math.max(0, s) * 0.35; player.body.rotation.x = -Math.max(0, s) * 0.07; }
  else if (kind === 'cesta') { tool.rotation.x = s * 0.2; player.body.rotation.x = 0.16 + s * 0.12; }
  else { tool.rotation.set(0.25 + s * 0.45, s * 0.7, 0); player.body.rotation.x = 0.1 + s * 0.08; }
}

function updatePlayer(dt, { player, state }) {
  const p = player.group.position, stack = player.stack;
  const near = (x, z, r) => Math.hypot(p.x - x, p.z - z) < r;
  const take = config.fishTakeInterval * C.takeMul;
  tTake = Math.min(tTake + dt, take);
  tDrop = Math.min(tDrop + dt, config.deliverInterval);

  const Z = config.tank.zone;
  if (near(Z.x, Z.z, Z.radius) && kitchen.tankStock >= 1 && stack.canAccept('raw', state.carryCap)) setAct('vara', player, config.tank.x, config.tank.z);

  recipe.forEach((id, i) => {
    const s = C.spots[i];
    if (!near(s.x, s.z, C.radius)) return;
    player.ring.visible = true;
    // só colhe o que ainda cabe na despensa: nada fica preso nas costas
    const room = Math.ceil((C.max - pantry[id] - flying[id]) / C.yield);
    if (!stack.canAccept(id, Math.min(state.carryCap, room))) return;
    setAct(K[id].tool, player, s.x, s.z);
    if (tTake < take) return;
    const from = harvest(i, p.x, p.z);
    if (!from) return;
    tTake = 0;
    const idx = stack.reserve(id), m = bundle(id);
    fly(m, from, out => player.body.localToWorld(stack.slotLocal(idx, out, id)), x => { stack.push(x); state.emit('cropTaken', { id, count: stack.count(id) }); });
    state.emit('cropPick', { x: from.x, z: from.z, color: K[id].color });
  });

  const R = config.rawPad;
  if (near(R.x, R.z, R.radius) && tDrop >= config.deliverInterval) {
    const id = recipe.find(k => stack.count(k) > 0);
    if (id) { tDrop = 0; flying[id] += C.yield; player.ring.visible = true; dropTop(player, id, padPoint(), land(id, false, state)); }
  }
}

// ---- lontras colhedoras: idle -> go -> load -> back -> unload ----
function walk(c, x, z, dt, speed) {
  const p = c.model.group.position, dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz), s = speed * dt;
  if (d <= s + 0.01) { p.x = x; p.z = z; c.moving = false; return true; }
  p.x += dx / d * s; p.z += dz / d * s; c.moving = true; c.model.body.rotation.y = Math.atan2(dx, dz);
  return false;
}

/** matéria-prima que a porção a caminho (voo ou nas costas das lontras) ainda não cobre */
const stocked = id => pantry[id] + flying[id] + pickers.reduce((a, c) => a + (c.id === id ? c.carry * C.yield : 0), 0);

function updatePicker(c, j, dt, state, boss, solo) {
  const H = C.helper, level = lv(boss), table = def('carregador'), cap = table.cap[level], speed = table.speed[level];
  switch (c.state) {
    case 'idle': {
      walk(c, H.homes[j].x, H.homes[j].z, dt, speed);
      const mine = solo ? recipe : [recipe[j]];
      const id = mine.reduce((a, b) => (stocked(b) < stocked(a) ? b : a));
      const lack = C.max - stocked(id);
      if (lack >= C.max * H.refill) { c.id = id; c.n = Math.min(cap, Math.ceil(lack / C.yield)); c.t = 0; c.state = 'go'; }
      break;
    }
    case 'go': {
      const s = C.spots[recipe.indexOf(c.id)];
      if (walk(c, s.x, s.z + 0.4, dt, speed)) { c.state = 'load'; c.t = 0; }
      break;
    }
    case 'load':
      c.t += dt;
      while (c.t >= H.loadStep && c.carry < c.n) {
        c.t -= H.loadStep;
        const p = c.model.group.position;
        if (!harvest(recipe.indexOf(c.id), p.x, p.z)) break;   // tudo rebrotando: espera
        c.model.setCarry(++c.carry, c.id);
      }
      if (c.carry >= c.n) c.state = 'back';
      break;
    case 'back':
      if (walk(c, H.drops[j].x, H.drops[j].z, dt, speed)) { c.state = 'unload'; c.t = 0; c.model.body.rotation.y = 0; }
      break;
    case 'unload':
      c.t += dt;
      while (c.t >= H.dropStep && c.carry > 0) {
        c.t -= H.dropStep; c.model.setCarry(--c.carry, c.id);
        const p = c.model.group.position;
        flying[c.id] += C.yield;
        fly(bundle(c.id), new THREE.Vector3(p.x, 0.9, p.z), padPoint(), land(c.id, true, state));
      }
      if (c.carry <= 0) c.state = 'idle';
      break;
  }
  c.model.body.position.y = c.moving ? Math.abs(Math.sin(time * 11 + j)) * 0.06 : c.state === 'load' ? Math.abs(Math.sin(time * 14)) * 0.05 : 0;
}

export function update(dt, ctx) {
  if (!recipe.length) return;
  const { player, state } = ctx;
  time += dt;
  if (dt) state.tip(`receita_${look().id}`);   // uma vez só

  plants.forEach((list, i) => list.forEach((p, k) => {
    if (p.grow >= 1) return;
    p.grow = Math.min(1, p.grow + dt / C.regrow);
    field.set(i, k, p.x, p.z, p.grow);
  }));

  updatePlayer(dt, ctx);
  animate(dt, player);

  const bosses = ['pescador', 'carregador'].filter(id => lv(id) > 0);
  bosses.forEach((boss, j) => {
    if (!pickers[j]) {
      const model = makeHarvester(recipe);
      model.group.position.set(C.helper.homes[j].x, 0, C.helper.homes[j].z);
      scene.add(model.group);
      pickers[j] = { model, state: 'idle', t: 0, n: 0, carry: 0, id: recipe[j], moving: false };
    }
    updatePicker(pickers[j], j, dt * helperMul() * speedBonus(), state, boss, bosses.length === 1);
  });

  // o que falta, bem à vista: placa da despensa junto ao ladrilho CRU e seta vermelha até o canteiro
  sign.set(recipe.map(id => [id, Math.floor(pantry[id])]), C.max);
  const lack = kitchen.rawStock >= 1 ? missing() : null;
  arrow.visible = !!lack && !bosses.length;
  if (arrow.visible) {
    const at = player.stack.count(lack) ? config.rawPad : C.spots[recipe.indexOf(lack)];
    arrow.position.set(at.x, 2.4 + Math.abs(Math.sin(time * 4)) * 0.45, at.z);
  }
}
