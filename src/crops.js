import * as THREE from 'three';
import { config } from './config.js';
import { makeCropPlots, makeCropBundle, makeHarvester, makeTool, makeArrow } from './models.js';
import { kitchen, fly, dropTop, counts, counterSlot, counterPile, cropBelt, tankRegen } from './stations.js';
import { helperMul } from './events.js';
import { look, speedBonus } from './village.js';
import { lv, def } from './upgrades.js';
import { napper, rest, pose } from './nap.js';

// Matérias-primas dos países: cada uma tem um canteiro (plantas somem na colheita e rebrotam), vai nas costas em feixes
// como o peixe e só conta quando chega à bancada. O chef só começa um lote com a receita completa (free/claim/consume).
// Quem busca: o jogador, o carregador (helpers.js), a lontra do pescador e a esteira.
// Os pratos das vilas de gelo não têm receita: recipe fica vazia e nada aqui aparece.
const C = config.crops, K = C.kinds;
export const recipe = look().recipe ?? [];
const zeros = () => Object.fromEntries(recipe.map(id => [id, 0]));
export const pantry = Object.fromEntries(recipe.map(id => [id, C.start]));   // unidades na bancada
const claimed = zeros();   // reservadas por chefs a caminho
const flying = zeros();    // a caminho da bancada (em voo ou na esteira)
const booked = new Map();  // ajudante -> { id: quantos ainda vai entregar }

/** pratos que a bancada permite começar agora (sem receita: sem limite) */
export const free = () => recipe.reduce((a, id) => Math.min(a, Math.floor(pantry[id]) - claimed[id]), Infinity);
export const claim = n => { for (const id of recipe) claimed[id] += n; };
export const consume = n => { for (const id of recipe) { pantry[id] -= n; claimed[id] -= n; } };
/** a matéria-prima que está faltando (ou null) */
export const missing = () => recipe.find(id => Math.floor(pantry[id]) - claimed[id] < 1) ?? null;
/** quanto falta para a bancada ter o que os ajudantes mantêm de cada item, já contando o que vem a caminho */
export const short = id => config.rawLimit - Math.floor(pantry[id]) - flying[id] - [...booked.values()].reduce((a, p) => a + (p[id] ?? 0), 0);
/** o ajudante `who` avisa o que foi buscar (o mesmo objeto, que ele vai abatendo ao entregar); null = terminou */
export const book = (who, plan) => (plan ? booked.set(who, plan) : booked.delete(who));

export const snapshot = () => (recipe.length ? { ...pantry } : undefined);
/** save com cozinha mas sem despensa (de antes das matérias-primas): começa cheia, ninguém perde o que tinha */
export function restore(saved) {
  for (const id of recipe) pantry[id] = Number.isFinite(saved?.[id]) ? Math.min(2 * C.max, Math.max(0, Math.floor(saved[id]))) : C.max;
}

let scene, field = null, arrow = null, time = 0, tTake = 0, tDrop = 0;
const plants = [];    // por matéria-prima: [{ x, z, grow (1 = madura) }]
let picker = null;    // lontra do pescador
const tools = {};     // ferramentas já criadas
const act = { kind: null, left: 0 };
const moving = [], beltT = zeros();   // feixes a caminho da bancada (voando ou na esteira)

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
  arrow = makeArrow(0xff4a5e, 1.1); arrow.visible = false;
  scene.add(arrow);
  const food = config.food.one, list = recipe.map(id => K[id].name).join(' + ');
  config.tips[`receita_${look().id}`] = `Receita do ${food}: peixe + ${list}. Colha nos canteiros atrás do fogo e leve tudo à bancada.`;
}

/** colhe a planta madura mais perto de (x, z); devolve de onde saiu o feixe, ou null */
export function harvest(id, x, z) {
  const i = recipe.indexOf(id);
  let best = -1, d = Infinity;
  plants[i].forEach((p, k) => { const q = p.grow >= 1 ? Math.hypot(p.x - x, p.z - z) : Infinity; if (q < d) { d = q; best = k; } });
  if (best < 0) return null;
  const p = plants[i][best];
  p.grow = 0; field.set(i, best, p.x, p.z, 0);
  return new THREE.Vector3(p.x, 0.6, p.z);
}

