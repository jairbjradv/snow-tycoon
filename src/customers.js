import * as THREE from 'three';
import { config } from './config.js';
import { kitchen } from './stations.js';
import { makeCustomerInstanced, makeBubble, bubbleMaterial, makeEmoji, makeFishInstances, makePatienceBar, makeRareCustomer, makeCupInstances } from './models.js';
import { saleMul } from './events.js';
import { album, albumMul, nextRare, collect } from './album.js';
import { saleBonus } from './village.js';

// ---- paciência e reputação ----
const PT = config.patience;
export const patienceOn = state => state.buys >= PT.unlockPads;
export const patienceMax = state => Math.max(PT.min, PT.start - PT.perLevel * (state.level - 1) - PT.perPad * (state.buys - PT.unlockPads));
export function priceMul(state) {
  const k = Math.min(4, Math.max(0, state.reputation - 1)), i = Math.min(3, Math.floor(k));
  return PT.priceMul[i] + (PT.priceMul[i + 1] - PT.priceMul[i]) * (k - i);
}
const addRep = (state, d) => { state.reputation = Math.min(5, Math.max(1, state.reputation + d)); };
/** missão VIP: transforma em VIP até n clientes perto da frente das filas; devolve quantos */
export function promoteVip(n) {
  let done = 0;
  for (let k = 1; k < 12 && done < n; k++) {
    for (const cr of crowds) {
      const c = cr.queue[k];
      if (done >= n || !c || c.vip || c.rare) continue;
      c.vip = true; c.order = c.left = 3; done++; colorsDirty = true;
    }
  }
  return done;
}

const CAP = 600;   // capacidade das instâncias (todas as multidões)
let st = null;     // state (guardado no init): faixa de demanda, para sortear pedidos

// Sorteia o pedido: VIP (config.vip.chance) pede 3; os demais 1..3 pelos pesos da faixa de demanda
function rollOrder() {
  if (Math.random() < config.vip.chance) return { order: 3, vip: true };
  const D = config.demand, w = D.orders ?? D.bands[st.band].orders, tot = w[0] + w[1] + w[2];
  let r = Math.random() * tot, n = 1;
  while (n < 3 && r >= w[n - 1]) { r -= w[n - 1]; n++; }
  return { order: n, vip: false };
}

export const customers = [];   // todos ativos (fila + saindo), de todas as multidões
export const crowds = [];      // { cfg, i, queue[], spawnT, serveT, waitT, started, bubbles[], emojis[] }
let crowd, carried, cups = null, scene, time = 0, colorsDirty = true, buzzCd = 0;   // buzzCd: cooldown global do evento 'trayEmpty'
const tmp = new THREE.Vector3();
const fm = new THREE.Matrix4(), fq = new THREE.Quaternion(), fp = new THREE.Vector3(), fs = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);

// Serpentina curta: a coluna 0 vai do slot da bandeja para fora, a coluna 1 volta, etc.
function slotPos(cr, idx, out) {
  const q = cr.cfg.queue, col = Math.floor(idx / q.perCol), r = idx % q.perCol, row = col % 2 ? q.perCol - 1 - r : r;
  return out.set(q.x + q.dx * row * config.rowSpacing + q.sx * col * config.colSpacing, 0, q.z + q.dz * row * config.rowSpacing + q.sz * col * config.colSpacing);
}
export const crowdCap = cr => Math.min(config.maxQueue, config.demand.queueCap, cr.cfg.queue.perCol * cr.cfg.queue.cols);

// lugar do cliente na fila: slot + desalinhamento próprio (o primeiro fica certinho na bandeja)
function target(c, out) {
  slotPos(c.cr, c.qi, out);
  if (c.qi > 0) { out.x += c.jx; out.z += c.jz; }
  return out;
}

// intervalo até a próxima chegada de cada fila: o total do mapa sobe com a demanda e um pouco a cada fila nova
const spawnDelay = () => {
  const n = config.crowds.filter(c => c.active).length;
  return config.customerSpawnInterval * n / (1 + config.demand.perQueue * (n - 2)) * (1 + (Math.random() * 2 - 1) * config.spawnJitter);
};