const bundle = id => { const m = makeCropBundle(id); m.scale.setScalar(0.8); return m; };
const land = (id, helper, state) => () => { flying[id]--; pantry[id]++; state.emit('cropDelivered', { id, helper }); };
const slot = id => counterSlot(id, Math.floor(pantry[id]) + flying[id] - 1);
/** pulo de um feixe de `from` até `to`; sem `to`, vai para a bancada */
const hop = (item, from, to = null, dur = 0.45, arc = 1) => Object.assign(item, { from, to: to ?? slot(item.id), t: 0, dur, arc, s: null, delivers: !to });
/** um ajudante solta um feixe de `from`: voa até a bancada */
export function unload(id, from) {
  flying[id]++;
  const item = { id };
  moving.push(item);
  hop(item, from);
}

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
    // só colhe o que ainda cabe na bancada: nada fica preso nas costas
    const room = Math.ceil(C.max - pantry[id] - flying[id]);
    if (!stack.canAccept(id, Math.min(state.carryCap, room))) return;
    setAct(K[id].tool, player, s.x, s.z);
    if (tTake < take) return;
    const from = harvest(id, p.x, p.z);
    if (!from) return;
    tTake = 0;
    const idx = stack.reserve(id), m = bundle(id);
    fly(m, from, out => player.body.localToWorld(stack.slotLocal(idx, out, id)), x => { stack.push(x); state.emit('cropTaken', { id, count: stack.count(id) }); });
    state.emit('cropPick', { x: from.x, z: from.z, color: K[id].color });
  });

  const R = config.rawPad;
  if (near(R.x, R.z, R.radius) && tDrop >= config.deliverInterval) {
    const id = recipe.find(k => stack.count(k) > 0);
    if (id) { tDrop = 0; flying[id]++; player.ring.visible = true; dropTop(player, id, slot(id), land(id, false, state)); }
  }
}

// ---- lontra do pescador: idle -> go -> load -> back -> unload ----
function walk(c, x, z, dt, speed) {
  const p = c.model.group.position, dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz), s = speed * dt;
  if (d <= s + 0.01) { p.x = x; p.z = z; c.moving = false; return true; }
  p.x += dx / d * s; p.z += dz / d * s; c.moving = true; c.model.body.rotation.y = Math.atan2(dx, dz);
  return false;
}

function updatePicker(c, dt, state) {
  // o carregador tem 5 níveis e o pescador 10: a lontra usa a tabela dele na escala certa
  const H = C.helper, table = def('carregador'), level = Math.ceil(lv('pescador') / table.peso), cap = table.cap[level], speed = table.speed[level];
  switch (c.state) {
    case 'idle': {
      walk(c, H.home.x, H.home.z, dt, speed);
      const id = recipe.reduce((a, b) => (short(b) > short(a) ? b : a));
      const lack = short(id);
      if (lack >= Math.ceil(cap / 2)) { c.id = id; c.plan = { [id]: Math.min(cap, lack) }; book(c, c.plan); c.t = 0; c.state = 'go'; }
      break;
    }
    case 'go': {
      const s = C.spots[recipe.indexOf(c.id)];
      if (walk(c, s.x, s.z + 0.4, dt, speed)) { c.state = 'load'; c.t = 0; }
      break;
    }
    case 'load':
      c.t += dt;
      while (c.t >= H.loadStep && c.carry < c.plan[c.id]) {
        c.t -= H.loadStep;
        const p = c.model.group.position;
        if (!harvest(c.id, p.x, p.z)) break;   // tudo rebrotando: espera
        c.model.setCarry(++c.carry, c.id);
      }
      if (c.carry >= c.plan[c.id]) c.state = 'back';
      break;
    case 'back':
      if (walk(c, H.drop.x, H.drop.z, dt, speed)) { c.state = 'unload'; c.t = 0; c.model.body.rotation.y = 0; }
      break;
    case 'unload':
      c.t += dt;
      while (c.t >= H.dropStep && c.carry > 0) {
        c.t -= H.dropStep; c.model.setCarry(--c.carry, c.id); c.plan[c.id]--;
        const p = c.model.group.position;
        unload(c.id, new THREE.Vector3(p.x, 0.9, p.z));
      }
      if (c.carry <= 0) { book(c, null); c.state = 'idle'; }
      break;
  }
  c.model.body.position.y = c.moving ? Math.abs(Math.sin(time * 11)) * 0.06 : c.state === 'load' ? Math.abs(Math.sin(time * 14)) * 0.05 : 0;
}