function spawn(cr, atSlot) {
  // raro: toma o lugar de uma chegada comum (um por vez no mapa)
  const rare = !atSlot && album.wait <= 0 && !customers.some(o => o.rare) ? nextRare() : null;
  const { order, vip } = rare ? { order: 2, vip: false } : rollOrder();
  const c = { cr, x: 0, z: 0, state: 'queue', qi: cr.queue.length, variant: Math.floor(Math.random() * 12), phase: Math.random() * 6, moving: false, ry: Math.PI, order, left: order, vip,
    jx: (Math.random() - 0.5) * 2 * config.queue.jitter, jz: (Math.random() - 0.5) * 2 * config.queue.jitter,
    gi: cr.queue.length, wait: 0, arriving: !atSlot, leg: 0, walk: Math.random() * 6 };
  if (atSlot) { target(c, tmp); c.x = tmp.x; c.z = tmp.z; }
  else { const s = cr.cfg.spawn; c.x = s.x + (Math.random() - 0.5) * 2; c.z = s.z + (Math.random() - 0.5); c.moving = true; }   // entra andando do portão
  if (rare) {
    c.rare = rare; c.mesh = makeRareCustomer(rare); c.star = makeEmoji('⭐'); c.star.scale.set(0.5, 0.5, 1);
    scene.add(c.mesh, c.star);
    st.emit('rareArrived', { id: rare.id });
    st.emit('tip', { text: `⭐ Cliente raro na fila: ${rare.name}!` });
  }
  customers.push(c); cr.queue.push(c);
  colorsDirty = true;
}

export function init(ctx) {
  st = ctx.state; scene = ctx.scene;
  crowd = makeCustomerInstanced(CAP);
  ctx.scene.add(crowd.group);
  carried = makeFishInstances('cooked', CAP);   // peixe nas mãos de quem sai
  carried.count = 0; carried.frustumCulled = false; carried.castShadow = false;
  ctx.scene.add(carried);
  if (config.combo) { cups = makeCupInstances(CAP); ctx.scene.add(cups); }
  config.crowds.forEach((cfg, i) => {
    const cr = { cfg, i, queue: [], spawnT: 0, serveT: 0, waitT: 0, started: false, bubbles: [], emojis: [] };
    for (let k = 0; k < config.bubbleCount; k++) { const b = makeBubble('fish'); b.visible = false; ctx.scene.add(b); cr.bubbles.push(b); }
    cr.bar = makePatienceBar(); cr.angry = makeEmoji(PT.angryEmoji); cr.gone = null;   // gone: último cliente que desistiu
    cr.bar.sprite.visible = cr.angry.visible = false; ctx.scene.add(cr.bar.sprite, cr.angry);
    config.emojiSlots.forEach((_, k) => { const e = makeEmoji(config.emojis[k % config.emojis.length]); e.visible = false; ctx.scene.add(e); cr.emojis.push(e); });
    crowds.push(cr);
  });
}

// anda até (tx,tz); true ao chegar
function step(c, tx, tz, speed, dt) {
  const dx = tx - c.x, dz = tz - c.z, d = Math.hypot(dx, dz), s = speed * dt;
  c.moving = d > 0.02;
  if (c.moving) c.ry = Math.atan2(dx, dz);
  if (d <= s) { c.x = tx; c.z = tz; return true; }
  c.x += dx / d * s; c.z += dz / d * s;
  return false;
}

// avanço em onda: quem está parado espera um pouco (proporcional à posição) antes de andar
function queueMove(c, dt) {
  const Q = config.queue;
  if (c.gi !== c.qi) { c.gi = c.qi; if (!c.moving && c.wait <= 0) c.wait = c.qi * Q.waveDelay; }
  if (c.qi === 0) c.wait = 0;
  if (c.wait > 0) { c.wait -= dt; return; }
  target(c, tmp);
  const lag = Math.hypot(tmp.x - c.x, tmp.z - c.z) / config.rowSpacing;
  const speed = c.arriving ? Q.walkSpeed : c.qi < Q.frontCount ? Q.headSpeed : Q.stepSpeed * Math.min(2, Math.max(1, lag));
  if (step(c, tmp.x, tmp.z, speed, dt)) c.arriving = false;
}

function updateCrowd(cr, dt, state) {
  if (!cr.cfg.active) return;
  if (!cr.started) { cr.started = true; for (let i = 0; i < config.queueStart; i++) spawn(cr, true); cr.next = spawnDelay(); cr.spawnT = cr.next * (cr.i % 2) / 2; }
  const q = cr.queue, tray = kitchen.trays[cr.i];

  // fila cheia não acumula tempo: depois de uma venda não entra rajada
  if (q.length < crowdCap(cr) && customers.length < CAP) cr.spawnT += dt;
  if (cr.spawnT >= cr.next) { cr.spawnT = 0; cr.next = spawnDelay(); spawn(cr, false); }
  q.forEach((c, i) => { c.qi = i; });

  // atendimento: um cliente por peixe cozido na bandeja desta multidão
  cr.serveT = Math.min(cr.serveT + dt, config.serveTime);
  const head = q[0];
  let ready = false;
  if (head) { slotPos(cr, 0, tmp); ready = Math.hypot(head.x - tmp.x, head.z - tmp.z) < 0.2; }
  // paciência: só o 1º da fila, já no balcão; a barra vale para o pedido inteiro
  const timed = ready && patienceOn(state);
  if (timed) {
    if (head.pmax === undefined) { head.pmax = patienceMax(state) * (head.rare ? config.rares.patienceMul : 1); head.pt = 0; state.tip('patience'); }
    head.pt += dt;
    if (head.pt >= head.pmax) {
      q.shift();
      head.state = 'leaving'; head.angry = true; cr.gone = head;
      addRep(state, -PT.loss);
      state.emit('customerLost', { crowd: cr.i });
      return;
    }
  }
  if (ready && tray.stock > 0) {
    cr.waitT = 0;
    if (cr.serveT >= config.serveTime) {
      cr.serveT = 0;
      tray.stock--;
      head.left--;   // um peixe por atendimento; só sai (e paga) ao completar o pedido
      state.emit('fishServed', { crowd: cr.i, stock: tray.stock });
      if (head.left <= 0) {
        q.shift();
        head.state = 'leaving';
        // pedido de N peixes paga preço*N*bônus; VIP (pede 3) paga preço*mult (x5) no lugar
        const fast = head.pmax !== undefined && head.pt <= head.pmax * PT.fastFrac;
        // regras de país: copo de caldo no pedido de 2 ou mais; bônus por servir depressa
        const extra = (head.order >= 2 ? 1 + config.combo : 1) * (fast ? 1 + config.fastBonus : 1);
        const amount = Math.round(config.salePrice * state.levelMul * priceMul(state) * albumMul() * saleMul() * saleBonus() * extra * (head.vip ? config.vip.mult : head.order * config.orders.bonus[head.order - 1]));
        if (head.pmax !== undefined) addRep(state, fast ? PT.gainFast : PT.gainOk);
        state.emit('sale', { amount, crowd: cr.i, pos: { x: head.x, y: 1.2, z: head.z }, vip: head.vip });
        if (head.rare) collect(state, head.rare);
      }
    }
  } else if (ready) cr.waitT += dt;
  else cr.waitT = 0;
  if (cr.waitT > config.alertTime) { if (!cr.buzzed && buzzCd <= 0) { cr.buzzed = true; buzzCd = 4; state.emit('trayEmpty', { crowd: cr.i }); } }
  else cr.buzzed = false;
  tray.alert += ((cr.waitT > config.alertTime ? 1 : 0) - tray.alert) * Math.min(1, dt * 8);
}