// ---- esteira: colhe sozinha e traz pela faixa que sai do meio dos canteiros ----
function updateBelt(dt, state) {
  if (!state.unlocked.belt) return;
  const B = config.conveyor, every = state.unlocked.hazard ? B.hazardInterval : B.interval, start = B.crops.path[0];
  for (const id of recipe) {
    beltT[id] = Math.min(every, beltT[id] + dt);
    if (beltT[id] < every || short(id) < 1) continue;
    const from = harvest(id, start.x, start.z);
    if (!from) continue;
    beltT[id] = 0; flying[id]++;
    const item = { id };
    moving.push(item);
    hop(item, from, new THREE.Vector3(start.x, 0.3, start.z), 0.3, 0.5);
  }
}

// feixes a caminho: desenhados nas instâncias da pilha deles na bancada, sem draw call a mais
const at = new THREE.Vector3(), ahead = new THREE.Vector3(), mm = new THREE.Matrix4(), qq = new THREE.Quaternion(), sc = new THREE.Vector3(0.7, 0.7, 0.7), UP = new THREE.Vector3(0, 1, 0), white = new THREE.Color(1, 1, 1);
function updateMoving(dt, state) {
  const B = config.conveyor, speed = state.unlocked.hazard ? B.hazardSpeed : B.speed;
  for (const id of recipe) { const pile = counterPile(id); pile.mesh.count = Math.max(0, pile.shown); }
  for (let k = moving.length - 1; k >= 0; k--) {
    const item = moving[k];
    let yaw = Math.PI / 2;
    if (item.s === null) {   // no ar
      item.t += dt;
      const p = Math.min(1, item.t / item.dur);
      at.lerpVectors(item.from, item.to, p).y += Math.sin(Math.PI * p) * item.arc;
      if (p >= 1) {
        if (item.delivers) { moving.splice(k, 1); land(item.id, true, state)(); continue; }
        item.s = 0;   // caiu na faixa
      }
    } else {
      item.s += speed * dt;
      cropBelt.pointAt(item.s, at); at.y = 0.3;
      cropBelt.pointAt(item.s + 0.1, ahead);
      yaw = Math.atan2(ahead.x - at.x, ahead.z - at.z);
      if (item.s >= cropBelt.length) hop(item, at.clone(), null, config.table.fallTime, config.table.fallArc);
    }
    const mesh = counterPile(item.id).mesh;
    if (mesh.count >= mesh.instanceMatrix.count) continue;
    mesh.setColorAt(mesh.count, white);
    mesh.setMatrixAt(mesh.count++, mm.compose(at, qq.setFromAxisAngle(UP, yaw), sc));
  }
  for (const id of recipe) { const m = counterPile(id).mesh; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
}

export function update(dt, ctx) {
  if (!recipe.length) return;
  const { player, state } = ctx;
  time += dt;
  if (dt) state.tip(`receita_${look().id}`);   // uma vez só

  // os canteiros acompanham o tanque: nunca viram o gargalo por rebrotar devagar
  const regrow = Math.min(C.regrow, C.cols * C.rows / Math.max(0.01, tankRegen(state) * C.supply));
  plants.forEach((list, i) => list.forEach((p, k) => {
    if (p.grow >= 1) return;
    p.grow = Math.min(1, p.grow + dt / regrow);
    field.set(i, k, p.x, p.z, p.grow);
  }));

  updatePlayer(dt, ctx);
  animate(dt, player);
  updateBelt(dt, state);
  updateMoving(dt, state);

  if (lv('pescador') > 0) {
    if (!picker) {
      const model = makeHarvester(recipe);
      model.group.position.set(C.helper.home.x, 0, C.helper.home.z);
      scene.add(model.group);
      picker = { model, state: 'idle', t: 0, carry: 0, id: recipe[0], plan: null, moving: false, nap: napper() };
    }
    updatePicker(picker, dt * helperMul() * speedBonus(), state);
    const p = picker.model.group.position;
    pose(picker.model.body, rest(picker.nap, picker.state === 'idle' && !picker.moving, dt), p.x, p.z);
  }

  for (const id of recipe) counts[id] = Math.floor(pantry[id]);
  // o que falta, com seta vermelha até o canteiro (ou à bancada, se já está nas costas) enquanto ninguém busca sozinho
  const lack = kitchen.rawStock >= 1 ? missing() : null;
  arrow.visible = !!lack && !lv('pescador') && !lv('carregador') && !state.unlocked.belt;
  if (arrow.visible) {
    const to = player.stack.count(lack) ? config.rawPad : C.spots[recipe.indexOf(lack)];
    arrow.position.set(to.x, 2.4 + Math.abs(Math.sin(time * 4)) * 0.45, to.z);
  }
}