export function update(dt, ctx) {
  const { state } = ctx;
  time += dt;
  buzzCd = Math.max(0, buzzCd - dt);
  if (!ctx.modal) album.wait -= dt;
  for (const cr of crowds) updateCrowd(cr, dt, state);

  // movimento: a fila anda em onda; quem foi atendido sai andando pelo caminho `exit` até o portão
  const Q = config.queue;
  for (let i = customers.length - 1; i >= 0; i--) {
    const c = customers[i];
    if (c.state === 'queue') {
      queueMove(c, dt);
      if (!c.moving) {   // parado: vira o rosto para a bandeja
        const T = c.cr.cfg.tray, want = Math.atan2(T.x - c.x, T.z - c.z);
        c.ry += Math.atan2(Math.sin(want - c.ry), Math.cos(want - c.ry)) * Math.min(1, dt * 6);
      }
    } else {
      const E = c.cr.cfg.exit, w = E[c.leg];
      if (step(c, w.x + c.jx, w.z + c.jz, Q.exitSpeed, dt) && ++c.leg >= E.length) { if (c.rare) scene.remove(c.mesh, c.star); customers.splice(i, 1); colorsDirty = true; }
      else c.moving = true;
    }
    if (c.moving) c.walk += dt * Q.stepFreq;
  }

  // render instanciado
  const n = customers.length;
  let nf = 0, nc = 0;
  for (let i = 0; i < n; i++) {
    const c = customers[i];
    const hop = c.moving ? Math.abs(Math.sin(c.walk)) * Q.hop : 0;
    const roll = c.moving ? Math.sin(c.walk) * Q.roll : Math.sin(time * Q.swayFreq + c.phase) * Q.sway;
    const sc = (c.vip ? config.vip.scale : 1) * config.scale.customer;
    const served = c.state === 'leaving' && !c.angry;   // sai segurando a comida
    crowd.set(i, c.x, c.z, hop, c.ry, c.rare ? config.rares.scale * config.scale.customer : sc, roll, !!c.rare, served);
    if (c.rare) {
      c.mesh.userData.carry = served;
      c.mesh.position.set(c.x, hop, c.z); c.mesh.rotation.set(0, c.ry, roll, 'YXZ'); c.mesh.scale.setScalar(config.rares.scale * config.scale.customer);
      c.star.position.set(c.x + 0.55, 1.75 + Math.sin(time * 4) * 0.08, c.z);
    }
    if (colorsDirty) crowd.setVariant(i, c.variant, c.cr.cfg.palette, c.vip ? config.vip : null);
    if (served) {
      fp.set(c.x + Math.sin(c.ry) * Q.fishFwd * sc, Q.fishY * sc + hop, c.z + Math.cos(c.ry) * Q.fishFwd * sc);
      fq.setFromAxisAngle(UP, c.ry);
      carried.setMatrixAt(nf++, fm.compose(fp, fq, fs.setScalar(Q.fishScale * sc)));
      if (cups && c.order >= 2) {   // o copo vai ao lado da comida
        fp.x += Math.cos(c.ry) * 0.34 * sc; fp.z -= Math.sin(c.ry) * 0.34 * sc;
        cups.setMatrixAt(nc++, fm.compose(fp, fq, fs.setScalar(sc)));
      }
    }
  }
  carried.count = nf; carried.instanceMatrix.needsUpdate = true;
  if (cups) { cups.count = nc; cups.instanceMatrix.needsUpdate = true; }
  colorsDirty = false;
  crowd.setCount(n);

  // balões de peixe nos primeiros da fila e emojis de impaciência
  for (const cr of crowds) {
    cr.bubbles.forEach((b, k) => {
      const c = cr.queue[k];
      b.visible = !!c;
      if (c) {
        b.material = bubbleMaterial(c.vip ? 'vip' + c.left : c.left > 1 ? 'fish' + c.left : 'fish');   // peixe + "xN" restante
        b.position.set(c.x, (c.rare ? 2.35 : c.vip ? 2.1 : 1.95) + Math.sin(time * 3 + k) * 0.05, c.z);
      }
    });
    const h = cr.queue[0], showBar = !!h && h.pmax !== undefined;
    cr.bar.sprite.visible = showBar;
    if (showBar) { cr.bar.set(1 - h.pt / h.pmax); cr.bar.sprite.position.set(h.x, (h.rare ? 3 : h.vip ? 2.75 : 2.6), h.z); }
    const g = cr.gone && customers.includes(cr.gone) ? cr.gone : null;
    cr.angry.visible = !!g;
    if (g) cr.angry.position.set(g.x, 2.2 + Math.sin(time * 9) * 0.08, g.z); else cr.gone = null;
    const impatient = cr.waitT > config.impatientTime;
    cr.emojis.forEach((e, k) => {
      const idx = config.emojiSlots[k], c = cr.queue[idx];
      e.visible = impatient && !!c;
      if (e.visible) e.position.set(c.x, (idx < config.bubbleCount ? 2.75 : 1.95) + Math.sin(time * 5 + k) * 0.08, c.z);
    });
  }
}
