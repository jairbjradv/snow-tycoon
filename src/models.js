// TODA criação de malha/modelo fica aqui (fábricas com geometrias/materiais compartilhados).
// Os sistemas só chamam estas funções; o visual pode ser reescrito sem tocar na lógica.
// Tema "Bichos do gelo": formas arredondadas, cores por vértice, materiais foscos. Poucas draw calls (geometrias fundidas).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { config } from './config.js';
import { look } from './village.js';

const T = config.theme;
// país do destino atual (null nas vilas de gelo). A troca de destino recarrega a página, então vale para a sessão.
const PAIS = look().country ? look().id : null;
const FISH_RAW = PAIS ? look().food.raw : null;   // [dorso, meio, barriga, cauda] do peixe local

// ---------- helpers ----------
const matCache = new Map();
function std(color, rough = 0.8, extra = {}) {
  const key = color + '|' + rough + '|' + JSON.stringify(extra);
  if (!matCache.has(key)) matCache.set(key, new THREE.MeshStandardMaterial({ color, roughness: rough, ...extra }));
  return matCache.get(key);
}
/** material branco que usa as cores de vértice (cores "assadas" na geometria) */
const vstd = (rough = 0.8, extra = {}) => std(0xffffff, rough, { vertexColors: true, ...extra });
function mesh(geo, mat, x = 0, y = 0, z = 0, shadow = false) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = shadow;
  return m;
}
function canvas(w, h = w) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}
function canvasTex(cv, opts = {}) {
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  Object.assign(t, opts);
  return t;
}
const texCache = new Map();
function cachedTex(key, make) {
  if (!texCache.has(key)) texCache.set(key, make());
  return texCache.get(key);
}
let seedV = 11;
const rnd = () => (seedV = (seedV * 16807) % 2147483647) / 2147483647;

const _c = new THREE.Color(), _k = new THREE.Color();
// relógio das animações de vértice e instante da última comemoração (compartilhados por todos os materiais)
const CLOCK = { value: 0 }, CHEER = { value: -99 };
const tickClock = () => (CLOCK.value = performance.now() / 1000);
/** todos os bichos comemoram por um instante (compra, nível, raro no álbum) */
export function celebrate() { CHEER.value = tickClock(); }
/** Transforma (escala→rotação→translação) e pinta a geometria (cor fixa ou função (x,y,z,Color)). Sempre devolve não-indexada. */
function bake(geo, color, o = {}) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  if (o.sx !== undefined || o.sy !== undefined || o.sz !== undefined) g.scale(o.sx ?? 1, o.sy ?? 1, o.sz ?? 1);
  if (o.rx) g.rotateX(o.rx);
  if (o.ry) g.rotateY(o.ry);
  if (o.rz) g.rotateZ(o.rz);
  if (o.x || o.y || o.z) g.translate(o.x || 0, o.y || 0, o.z || 0);
  const pos = g.attributes.position, n = pos.count, col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    if (typeof color === 'function') color(pos.getX(i), pos.getY(i), pos.getZ(i), _c); else _c.set(color);
    col[i * 3] = _c.r; col[i * 3 + 1] = _c.g; col[i * 3 + 2] = _c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}
const merge = list => mergeGeometries(list, false);
const clamp01 = v => Math.max(0, Math.min(1, v));
// atalhos de formas
// peça miúda não precisa de muitas faces (no celular ela tem poucos pixels): o teto de segmentos cresce com o tamanho
const size = (r, o = {}) => r * Math.max(o.sx ?? 1, o.sy ?? 1, o.sz ?? 1);
const lod = R => (R < 0.06 ? [6, 4] : R < 0.1 ? [7, 5] : R < 0.15 ? [8, 6] : R < 0.24 ? [9, 7] : R < 0.4 ? [10, 8] : [64, 64]);
const ball = (r, c, o, ws = 10, hs = 8) => { const [w, h] = lod(size(r, o)); return bake(new THREE.SphereGeometry(r, Math.min(ws, w), Math.min(hs, h)), c, o); };
const dome = (r, c, o, ws = 12, hs = 5) => { const [w, h] = lod(size(r, o)); return bake(new THREE.SphereGeometry(r, Math.min(ws, w + 1), Math.min(hs, h - 2), 0, Math.PI * 2, 0, Math.PI / 2), c, o); };
const cyl = (rt, rb, h, c, o, seg = 10) => { const R = Math.max(rt, rb); return bake(new THREE.CylinderGeometry(rt, rb, h, Math.min(seg, R < 0.07 ? 6 : R < 0.13 ? 8 : seg)), c, o); };
const cone = (r, h, c, o, seg = 8) => bake(new THREE.ConeGeometry(r, h, Math.min(seg, r < 0.07 ? 5 : r < 0.13 ? 6 : seg)), c, o);
const capsule = (r, l, c, o, cs = 3, rs = 8) => bake(new THREE.CapsuleGeometry(r, l, Math.min(cs, r < 0.1 ? 2 : cs), Math.min(rs, r < 0.05 ? 5 : r < 0.1 ? 6 : rs)), c, o);
const torus = (r, t, c, o, rs = 6, ts = 16) => bake(new THREE.TorusGeometry(r, t, Math.min(rs, t < 0.025 ? 3 : t < 0.05 ? 4 : rs), Math.min(ts, r < 0.1 ? 8 : r < 0.3 ? 12 : ts)), c, o);
/** caixa chanfrada: 44 triângulos no lugar dos 108 da caixa arredondada, com a mesma cara (normais por face, chanfro liso) */
function chamferBox(w, h, d, r) {
  const H = [w / 2, h / 2, d / 2], c = Math.min(r, H[0] * 0.9, H[1] * 0.9, H[2] * 0.9), pos = [], nor = [], idx = [];
  const sign = (k, a) => (k >> a & 1 ? 1 : -1);
  for (let k = 0; k < 8; k++) for (let a = 0; a < 3; a++) {   // vértice do canto k que pertence à face do eixo a
    for (let b = 0; b < 3; b++) { pos.push(sign(k, b) * (H[b] - (a === b ? 0 : c))); nor.push(a === b ? sign(k, b) : 0); }
  }
  const v = (k, a) => k * 3 + a;
  const tri = (i, j, l) => {   // vira o triângulo para fora (a caixa é convexa e centrada)
    const p = [i, j, l].map(n => pos.slice(n * 3, n * 3 + 3)), u = [0, 1, 2].map(n => p[1][n] - p[0][n]), t = [0, 1, 2].map(n => p[2][n] - p[0][n]);
    const out = (u[1] * t[2] - u[2] * t[1]) * (p[0][0] + p[1][0] + p[2][0]) + (u[2] * t[0] - u[0] * t[2]) * (p[0][1] + p[1][1] + p[2][1]) + (u[0] * t[1] - u[1] * t[0]) * (p[0][2] + p[1][2] + p[2][2]);
    idx.push(i, ...(out > 0 ? [j, l] : [l, j]));
  };
  const quad = (a, b, e, f) => { tri(a, b, e); tri(a, e, f); };
  for (let a = 0; a < 3; a++) {
    const p = (a + 1) % 3, q = (a + 2) % 3;
    for (let s = 0; s < 2; s++) { const k = s << a; quad(v(k, a), v(k | 1 << p, a), v(k | 1 << p | 1 << q, a), v(k | 1 << q, a)); }   // faces
    for (let s = 0; s < 4; s++) { const k = (s & 1) << p | (s >> 1) << q; quad(v(k, p), v(k | 1 << a, p), v(k | 1 << a, q), v(k, q)); }   // arestas
  }
  for (let k = 0; k < 8; k++) tri(v(k, 0), v(k, 1), v(k, 2));   // cantos
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(16 * 3), 2));
  g.setIndex(idx);
  return g;
}
const rbox = (w, h, d, c, o, r = 0.04) => bake(chamferBox(w, h, d, r), c, o);
const INK = '#1b2233';

// ---------- ícones 2D (canvas) ----------
const OUT = '#14264a';
function fishShape(g, cx, cy, s, raw) {
  cx -= s * 0.18;
  const P = raw
    ? FISH_RAW ? { top: FISH_RAW[0], mid: FISH_RAW[1], bot: FISH_RAW[2], tail: FISH_RAW[3], fin: FISH_RAW[0], stripe: null }
      : { top: '#3f8ea8', mid: '#b5e2e4', bot: '#f0fbfb', tail: '#4aa3b8', fin: '#39869f', stripe: null }
    : { top: '#d9552a', mid: '#ff9440', bot: '#ffcd74', tail: '#e9682a', fin: '#c4461a', stripe: '#a83a12' };
  g.save(); g.lineJoin = 'round'; g.lineWidth = s * 0.08; g.strokeStyle = OUT;
  const P2 = (x, y) => [cx + s * x, cy + s * y];
  const path = pts => { g.beginPath(); g.moveTo(...P2(...pts[0])); for (const p of pts.slice(1)) if (p.length === 4) g.quadraticCurveTo(...P2(p[0], p[1]), ...P2(p[2], p[3])); else g.lineTo(...P2(...p)); g.closePath(); };
  const paint = c => { g.fillStyle = c; g.fill(); g.stroke(); };
  // cauda em V, nadadeiras de cima e de baixo (atrás do corpo)
  path([[0.4, -0.08], [1.04, -0.48], [0.9, -0.14, 0.78, 0], [0.9, 0.14, 1.04, 0.48], [0.4, 0.08]]); paint(P.tail);
  path([[-0.18, -0.3], [0.08, -0.72, 0.34, -0.22]]); paint(P.fin);
  path([[-0.02, 0.28], [0.12, 0.62, 0.32, 0.2]]); paint(P.fin);
  // corpo afilado: focinho à esquerda, cintura fina antes da cauda
  const body = () => path([[-0.72, 0.02], [-0.56, -0.38, -0.12, -0.4], [0.22, -0.4, 0.52, -0.08], [0.52, 0.08], [0.22, 0.4, -0.14, 0.39], [-0.56, 0.36, -0.72, 0.02]]);
  const gr = g.createLinearGradient(0, cy - s * 0.4, 0, cy + s * 0.4);
  gr.addColorStop(0, P.top); gr.addColorStop(0.45, P.mid); gr.addColorStop(0.72, P.bot); gr.addColorStop(1, P.bot);
  body(); g.fillStyle = gr; g.fill();
  if (P.stripe) {
    g.save(); g.clip(); g.strokeStyle = P.stripe; g.globalAlpha = 0.75; g.lineWidth = s * 0.09; g.lineCap = 'round';
    for (const o of [-0.06, 0.14, 0.34]) { g.beginPath(); g.moveTo(...P2(o + 0.1, -0.38)); g.lineTo(...P2(o - 0.08, 0.2)); g.stroke(); }
    g.restore();
  }
  body(); g.stroke();
  // brilho, guelra, nadadeira do lado, olho e boca
  g.fillStyle = 'rgba(255,255,255,.55)'; g.beginPath(); g.ellipse(...P2(0, -0.24), s * 0.26, s * 0.065, -0.04, 0, Math.PI * 2); g.fill();
  g.strokeStyle = 'rgba(20,38,74,.6)'; g.lineWidth = s * 0.055; g.lineCap = 'round'; g.beginPath(); g.arc(...P2(-0.45, 0), s * 0.27, -0.95, 0.95); g.stroke();
  g.strokeStyle = OUT; g.lineWidth = s * 0.05; path([[-0.12, 0.03], [0.16, -0.02, 0.18, 0.2], [0, 0.2, -0.12, 0.03]]); paint(P.fin);
  g.fillStyle = '#fff'; g.beginPath(); g.arc(...P2(-0.44, -0.08), s * 0.13, 0, Math.PI * 2); g.fill(); g.stroke();
  g.fillStyle = '#10202e'; g.beginPath(); g.arc(...P2(-0.46, -0.07), s * 0.075, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#fff'; g.beginPath(); g.arc(...P2(-0.43, -0.11), s * 0.028, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.moveTo(...P2(-0.7, 0.07)); g.quadraticCurveTo(...P2(-0.62, 0.13), ...P2(-0.54, 0.11)); g.stroke();
  g.restore();
}
const rawIcon = (g, cx, cy, s) => fishShape(g, cx, cy, s, true);

// ---- comidas dos países (ícones 2D) ----
const inked = (g, s, fill) => { g.fillStyle = fill; g.fill(); g.lineWidth = s * 0.09; g.strokeStyle = OUT; g.stroke(); };
const dot = (g, x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); };
function pastelShape(g, cx, cy, s) {
  g.save(); g.lineJoin = 'round';
  const b = cy + s * 0.42;
  g.beginPath(); g.arc(cx, b, s * 0.86, Math.PI, 0); g.closePath(); inked(g, s, '#f4b440');
  g.strokeStyle = '#c87a1c'; g.lineWidth = s * 0.08; g.setLineDash([s * 0.09, s * 0.1]); g.beginPath(); g.arc(cx, b, s * 0.68, Math.PI * 1.05, Math.PI * 1.95); g.stroke(); g.setLineDash([]);
  for (const [x, y, r] of [[-0.25, 0.02, 0.11], [0.28, 0.12, 0.09], [0.02, -0.18, 0.07]]) dot(g, cx + s * x, cy + s * y, s * r, '#dd8f24');
  dot(g, cx - s * 0.34, cy - s * 0.16, s * 0.08, '#ffe08a');
  g.restore();
}
function sushiShape(g, cx, cy, s) {
  g.save(); g.lineJoin = 'round';
  g.beginPath(); g.roundRect(cx - s * 0.72, cy - s * 0.02, s * 1.44, s * 0.6, s * 0.28); inked(g, s, '#fffaf0');
  g.beginPath(); g.moveTo(cx - s * 0.86, cy + s * 0.14); g.quadraticCurveTo(cx - s * 0.6, cy - s * 0.66, cx, cy - s * 0.58); g.quadraticCurveTo(cx + s * 0.68, cy - s * 0.52, cx + s * 0.86, cy + s * 0.14); g.quadraticCurveTo(cx, cy - s * 0.12, cx - s * 0.86, cy + s * 0.14); g.closePath(); inked(g, s, '#ff7a52');
  g.strokeStyle = '#ffd0bd'; g.lineWidth = s * 0.08; g.lineCap = 'round';
  for (const x of [-0.45, 0.35]) { g.beginPath(); g.moveTo(cx + s * (x + 0.14), cy - s * 0.44); g.lineTo(cx + s * (x - 0.08), cy - s * 0.12); g.stroke(); }
  g.fillStyle = '#163524'; g.fillRect(cx - s * 0.13, cy - s * 0.6, s * 0.26, s * 1.18);
  g.restore();
}
function pizzaShape(g, cx, cy, s) {
  g.save();
  g.beginPath(); g.arc(cx, cy, s * 0.74, 0, Math.PI * 2); inked(g, s, '#e6a24a');
  dot(g, cx, cy, s * 0.57, '#d8432a');
  for (const [x, y, r] of [[-0.24, -0.2, 0.2], [0.24, -0.14, 0.18], [0.02, 0.26, 0.22], [-0.3, 0.2, 0.12]]) dot(g, cx + s * x, cy + s * y, s * r, '#ffdc74');
  for (const [x, y] of [[0.06, -0.28], [-0.16, 0.06], [0.28, 0.14]]) { g.fillStyle = '#8fb8ea'; g.beginPath(); g.ellipse(cx + s * x, cy + s * y, s * 0.15, s * 0.07, 0.6, 0, Math.PI * 2); g.fill(); }
  for (const [x, y] of [[-0.06, -0.06], [0.2, 0.34], [-0.34, -0.02]]) dot(g, cx + s * x, cy + s * y, s * 0.085, '#2f8f4e');
  g.restore();
}
function tacoShape(g, cx, cy, s) {
  g.save(); g.lineJoin = 'round';
  for (const [x, y, r, c] of [[-0.52, -0.08, 0.22, '#5bb84a'], [0.5, -0.08, 0.22, '#5bb84a'], [-0.18, -0.24, 0.24, '#fff0e0'], [0.2, -0.26, 0.23, '#ff9a6a'], [0.02, -0.12, 0.2, '#5bb84a'], [-0.36, -0.2, 0.11, '#d9342a'], [0.38, -0.24, 0.11, '#d9342a'], [0.03, -0.38, 0.09, '#d9342a']]) dot(g, cx + s * x, cy + s * y, s * r, c);
  g.beginPath(); g.arc(cx, cy - s * 0.14, s * 0.84, 0, Math.PI); g.closePath(); inked(g, s, '#f6c552');
  for (const [x, y] of [[-0.36, 0.16], [0.1, 0.38], [0.4, 0.08], [-0.02, 0.08]]) dot(g, cx + s * x, cy + s * y, s * 0.065, '#cf8a26');
  g.restore();
}
/** copo de caldo de cana (Brasil) */
function cupShape(g, cx, cy, s) {
  g.save(); g.lineJoin = 'round'; g.lineCap = 'round';
  g.strokeStyle = '#e4475f'; g.lineWidth = s * 0.16; g.beginPath(); g.moveTo(cx + s * 0.05, cy - s * 0.2); g.lineTo(cx + s * 0.42, cy - s); g.stroke();
  g.beginPath(); g.moveTo(cx - s * 0.52, cy - s * 0.55); g.lineTo(cx + s * 0.52, cy - s * 0.55); g.lineTo(cx + s * 0.36, cy + s * 0.75); g.lineTo(cx - s * 0.36, cy + s * 0.75); g.closePath(); inked(g, s, '#c4e45a');
  g.fillStyle = '#f2ffd0'; g.fillRect(cx - s * 0.46, cy - s * 0.5, s * 0.92, s * 0.18);
  g.restore();
}
const FOOD_ICONS = { brasil: pastelShape, japao: sushiShape, italia: pizzaShape, mexico: tacoShape };
/** ícone da comida pronta do destino (peixe assado nas vilas de gelo) */
const cookedIcon = (g, cx, cy, s) => (PAIS ? FOOD_ICONS[PAIS](g, cx, cy, s) : fishShape(g, cx, cy, s, false));

const disc = (g, x, y, r, fill, line = OUT, lw = r * 0.16) => {
  g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fillStyle = fill; g.fill();
  if (line) { g.lineWidth = lw; g.strokeStyle = line; g.stroke(); }
};
/** Moeda do jogo: ouro com um floco de neve cunhado. */
function coinShape(g, cx, cy, r) {
  g.save(); g.lineCap = 'round';
  disc(g, cx, cy, r, T.coin.gold, T.coin.rim, r * 0.18);
  disc(g, cx, cy, r * 0.68, T.coin.gold, T.coin.shine, r * 0.1);
  g.strokeStyle = T.coin.rim; g.lineWidth = r * 0.14;
  for (let i = 0; i < 3; i++) {
    const a = i * Math.PI / 3 + Math.PI / 2, dx = Math.cos(a) * r * 0.44, dy = Math.sin(a) * r * 0.44;
    g.beginPath(); g.moveTo(cx - dx, cy - dy); g.lineTo(cx + dx, cy + dy); g.stroke();
  }
  g.restore();
}
let coinURL = null;
/** Ícone da moeda como data URL (HUD e textos flutuantes). */
export function coinIcon() {
  if (!coinURL) { const cv = canvas(64), g = cv.getContext('2d'); coinShape(g, 32, 32, 28); coinURL = cv.toDataURL(); }
  return coinURL;
}
function moneyIcon(g, cx, cy, s) { coinShape(g, cx - s * 0.42, cy + s * 0.28, s * 0.52); coinShape(g, cx + s * 0.42, cy + s * 0.2, s * 0.52); coinShape(g, cx, cy - s * 0.28, s * 0.6); }
function slab(g, x, y, w, h, c, line = OUT) {
  g.save(); g.lineWidth = Math.max(2, h * 0.14); g.strokeStyle = line; g.fillStyle = c;
  g.beginPath(); g.roundRect(x, y, w, h, h * 0.4); g.fill(); g.stroke();
  g.fillStyle = 'rgba(255,255,255,.4)'; g.beginPath(); g.roundRect(x + h * 0.25, y + h * 0.12, w - h * 0.5, h * 0.22, h * 0.1); g.fill();
  g.restore();
}
function stackIcon(g, cx, cy, s) {   // cesto de vime com peixes (mais carga)
  fishShape(g, cx - s * 0.25, cy - s * 0.42, s * 0.62, true);
  cookedIcon(g, cx + s * 0.3, cy - s * 0.2, s * 0.62);
  g.save(); g.lineJoin = 'round'; g.lineWidth = s * 0.09; g.strokeStyle = OUT;
  g.fillStyle = '#d8a15c'; g.beginPath(); g.moveTo(cx - s * 0.82, cy); g.lineTo(cx + s * 0.82, cy); g.lineTo(cx + s * 0.58, cy + s * 0.75); g.lineTo(cx - s * 0.58, cy + s * 0.75); g.closePath(); g.fill(); g.stroke();
  g.strokeStyle = '#8a5a2c'; g.lineWidth = s * 0.06;
  for (const o of [-0.4, 0, 0.4]) { g.beginPath(); g.moveTo(cx + s * o, cy + s * 0.08); g.lineTo(cx + s * o * 0.75, cy + s * 0.68); g.stroke(); }
  g.restore();
}
function chevronIcon(g, cx, cy, s) {   // raio (velocidade) com riscos de vento
  g.save(); g.lineJoin = 'round'; g.lineCap = 'round';
  g.strokeStyle = '#e8fbff'; g.lineWidth = s * 0.14;
  for (const [y, x0, x1] of [[-0.35, -0.95, -0.45], [0.05, -1.05, -0.4], [0.45, -0.85, -0.45]]) { g.beginPath(); g.moveTo(cx + s * x0, cy + s * y); g.lineTo(cx + s * x1, cy + s * y); g.stroke(); }
  g.beginPath();
  [[0.3, -0.85], [-0.25, 0.1], [0.15, 0.1], [-0.05, 0.85], [0.75, -0.2], [0.3, -0.2], [0.7, -0.85]].forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](cx + s * x, cy + s * y));
  g.closePath(); g.fillStyle = '#ffd04a'; g.fill(); g.lineWidth = s * 0.11; g.strokeStyle = OUT; g.stroke();
  g.restore();
}
function walrusFace(g, cx, cy, s) {
  g.save(); g.lineCap = 'round';
  disc(g, cx, cy, s * 0.72, T.walrus.hide);
  g.fillStyle = T.walrus.tusk; g.strokeStyle = OUT; g.lineWidth = s * 0.07;
  for (const k of [-1, 1]) { g.beginPath(); g.moveTo(cx + k * s * 0.1, cy + s * 0.35); g.lineTo(cx + k * s * 0.42, cy + s * 0.35); g.lineTo(cx + k * s * 0.24, cy + s * 0.98); g.closePath(); g.fill(); g.stroke(); }
  for (const k of [-1, 1]) disc(g, cx + k * s * 0.27, cy + s * 0.22, s * 0.32, T.walrus.muzzle, OUT, s * 0.07);
  disc(g, cx, cy + s * 0.02, s * 0.12, INK, null);
  for (const k of [-1, 1]) { disc(g, cx + k * s * 0.28, cy - s * 0.24, s * 0.09, INK, null); for (const d of [0.16, 0.3]) disc(g, cx + k * s * d, cy + s * (0.16 + d * 0.3), s * 0.028, '#6a4038', null); }
  g.restore();
}
function chefIcon(g, cx, cy, s) {
  walrusFace(g, cx, cy + s * 0.08, s);
  g.save(); g.lineWidth = s * 0.08; g.strokeStyle = OUT; g.fillStyle = T.walrus.cap;
  g.beginPath(); g.ellipse(cx, cy - s * 0.66, s * 0.56, s * 0.3, 0, 0, Math.PI * 2); g.fill(); g.stroke();
  g.fillStyle = '#fff'; g.beginPath(); g.roundRect(cx - s * 0.44, cy - s * 0.6, s * 0.88, s * 0.2, s * 0.08); g.fill(); g.stroke();
  g.restore();
}
function ovenIcon(g, cx, cy, s) {   // forno-iglu
  g.save(); g.lineJoin = 'round'; g.strokeStyle = OUT; g.lineWidth = s * 0.09;
  g.fillStyle = '#b9c4d4'; g.fillRect(cx + s * 0.32, cy - s * 0.85, s * 0.26, s * 0.5); g.strokeRect(cx + s * 0.32, cy - s * 0.85, s * 0.26, s * 0.5);
  g.fillStyle = '#dbe6f2'; g.beginPath(); g.arc(cx, cy + s * 0.5, s * 0.92, Math.PI, 0); g.closePath(); g.fill(); g.stroke();
  g.lineWidth = s * 0.05; g.strokeStyle = '#7d8ca6';
  for (const r of [0.66, 0.42]) { g.beginPath(); g.arc(cx, cy + s * 0.5, s * r, Math.PI, 0); g.stroke(); }
  g.lineWidth = s * 0.09; g.strokeStyle = OUT;
  g.fillStyle = '#ff7a2e'; g.beginPath(); g.arc(cx, cy + s * 0.5, s * 0.4, Math.PI, 0); g.closePath(); g.fill(); g.stroke();
  g.fillStyle = '#ffd45c'; g.beginPath(); g.arc(cx, cy + s * 0.5, s * 0.2, Math.PI, 0); g.fill();
  g.restore();
}
function beltIcon(g, cx, cy, s) {
  slab(g, cx - s * 0.95, cy - s * 0.3, s * 1.9, s * 0.56, '#2a86b8');
  for (const x of [-0.6, 0, 0.6]) disc(g, cx + s * x, cy + s * 0.44, s * 0.17, '#ff8a3d', OUT, s * 0.07);
  fishShape(g, cx + s * 0.05, cy - s * 0.56, s * 0.55, true);
  g.save(); g.strokeStyle = '#fff'; g.lineWidth = s * 0.11; g.lineCap = 'round'; g.lineJoin = 'round';
  for (const o of [-0.45, 0.05, 0.55]) { g.beginPath(); g.moveTo(cx + s * (o - 0.12), cy - s * 0.16); g.lineTo(cx + s * (o + 0.04), cy - s * 0.02); g.lineTo(cx + s * (o - 0.12), cy + s * 0.12); g.stroke(); }
  g.restore();
}
function animalHead(g, x, y, r, kind) {
  if (kind === 'bear') { for (const k of [-1, 1]) disc(g, x + k * r * 0.72, y - r * 0.72, r * 0.36, T.customer.bear); }
  const fill = kind === 'bear' ? T.customer.bear : kind === 'seal' ? T.customer.seal : T.customer.penguin;
  disc(g, x, y, r, fill);
  if (kind === 'penguin') {
    for (const k of [-1, 1]) disc(g, x + k * r * 0.3, y, r * 0.42, T.customer.penguinBelly, null);
    g.fillStyle = T.penguin.beak; g.beginPath(); g.moveTo(x - r * 0.24, y + r * 0.22); g.lineTo(x + r * 0.24, y + r * 0.22); g.lineTo(x, y + r * 0.6); g.fill();
  } else {
    disc(g, x, y + r * 0.34, r * 0.42, kind === 'seal' ? T.customer.sealLight : T.customer.bearLight, null);
    disc(g, x, y + r * 0.2, r * 0.14, INK, null);
  }
  for (const k of [-1, 1]) disc(g, x + k * r * 0.32, y - r * 0.12, r * 0.11, INK, null);
}
function crowdIcon(g, cx, cy, s) {
  g.save();
  animalHead(g, cx - s * 0.6, cy - s * 0.15, s * 0.44, 'penguin');
  animalHead(g, cx + s * 0.6, cy - s * 0.15, s * 0.44, 'seal');
  animalHead(g, cx, cy + s * 0.22, s * 0.56, 'bear');
  g.restore();
}
function xIcon(g, cx, cy, s) {   // expandir: quatro setas para fora
  g.save(); g.translate(cx, cy); g.lineJoin = 'round';
  for (let i = 0; i < 4; i++) {
    g.save(); g.rotate(Math.PI / 4 + i * Math.PI / 2);
    g.beginPath();
    [[0.2, -0.13], [0.6, -0.13], [0.6, -0.36], [1.05, 0], [0.6, 0.36], [0.6, 0.13], [0.2, 0.13]].forEach(([x, y], k) => g[k ? 'lineTo' : 'moveTo'](s * x, s * y));
    g.closePath(); g.fillStyle = '#8ff0e4'; g.fill(); g.lineWidth = s * 0.09; g.strokeStyle = OUT; g.stroke(); g.restore();
  }
  disc(g, 0, 0, s * 0.2, '#fff');
  g.restore();
}
function rodIcon(g, cx, cy, s) {   // vara de pescar com peixe no anzol
  g.save(); g.lineCap = 'round'; g.lineJoin = 'round';
  for (const [col, lw] of [[OUT, s * 0.2], ['#ffb066', s * 0.11]]) { g.strokeStyle = col; g.lineWidth = lw; g.beginPath(); g.moveTo(cx - s * 0.8, cy + s * 0.7); g.quadraticCurveTo(cx - s * 0.2, cy - s * 0.5, cx + s * 0.5, cy - s * 0.8); g.stroke(); }
  g.strokeStyle = '#fff'; g.lineWidth = s * 0.05; g.beginPath(); g.moveTo(cx + s * 0.5, cy - s * 0.8); g.lineTo(cx + s * 0.5, cy + s * 0.05); g.stroke();
  g.restore();
  fishShape(g, cx + s * 0.45, cy + s * 0.32, s * 0.7, true);
}
function helperIcon(g, cx, cy, s) {   // lontra ajudante
  g.save();
  for (const k of [-1, 1]) disc(g, cx + k * s * 0.55, cy - s * 0.52, s * 0.2, T.otter.fur);
  disc(g, cx, cy, s * 0.72, T.otter.fur);
  g.fillStyle = T.otter.face; g.beginPath(); g.ellipse(cx, cy + s * 0.26, s * 0.52, s * 0.38, 0, 0, Math.PI * 2); g.fill();
  disc(g, cx, cy + s * 0.1, s * 0.13, INK, null);
  for (const k of [-1, 1]) disc(g, cx + k * s * 0.28, cy - s * 0.18, s * 0.09, INK, null);
  g.strokeStyle = INK; g.lineWidth = s * 0.04; g.lineCap = 'round';
  for (const k of [-1, 1]) for (const d of [0.22, 0.38]) { g.beginPath(); g.moveTo(cx + k * s * 0.22, cy + s * d); g.lineTo(cx + k * s * 0.75, cy + s * (d - 0.04)); g.stroke(); }
  g.restore();
  fishShape(g, cx + s * 0.55, cy + s * 0.65, s * 0.5, true);
}
function registerIcon(g, cx, cy, s) {   // caixa registradora de gelo
  g.save(); g.lineJoin = 'round'; g.strokeStyle = OUT; g.lineWidth = s * 0.09;
  slab(g, cx - s * 0.9, cy + s * 0.05, s * 1.8, s * 0.7, '#8fd8ea');
  g.fillStyle = '#2a86b8'; g.beginPath(); g.moveTo(cx - s * 0.72, cy + s * 0.05); g.lineTo(cx - s * 0.5, cy - s * 0.42); g.lineTo(cx + s * 0.5, cy - s * 0.42); g.lineTo(cx + s * 0.72, cy + s * 0.05); g.closePath(); g.fill(); g.stroke();
  g.fillStyle = '#fff'; g.beginPath(); g.roundRect(cx - s * 0.45, cy - s * 0.95, s * 0.9, s * 0.4, s * 0.08); g.fill(); g.stroke();
  for (const x of [-0.3, 0, 0.3]) disc(g, cx + s * x, cy - s * 0.18, s * 0.09, '#fff6e6', null);
  coinShape(g, cx, cy + s * 0.4, s * 0.24);
  g.restore();
}
/** ladrilho do fogo nos países: tacho (Brasil), faca (Japão), forno de tijolo (Itália), chapa (México) */
function localStationIcon(g, cx, cy, s) {
  g.save(); g.lineJoin = 'round'; g.lineCap = 'round'; g.strokeStyle = OUT; g.lineWidth = s * 0.09;
  const flame = y => { for (const [x, h, c] of [[-0.3, 0.42, '#ff7a2e'], [0.3, 0.42, '#ff7a2e'], [0, 0.55, '#ffd45c']]) { g.beginPath(); g.moveTo(cx + s * (x - 0.17), cy + s * y); g.quadraticCurveTo(cx + s * x, cy + s * (y - h * 2), cx + s * (x + 0.17), cy + s * y); g.closePath(); g.fillStyle = c; g.fill(); } };
  if (PAIS === 'japao') {
    g.beginPath(); g.roundRect(cx - s * 0.95, cy + s * 0.2, s * 1.9, s * 0.45, s * 0.12); inked(g, s, '#e8bd7c');
    g.beginPath(); g.moveTo(cx - s * 0.75, cy - s * 0.05); g.quadraticCurveTo(cx - s * 0.2, cy - s * 0.62, cx + s * 0.35, cy - s * 0.5); g.lineTo(cx + s * 0.35, cy - s * 0.05); g.closePath(); inked(g, s, '#e8eef6');
    g.beginPath(); g.roundRect(cx + s * 0.34, cy - s * 0.42, s * 0.6, s * 0.3, s * 0.1); inked(g, s, '#5a3a2a');
  } else if (PAIS === 'italia') {
    g.beginPath(); g.rect(cx + s * 0.3, cy - s * 0.9, s * 0.26, s * 0.5); inked(g, s, '#d9ccaa');
    g.beginPath(); g.arc(cx, cy + s * 0.55, s * 0.92, Math.PI, 0); g.closePath(); inked(g, s, '#c96a45');
    g.beginPath(); g.arc(cx, cy + s * 0.55, s * 0.46, Math.PI, 0); g.closePath(); inked(g, s, '#3a1c12');
    flame(0.52);
  } else {
    flame(0.8);
    if (PAIS === 'brasil') { g.beginPath(); g.arc(cx, cy - s * 0.12, s * 0.8, 0, Math.PI); g.closePath(); inked(g, s, '#3d4458'); g.beginPath(); g.ellipse(cx, cy - s * 0.12, s * 0.8, s * 0.22, 0, 0, Math.PI * 2); inked(g, s, '#f0a92c'); pastelShape(g, cx + s * 0.05, cy - s * 0.5, s * 0.5); }
    else { g.beginPath(); g.ellipse(cx, cy + s * 0.1, s * 0.92, s * 0.34, 0, 0, Math.PI * 2); inked(g, s, '#454b5e'); tacoShape(g, cx, cy - s * 0.28, s * 0.62); }
  }
  g.restore();
}
const ICONS = { register: registerIcon, raw: rawIcon, cooked: cookedIcon, money: moneyIcon, stack: stackIcon, chevron: chevronIcon, chef: chefIcon, oven: PAIS ? localStationIcon : ovenIcon, belt: beltIcon, crowd: crowdIcon, x: xIcon, rod: rodIcon, helper: helperIcon };

const stamps = new Map();
/** carimbo do passaporte (dataURL), desenho nosso: a comida do país, o peixe da Geleira, a estrela da Aurora, a fonte das Águas. */
export function stampIcon(id, lit = true) {
  const key = id + lit;
  if (!stamps.has(key)) {
    const cv = canvas(128), g = cv.getContext('2d');
    if (!lit) g.filter = 'brightness(0) opacity(.3)';   // silhueta
    const bg = { geleira: '#bfe6f4', brasil: '#8fe09a', japao: '#ffc2d2', italia: '#ffd9a8', mexico: '#9fe6dc', aurora: '#2a356e', termas: '#ffd0b0' }[id];
    disc(g, 64, 64, 58, bg, OUT, 6);
    g.strokeStyle = 'rgba(20,38,74,.45)'; g.lineWidth = 3; g.setLineDash([7, 7]); g.beginPath(); g.arc(64, 64, 49, 0, Math.PI * 2); g.stroke(); g.setLineDash([]);
    if (FOOD_ICONS[id]) FOOD_ICONS[id](g, 64, 66, 40);
    else if (id === 'aurora') starShape(g, 64, 66, 34);
    else if (id === 'termas') {
      g.fillStyle = '#4fc3c8'; g.strokeStyle = OUT; g.lineWidth = 5; g.beginPath(); g.ellipse(64, 86, 34, 14, 0, 0, Math.PI * 2); g.fill(); g.stroke();
      g.strokeStyle = '#c4461a'; g.lineCap = 'round'; for (const x of [46, 64, 82]) { g.beginPath(); g.moveTo(x, 68); g.bezierCurveTo(x - 12, 56, x + 12, 46, x, 32); g.stroke(); }
    } else fishShape(g, 70, 66, 40, false);
    stamps.set(key, cv.toDataURL());
  }
  return stamps.get(key);
}

// ---------- peixes ----------
// deitado de lado (perfil para cima): dorso em +x, barriga em -x, cabeça em +z, cauda em -z, ~1.1 de comprimento.
// perfil do corpo: [z, borda do dorso, borda da barriga, meia espessura]
const FISH_PROF = [[0.52, 0, 0, 0], [0.46, 0.085, -0.07, 0.055], [0.36, 0.155, -0.13, 0.09], [0.22, 0.205, -0.18, 0.11], [0.05, 0.215, -0.195, 0.112],
  [-0.11, 0.175, -0.165, 0.095], [-0.23, 0.1, -0.1, 0.062], [-0.33, 0.055, -0.055, 0.036], [-0.38, 0.045, -0.045, 0]];
/** altura da superfície de cima do peixe no ponto (u = -1 barriga .. 1 dorso, z) */
function fishTop(u, z) {
  let i = 1;
  while (i < FISH_PROF.length - 1 && z < FISH_PROF[i][0]) i++;
  const a = FISH_PROF[i - 1], b = FISH_PROF[i], k = clamp01((a[0] - z) / (a[0] - b[0])), L = j => a[j] + (b[j] - a[j]) * k;
  return [u >= 0 ? u * L(1) : -u * L(2), L(3) * Math.sqrt(Math.max(0, 1 - u * u)), z];
}
function fishBody(seg = 10) {
  const pos = [], idx = [];
  for (const [z, top, bot, t] of FISH_PROF) for (let j = 0; j <= seg; j++) {
    const a = j / seg * Math.PI * 2, c = Math.cos(a);
    pos.push(c >= 0 ? c * top : -c * bot, Math.sin(a) * t, z);
  }
  for (let i = 0; i < FISH_PROF.length - 1; i++) for (let j = 0; j < seg; j++) {
    const a = i * (seg + 1) + j, b = a + seg + 1;
    idx.push(a, b, a + 1, a + 1, b, b + 1);
  }
  return plain(pos, idx);
}
/** faixa fina assentada no lombo (guelra e marcas da grelha): zOf(u) para u entre u0 e u1 */
function fishMark(zOf, u0, u1, w, n = 5) {
  const pos = [], idx = [];
  for (let i = 0; i <= n; i++) {
    const u = u0 + (u1 - u0) * i / n, half = w / 2 * (0.35 + 0.65 * Math.sin(Math.PI * (i + 0.5) / (n + 1)));
    for (const dz of [half, -half]) { const [x, y, z] = fishTop(u, zOf(u) + dz); pos.push(x, y + 0.006, z); }
  }
  for (let i = 0; i < n; i++) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  return plain(pos, idx);
}
/** geometria indexada com normais lisas e uv zerado (para fundir com as formas do three) */
function plain(pos, idx) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
/** nadadeira chapada a partir de pontos [x, z]; pontos com 4 números são curvas [cx, cz, x, z] */
function fin(pts, color, depth = 0.03, y = 0) {
  const sh = new THREE.Shape();
  sh.moveTo(pts[0][0], -pts[0][1]);
  for (const p of pts.slice(1)) if (p.length === 4) sh.quadraticCurveTo(p[0], -p[1], p[2], -p[3]); else sh.lineTo(p[0], -p[1]);
  return bake(new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: false, curveSegments: 2 }), color, { rx: -Math.PI / 2, y: y - depth / 2 });
}
/** `longe` = versão do tanque: são 90, pequenos e debaixo d'água — só corpo, cauda, dorsal e olho */
function buildFish(raw, longe = false) {
  const [top, mid, belly, tail] = raw ? FISH_RAW ?? ['#2f7f9e', '#9fd6dc', '#f4fcfa', '#3f9ab3'] : ['#b54a12', '#f5962f', '#ffd27a', '#d9641f'];
  const col = (x, y, z, c) => {
    const u = x >= 0 ? clamp01(x / 0.2) : -clamp01(-x / 0.18);
    c.set(mid);
    if (u > 0.15) c.lerp(_k.set(top), clamp01((u - 0.15) * 1.6)); else if (u < -0.1) c.lerp(_k.set(belly), clamp01((-u - 0.1) * 1.7));
    if (raw && PAIS === 'brasil' && u > -0.4 && Math.sin(z * 17) > 0.72) c.lerp(_k.set('#1d3018'), 0.7);   // listras do tucunaré
    if (z < -0.26) c.lerp(_k.set(tail), 0.7);
  };
  const finCol = raw ? tail : '#c25616';
  const parts = [
    bake(fishBody(longe ? 7 : 8), col),
    fin([[0.04, -0.33], [0.23, -0.62], [0.09, -0.57, 0, -0.5], [-0.09, -0.57, -0.23, -0.62], [-0.04, -0.33]], finCol, 0.04),   // cauda em V
    fin([[0.17, 0.2], [0.34, 0.06, 0.29, -0.12], [0.11, -0.19]], finCol),                                                     // nadadeira dorsal
    fin([[-0.17, 0.05], [-0.29, -0.06, -0.23, -0.15], [-0.11, -0.18]], finCol),                                               // nadadeira da barriga
    bake(fishMark(u => 0.21 + 0.07 * u * u, -0.85, 0.85, 0.028), raw ? top : '#7a2a06'),                                      // guelra
    ball(0.055, raw ? '#ffffff' : '#fff0cf', { sy: 0.5, x: 0.045, y: 0.082, z: 0.355 }, 8, 5),                                // olho
    ball(0.033, '#10202e', { sy: 0.55, x: 0.047, y: 0.103, z: 0.362 }, 7, 4),
    bake(new THREE.OctahedronGeometry(0.012), '#ffffff', { x: 0.063, y: 0.122, z: 0.375 }),
    bake(new THREE.OctahedronGeometry(0.02), '#27394a', { sz: 1.6, x: -0.035, y: 0.028, z: 0.48 }),                           // boca
  ];
  if (longe) parts.splice(3);   // corpo, cauda e dorsal
  if (longe) parts.push(ball(0.055, '#ffffff', { sy: 0.5, x: 0.045, y: 0.082, z: 0.355 }, 5, 3), ball(0.033, '#10202e', { sy: 0.55, x: 0.047, y: 0.103, z: 0.362 }, 5, 3));
  else if (raw) parts.push(ball(0.05, finCol, { sx: 0.75, sy: 0.3, sz: 1.7, ry: 0.6, x: -0.04, y: 0.108, z: 0.11 }, 6, 4));      // nadadeira do lado
  else for (const z0 of [0.11, -0.03, -0.17]) parts.push(bake(fishMark(u => z0 + 0.075 * u, -0.8, 0.8, 0.045), '#6e2408'));   // marcas da grelha
  return merge(parts);
}

// ---- comidas dos países (3D): deitadas como o peixe, ~0,95 de comprimento (z), ~0,5 de largura ----
const FOOD_GEOS = {
  brasil() {   // pastel: meia-lua dourada com a borda amassada
    const sh = new THREE.Shape();
    sh.moveTo(-0.47, 0); sh.absarc(0, 0, 0.47, Math.PI, 0, true); sh.lineTo(-0.47, 0);
    const body = new THREE.ExtrudeGeometry(sh, { depth: 0.07, bevelThickness: 0.05, bevelSize: 0.04, bevelSegments: 2, curveSegments: 9 });
    const parts = [bake(body, (x, y, z, c) => { c.set('#f2ac36'); if (Math.sin(x * 26) * Math.sin(z * 19) > 0.3) c.lerp(_k.set('#cf7a18'), 0.75); }, { rx: -Math.PI / 2, ry: Math.PI / 2, x: 0.23, y: -0.035 })];
    for (let k = 0; k < 9; k++) { const a = Math.PI * (k + 0.5) / 9; parts.push(bake(new THREE.OctahedronGeometry(0.058, 0), '#ffd06a', { sy: 0.75, x: 0.23 - Math.sin(a) * 0.45, z: -Math.cos(a) * 0.45 })); }
    return parts;
  },
  japao() {   // tábua com dois niguiris
    const parts = [bake(new THREE.BoxGeometry(0.62, 0.05, 1.0), '#a86f3c', { y: -0.09 })];   // caixas simples: são mais de 100 na cena
    for (const z of [-0.23, 0.21]) {
      parts.push(ball(0.2, '#fffaf0', { sx: 1.2, sy: 0.55, sz: 0.8, y: -0.005, z }, 8, 6), rbox(0.54, 0.08, 0.27, '#ff6f45', { y: 0.11, z }, 0.035));
      for (const x of [-0.14, 0.14]) parts.push(bake(new THREE.BoxGeometry(0.035, 0.02, 0.27), '#ffd6c4', { ry: 0.45, x, y: 0.155, z }));
    }
    parts.push(bake(new THREE.BoxGeometry(0.1, 0.23, 0.29), '#163524', { y: 0.052, z: 0.21 }), ball(0.07, '#7ec850', { sy: 0.7, x: 0.18, y: -0.03, z: 0.43 }, 6, 4));
    return parts;
  },
  italia() {   // pizza de peixe
    const parts = [cyl(0.47, 0.45, 0.07, '#e9b263', {}, 16), torus(0.43, 0.06, '#c97f2c', { rx: Math.PI / 2, y: 0.04 }, 4, 14), cyl(0.39, 0.39, 0.02, '#d8432a', { y: 0.042 }, 14)];
    for (const [x, z, r] of [[-0.16, -0.14, 0.14], [0.17, -0.08, 0.13], [0.01, 0.2, 0.15], [-0.22, 0.14, 0.09], [0.16, -0.27, 0.08]]) parts.push(ball(r, '#ffdc74', { sy: 0.16, x, y: 0.055, z }, 7, 3));
    for (const [x, z, a] of [[0.05, -0.2, 0.5], [-0.11, 0.03, -0.7], [0.19, 0.1, 1.2], [-0.03, 0.29, 0.2]]) parts.push(bake(new THREE.BoxGeometry(0.16, 0.035, 0.07), '#8fb8ea', { ry: a, x, y: 0.085, z }));
    for (const [x, z] of [[-0.04, -0.06], [0.14, 0.25], [-0.25, -0.02]]) parts.push(ball(0.065, '#2f8f4e', { sy: 0.35, x, y: 0.092, z }, 5, 3));
    return parts;
  },
  mexico() {   // taco: tortilha dobrada com o recheio para cima
    const shell = new THREE.CylinderGeometry(0.29, 0.29, 0.92, 12, 4, true, -Math.PI / 2, Math.PI);
    const parts = [bake(shell, (x, y, z, c) => { c.set('#f6c552'); if (Math.sin(x * 31) * Math.sin(z * 23) > 0.45) c.lerp(_k.set('#c98620'), 0.75); }, { rx: Math.PI / 2, y: 0.13 })];
    for (let i = 0; i < 7; i++) parts.push(bake(new THREE.IcosahedronGeometry(0.11, 0), i % 2 ? '#5bb84a' : '#3f9a3a', { sy: 0.7, ry: i, x: (i % 2 ? -1 : 1) * 0.13, y: 0.03, z: -0.36 + i * 0.12 }));
    for (let i = 0; i < 4; i++) parts.push(bake(new THREE.BoxGeometry(0.19, 0.1, 0.15), i % 2 ? '#fff0e0' : '#ff9a6a', { ry: i * 0.8, y: 0.08, z: -0.27 + i * 0.18 }));
    for (let i = 0; i < 6; i++) parts.push(bake(new THREE.BoxGeometry(0.06, 0.05, 0.06), '#d9342a', { ry: i, x: (i % 2 ? 1 : -1) * 0.08, y: 0.14, z: -0.32 + i * 0.13 }));
    return parts;
  },
};
const rawFishGeo = buildFish(true), tankFishGeo = buildFish(true, true), cookedFishGeo = PAIS ? merge(FOOD_GEOS[PAIS]()) : buildFish(false);
const fishExtra = { side: THREE.DoubleSide, metalness: 0.12 };
const rawFishMat = vstd(0.4, { ...fishExtra, emissive: 0x10262a, emissiveIntensity: 0.6 });
const cookedFishMat = vstd(0.55, { ...fishExtra, emissive: PAIS ? 0x241808 : 0x3a1505, emissiveIntensity: 0.5 });
// peixes vivos do buraco: mesma cara, com o rabo abanando no vértice (cada um no seu tempo)
const liveFishMat = rawFishMat.clone();
liveFishMat.onBeforeCompile = sh => {
  sh.uniforms.uTime = CLOCK;
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\n  transformed.x += sin(uTime * 9.0 + float(gl_InstanceID) * 2.4 + position.z * 6.0) * 0.11 * smoothstep(0.15, -0.6, position.z);');
};
/** InstancedMesh do que o jogador carrega: 'raw' | 'cooked' | 'money' | 'wood' (1 draw por tipo). */
export function makeStackInstances(kind, max) {
  const im = config.crops.kinds[kind] ? new THREE.InstancedMesh(getBundleGeo(kind), cropMat(), max) : kind === 'money' ? makeBillInstances(max) : kind === 'wood' ? new THREE.InstancedMesh(getLogGeo(), vstd(0.9), max) : makeFishInstances(kind, max);
  im.count = 0; im.frustumCulled = false;
  return im;
}

/** Peixe cru (Mesh, azul-petróleo prateado). Comprimento ao longo de z. */
export function makeRawFish() { const m = new THREE.Mesh(rawFishGeo, rawFishMat); m.userData.kind = 'raw'; return m; }
/** Peixe cozido (Mesh, laranja listrado). */
export function makeCookedFish() { const m = new THREE.Mesh(cookedFishGeo, cookedFishMat); m.userData.kind = 'cooked'; return m; }
/** Peixe dourado (golden.js): o peixe cru repintado em ouro, com brilho próprio (olhos continuam escuros). */
let goldenGeo = null, goldenMat = null;
export function makeGoldenFish() {
  if (!goldenGeo) {
    goldenGeo = rawFishGeo.clone();
    const c = goldenGeo.attributes.color, a = new THREE.Color('#c07800'), b = new THREE.Color('#fff06a'), t = new THREE.Color();
    for (let i = 0; i < c.count; i++) {
      const l = 0.3 * c.getX(i) + 0.6 * c.getY(i) + 0.1 * c.getZ(i);
      if (l < 0.02) continue;
      t.lerpColors(a, b, Math.min(1, l * 2.2)); c.setXYZ(i, t.r, t.g, t.b);
    }
    goldenMat = vstd(0.3, { side: THREE.DoubleSide, metalness: 0.3, emissive: 0x7a5200, emissiveIntensity: 0.9 });
  }
  return new THREE.Mesh(goldenGeo, goldenMat);
}
/** halo dourado atrás do peixe dourado (1 sprite) */
export function makeGoldenGlow() {
  const cv = canvas(128), g = cv.getContext('2d'), gr = g.createRadialGradient(64, 64, 2, 64, 64, 62);
  gr.addColorStop(0, 'rgba(255,225,90,.25)'); gr.addColorStop(0.4, 'rgba(255,205,40,.85)'); gr.addColorStop(1, 'rgba(255,170,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  // por cima (sem teste de profundidade), senão a água corta o halo; o miolo é fraco para o peixe continuar nítido
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: canvasTex(cv), depthWrite: false, depthTest: false, toneMapped: false }));
  s.scale.set(2.1, 2.1, 1); s.renderOrder = 8;
  return s;
}
/** "zz" dos ajudantes cochilando (nap.js): um desenho só para todos, virado para a câmera. */
export function makeZzz(max) {
  const cv = canvas(128, 128), g = cv.getContext('2d');
  g.font = '900 64px Arial Black, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineWidth = 12; g.lineJoin = 'round'; g.strokeStyle = '#14264a'; g.fillStyle = '#fff';
  const z = (x, y, px) => { g.font = `900 ${px}px Arial Black, Arial, sans-serif`; g.strokeText('z', x, y); g.fillText('z', x, y); };
  z(44, 78, 80); z(92, 38, 58);
  const mat = new THREE.MeshBasicMaterial({ map: canvasTex(cv), transparent: true, depthWrite: false, depthTest: false, toneMapped: false });
  const im = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.85, 0.85), mat, max);
  im.count = 0; im.visible = false; im.frustumCulled = false; im.renderOrder = 8;
  return im;
}
/** InstancedMesh de peixes ('raw'|'cooked') para pilhas em plataformas/bandeja. count=0 inicial. */
export function makeFishInstances(kind, max) {
  const im = new THREE.InstancedMesh(kind === 'raw' ? rawFishGeo : cookedFishGeo, kind === 'raw' ? rawFishMat : cookedFishMat, max);
  im.count = 0; im.frustumCulled = false;
  return im;
}

// ---------- animação por vértice (1 malha = 1 draw, com braços, pés, cabeça e rabo mexendo) ----------
// cada vértice diz de que parte é (rig.x: 0 tronco, 1 braço/asa, 2 pé, 3 cabeça, 4 rabo) e em torno de que ponto gira
const ARM = 1, FOOT = 2, HEAD = 3, TAIL = 4;
function limb(parts, part, px = 0, py = 0, pz = 0) {
  return [].concat(parts).map(g => {
    const n = g.attributes.position.count, a = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) a.set([part, px, py, pz], i * 4);
    g.setAttribute('rig', new THREE.BufferAttribute(a, 4));
    return g;
  });
}
const rigged = parts => merge(parts.map(g => (g.attributes.rig ? g : limb(g, 0)[0])));

const RIG_PARS = `
attribute vec4 rig;
uniform float uTime, uCheer;
mat3 rotX(float a) { float c = cos(a), s = sin(a); return mat3(1., 0., 0., 0., c, s, 0., -s, c); }
mat3 rotY(float a) { float c = cos(a), s = sin(a); return mat3(c, 0., -s, 0., 1., 0., s, 0., c); }
mat3 rotZ(float a) { float c = cos(a), s = sin(a); return mat3(c, s, 0., -s, c, 0., 0., 0., 1.); }`;
// usa swing (-1..1 passada), walk, carry e seed, definidos por quem chama
const RIG_NORMAL = `
float age = uTime - uCheer;
float joy = smoothstep(0., .15, age) * (1. - smoothstep(1., 1.4, age));
float side = rig.y < 0. ? -1. : 1.;
mat3 R = mat3(1.);
vec3 off = vec3(0.);
int part = int(rig.x + .5);
if (part == 1) {
  R = rotZ(side * (.07 * sin(uTime * 2.4 + seed) + .14 * walk + joy * (2.1 + .35 * sin(uTime * 16.))))
    * rotX(mix(mix(side * swing * .8 * walk, -1.15, carry), 0., joy));
} else if (part == 2) {
  off.y = max(0., swing * side) * .11 * walk;
  off.z = swing * side * .08 * walk;
} else if (part == 3) {
  float look = sin(uTime * .6 + seed * 1.7);
  R = rotY(look * look * look * .45 * (1. - walk)) * rotZ(swing * .07 * walk) * rotX(-joy * .25);
} else if (part == 4) {
  R = rotY(sin(uTime * 5. + seed) * .22 + swing * .35 * walk);
}
objectNormal = R * objectNormal;`;
const RIG_POS = `
transformed = rig.yzw + R * (transformed - rig.yzw) + off;
float breath = sin(uTime * 2.4 + seed) * (1. - walk);
transformed.y *= 1. + .022 * breath;
transformed.xz *= 1. - .01 * breath;
transformed.y += joy * abs(sin(uTime * 9. + seed)) * .2;`;
function rigShader(sh, pars, setup) {
  sh.uniforms.uTime = CLOCK; sh.uniforms.uCheer = CHEER;
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', `#include <common>\n${RIG_PARS}\n${pars}`)
    .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${setup}\n${RIG_NORMAL}`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>\n${RIG_POS}`);
}
let rigSeed = 0;
/** dá vida a um bicho solto: percebe sozinho se está andando (posição no mundo); `carry()` = braços para a frente */
function alive(m, rough = 0.75, carry = () => false, extra = {}) {
  const U = { value: new THREE.Vector4(0, 0, 0, rigSeed++ * 2.1) };
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rough, ...extra });
  mat.onBeforeCompile = sh => { sh.uniforms.uMove = U; rigShader(sh, 'uniform vec4 uMove;', 'float swing = sin(uMove.x), walk = uMove.y, carry = uMove.z, seed = uMove.w;'); };
  mat.customProgramCacheKey = () => 'rig';
  m.material = mat;
  let px = null, pz = 0, last = 0;
  m.onBeforeRender = () => {
    const now = tickClock(), e = m.matrixWorld.elements, dt = Math.min(0.1, now - last), u = U.value;
    if (dt <= 0) return;
    const speed = px === null ? 0 : Math.hypot(e[12] - px, e[14] - pz) / dt;
    px = e[12]; pz = e[14]; last = now;
    const k = Math.min(1, dt * 10);
    u.y += ((speed > 0.3 ? 1 : 0) - u.y) * k;
    u.z += ((carry() ? 1 : 0) - u.z) * k;
    u.x += dt * 11.5 * u.y;
  };
  return m;
}

// ---------- sombra de contato (uma InstancedMesh para todos os bichos soltos e baús) ----------
const contacts = [];
const contact = (obj, r) => contacts.push({ obj, r });
const shown = o => { for (; o; o = o.parent) { if (!o.visible) return false; if (o.isScene) return true; } return false; };
export function makeContactShadows() {
  const max = 48;
  const im = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: getBlobTex(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, toneMapped: false }), max);
  im.frustumCulled = false; im.renderOrder = 1; im.count = 0;
  const m = new THREE.Matrix4(), p = new THREE.Vector3(), s = new THREE.Vector3(), q = new THREE.Quaternion();
  im.updateMatrixWorld = function (force) {   // roda antes do desenho: acompanha cada um no mesmo quadro
    let n = 0;
    for (const c of contacts) {
      if (n >= max || !shown(c.obj)) continue;
      c.obj.getWorldPosition(p); p.y = 0.028;
      im.setMatrixAt(n++, m.compose(p, q, s.setScalar(c.r * c.obj.scale.x)));
    }
    im.count = n; im.instanceMatrix.needsUpdate = true;
    THREE.Object3D.prototype.updateMatrixWorld.call(this, force);
  };
  return im;
}

// ---------- personagens (frente = +z, pés em y=0) ----------
/** superfície da frente de uma esfera de raio R centrada em (0, ?, 0), no ponto (dx, dy) do centro */
const front = (R, dx, dy = 0) => Math.sqrt(Math.max(0, R * R - dx * dx - dy * dy));
/** olhos grandes com dois brilhos; z = superfície da cabeça */
const eyes = (y, z, dx, r = 0.058) => [-1, 1].flatMap(s => [
  ball(r, INK, { x: s * dx, y, z, sy: 1.15, sz: 0.6 }, 10, 8),
  ball(r * 0.4, '#ffffff', { x: s * dx + r * 0.3, y: y + r * 0.45, z: z + r * 0.56 }, 6, 5),
  ball(r * 0.19, '#ffffff', { x: s * dx - r * 0.32, y: y - r * 0.4, z: z + r * 0.56 }, 5, 4),
]);
/** aumenta um enfeite de cabeça em torno do centro (0, y0) e o leva para a altura y1 */
const refit = (parts, y0, y1, k) => parts.map(g => g.translate(0, -y0, 0).scale(k, k, k).translate(0, y1, 0));

/** acessório local sobre uma cabeça de centro (0, y, 0) e raio r; `chef` = versão de cozinheiro. Vilas de gelo: nada. */
function localHat(y, r, chef = false) {
  const ring = (rr, t, c, h) => torus(rr, t, c, { rx: Math.PI / 2, y: h }, 4, 12);
  if (PAIS === 'brasil') {
    if (chef) return [cyl(r * 0.68, r * 0.74, r * 0.5, '#fff6e6', { y: y + r * 0.98 }, 12), ring(r * 0.73, 0.03, '#1f9d55', y + r * 0.82)];
    return [cyl(r * 1.45, r * 1.45, 0.035, '#f2cf63', { y: y + r * 0.68 }, 14), cyl(r * 0.66, r * 0.82, r * 0.55, '#f2cf63', { y: y + r * 0.98 }, 12), ring(r * 0.8, 0.028, '#1f9d55', y + r * 0.79)];
  }
  if (PAIS === 'japao') return [ring(r * 0.93, 0.036, '#fffaf0', y + r * 0.47), ball(0.042, '#d93a4a', { y: y + r * 0.47, z: r * 0.97 }, 6, 5),
    ...[-1, 1].map(s => rbox(0.055, 0.17, 0.025, '#fffaf0', { rz: s * 0.6, x: s * 0.06, y: y + r * 0.28, z: -r * 0.98 }, 0.01))];
  if (PAIS === 'italia') {
    if (chef) return [cyl(r * 0.62, r * 0.66, r * 0.8, '#fffaf0', { y: y + r * 1.18 }, 12), ball(r * 0.78, '#fffaf0', { sy: 0.55, y: y + r * 1.66 }, 10, 7), ring(r * 0.65, 0.025, '#d93a2f', y + r * 0.86)];
    return [dome(r * 1.05, '#4f6b3a', { sy: 0.55, y: y + r * 0.55, z: -0.01 }, 12, 4), rbox(r * 1.1, 0.035, r * 0.6, '#3f5a2e', { y: y + r * 0.6, z: r * 0.9 }, 0.015), ball(0.032, '#3f5a2e', { y: y + r * 1.14 }, 6, 4)];
  }
  if (PAIS === 'mexico') return [cyl(r * 1.62, r * 1.62, 0.035, '#e8b04a', { y: y + r * 0.7 }, 16), ring(r * 1.6, 0.034, '#d9482f', y + r * 0.75),
    cyl(r * 0.44, r * 0.8, r * 0.82, '#e8b04a', { y: y + r * 1.1 }, 12), ball(r * 0.45, '#e8b04a', { sy: 0.6, y: y + r * 1.5 }, 8, 5), ring(r * 0.74, 0.03, '#1f9c94', y + r * 0.86)];
  return [];
}

/** Jogador, o pinguim pescador: { group, body } (body gira/balança; a pilha é filha de body). */
export function makePlayer() {
  const group = new THREE.Group(), body = new THREE.Group();
  group.add(body);
  const P = T.penguin;
  const head = [
    ball(0.33, P.coat, { y: 1.03 }, 18, 14),
    ...[-1, 1].map(s => ball(0.17, P.belly, { sz: 0.55, x: s * 0.1, y: 1.04, z: 0.243 }, 12, 10)),   // máscara em coração
    ball(0.15, P.belly, { sx: 1.25, sy: 0.7, sz: 0.55, y: 0.93, z: 0.245 }, 12, 8),
    ...eyes(1.075, 0.328, 0.11, 0.06),
    ball(0.088, P.beak, { sx: 1.05, sy: 0.55, sz: 1.15, y: 0.962, z: 0.342 }, 12, 8),                // bico em duas metades
    ball(0.06, '#e0683c', { sx: 1.1, sy: 0.42, sz: 1.05, y: 0.918, z: 0.335 }, 10, 6),
    ...[-1, 1].map(s => ball(0.058, P.cheek, { sy: 0.7, sz: 0.4, ry: s * 0.7, x: s * 0.215, y: 0.962, z: 0.245 }, 10, 6)),
    ...(PAIS ? localHat(1.03, 0.33) : [
      dome(0.338, P.beanie, { sy: 0.8, y: 1.15, z: -0.015 }, 18, 6),                                 // gorro
      torus(0.312, 0.052, P.band, { rx: Math.PI / 2, y: 1.165, z: -0.015 }, 8, 22),
      ball(0.105, '#fff6e6', { y: 1.45, z: -0.03 }, 10, 8),                                          // pompom
    ]),
  ];
  const parts = [
    ball(0.31, P.coat, { sy: 1.18, sz: 0.92, y: 0.46 }, 18, 14),                                     // corpo em ovo
    ball(0.25, P.belly, { sx: 0.95, sy: 1.22, sz: 0.62, y: 0.43, z: 0.148 }, 14, 12),                // barriga clara
    ...limb(head, HEAD, 0, 0.8, 0),
    torus(0.228, 0.075, P.scarf, { rx: Math.PI / 2, y: 0.755, z: 0.005 }, 8, 22),                    // cachecol
    rbox(0.12, 0.27, 0.055, P.scarf, { rz: 0.2, x: 0.15, y: 0.6, z: 0.3 }, 0.025),
    rbox(0.128, 0.048, 0.062, '#fff6e6', { rz: 0.2, x: 0.17, y: 0.51, z: 0.305 }, 0.018),
    ...limb(ball(0.09, P.coat, { sx: 1.1, sy: 0.6, sz: 1.5, y: 0.22, z: -0.29 }, 8, 6), TAIL, 0, 0.22, -0.2),
  ];
  for (const s of [-1, 1]) {
    parts.push(
      ...limb(ball(0.12, P.coat, { sx: 0.55, sy: 1.95, rz: s * 0.36, x: s * 0.355, y: 0.48, z: 0.02 }, 10, 10), ARM, s * 0.28, 0.66, 0.02),   // asa
      ...limb([ball(0.11, P.foot, { sy: 0.45, sz: 1.3, x: s * 0.15, y: 0.052, z: 0.1 }, 10, 6),       // pé com três dedos
        ...[-1, 0, 1].map(k => ball(0.042, P.foot, { sy: 0.6, sz: 1.2, x: s * 0.15 + k * 0.062, y: 0.03, z: 0.235 - Math.abs(k) * 0.025 }, 6, 4))], FOOT, s * 0.15, 0.08, 0.1),
    );
  }
  const skin = alive(mesh(rigged(parts), null, 0, 0, 0, true), 0.72, () => body.children.some(o => o.userData.kind));
  body.add(skin);
  contact(group, 1.2);
  return { group, body, skin };
}

/** Chef, a morsa de avental: { group, body, arm (pivô p/ balançar a pá), hand (âncora do peixe carregado) }. */
export function makeChef() {
  const group = new THREE.Group(), body = new THREE.Group();
  group.add(body);
  const W = T.walrus;
  const head = [
    ball(0.34, W.hide, { y: 1.09 }, 18, 14),
    ...[-1, 1].map(s => ball(0.165, W.muzzle, { sz: 0.82, x: s * 0.125, y: 0.99, z: 0.262 }, 14, 10)),   // focinho fofo
    ball(0.068, INK, { sy: 0.72, y: 1.085, z: 0.385 }, 10, 8),
    ball(0.02, '#ffffff', { x: 0.022, y: 1.107, z: 0.44 }, 5, 4),
    ...[-1, 1].map(s => cone(0.045, 0.3, W.tusk, { rx: Math.PI, rz: s * 0.1, x: s * 0.095, y: 0.77, z: 0.352 }, 8)),   // presas
    ...eyes(1.2, front(0.34, 0.135, 0.11) - 0.005, 0.135, 0.05),
    ...[-1, 1].map(s => capsule(0.03, 0.075, '#6a4038', { rz: Math.PI / 2 - s * 0.25, x: s * 0.135, y: 1.3, z: 0.265 }, 2, 6)),   // sobrancelhas
    ...[-1, 1].map(s => ball(0.06, '#e58a86', { sy: 0.65, sz: 0.4, ry: s * 0.8, x: s * 0.275, y: 1.09, z: 0.2 }, 8, 6)),
    ...(PAIS ? localHat(1.09, 0.34, true) : [
      cyl(0.225, 0.238, 0.12, '#fff6e6', { y: 1.41 }, 16),                                          // boina de cozinheiro
      ball(0.29, W.cap, { sy: 0.45, x: 0.035, y: 1.52 }, 16, 10),
      ball(0.062, '#fff6e6', { x: 0.035, y: 1.645 }, 8, 6),
    ]),
  ];
  for (const s of [-1, 1]) for (let k = 0; k < 3; k++)   // bigodes com bolinhas no focinho
    head.push(cyl(0.008, 0.008, 0.24, W.whisker, { rz: Math.PI / 2 + s * (0.12 - k * 0.22), x: s * 0.32, y: 1.01 - k * 0.038, z: 0.33 }, 4),
      ball(0.012, '#6a4038', { x: s * (0.14 + (k % 2) * 0.045), y: 1.005 - k * 0.035, z: 0.398 }, 5, 4));
  const parts = [
    ball(0.4, W.hide, { sy: 1.08, sz: 0.9, y: 0.47 }, 18, 14),
    ball(0.31, '#b9867a', { sy: 1.08, sz: 0.6, y: 0.47, z: 0.19 }, 14, 12),                          // barrigão claro
    rbox(0.46, 0.4, 0.075, W.apron, { y: 0.38, z: 0.358 }, 0.035),                                   // avental
    rbox(0.24, 0.15, 0.045, W.pocket, { y: 0.3, z: 0.405 }, 0.02),
    torus(0.318, 0.036, W.apron, { rx: Math.PI / 2, y: 0.71 }, 6, 22),                               // alça
    ...limb(head, HEAD, 0, 0.86, 0),
    ...limb(ball(0.13, W.hide, { sx: 0.6, sy: 1.85, rz: -0.42, x: -0.45, y: 0.52 }, 10, 10), ARM, -0.36, 0.72, 0),   // nadadeira parada
  ];
  for (const s of [-1, 1]) parts.push(...limb(ball(0.155, '#7d504a', { sy: 0.45, sz: 1.3, x: s * 0.24, y: 0.068, z: 0.15 }, 12, 8), FOOT, s * 0.24, 0.1, 0.1));
  const hand = new THREE.Object3D(); hand.position.set(0.3, 0.84, 0.98);
  body.add(alive(mesh(rigged(parts), null, 0, 0, 0, true), 0.8, () => hand.children.length > 0));
  contact(group, 1.5);
  // nadadeira direita com a frigideira (pivô)
  const arm = new THREE.Group();
  arm.position.set(0.38, 0.75, 0);
  // ferramenta na nadadeira: frigideira (gelo), escumadeira, faca, pá de forno ou espátula
  const TOOLS = {
    brasil: () => [rbox(0.055, 0.045, 0.5, '#c98a4e', { z: 0.66 }, 0.015), cyl(0.19, 0.19, 0.025, '#b9c2d4', { z: 1.04 }, 14), torus(0.19, 0.025, '#6d7890', { rx: Math.PI / 2, z: 1.04 }, 4, 14)],
    japao: () => [rbox(0.06, 0.07, 0.24, '#5a3a2a', { z: 0.56 }, 0.02), rbox(0.025, 0.16, 0.52, '#e8eef6', { y: -0.02, z: 0.94 }, 0.008)],
    italia: () => [rbox(0.05, 0.045, 0.62, '#b47c44', { z: 0.72 }, 0.015), rbox(0.46, 0.035, 0.46, '#e2b87a', { z: 1.22 }, 0.012)],
    mexico: () => [rbox(0.055, 0.045, 0.45, '#8a6238', { z: 0.64 }, 0.015), rbox(0.26, 0.025, 0.3, '#b9c2d4', { z: 0.98 }, 0.01)],
  };
  const armParts = [
    capsule(0.095, 0.3, W.hide, { sy: 1, rx: Math.PI / 2, z: 0.2 }),
    ball(0.11, W.hide, { sy: 0.7, z: 0.42 }, 8, 6),
    ...(PAIS ? TOOLS[PAIS]() : [
      rbox(0.055, 0.045, 0.4, '#c98a4e', { z: 0.62 }, 0.015),
      cyl(0.26, 0.23, 0.06, '#35496e', { x: -0.07, z: 0.98 }, 16),
      torus(0.25, 0.032, '#ff8a5b', { rx: Math.PI / 2, x: -0.07, y: 0.035, z: 0.98 }, 5, 16),
    ]),
  ];
  arm.add(mesh(merge(armParts), vstd(0.55, { metalness: 0.15 }), 0, 0, 0, false));   // sem sombra própria: 1 draw a menos
  body.add(arm, hand);
  return { group, body, arm, hand };
}

/** Partes fundidas de uma lontra ajudante (cauda baixa para não atravessar a pilha). `hat` = partes do chapéu. */
function otterParts(vest, hat = [], arms = true) {
  const O = T.otter;
  const head = [
    ball(0.265, O.fur, { sx: 1.08, sy: 0.96, y: 1.07 }, 16, 12),
    ball(0.135, O.face, { sx: 1.3, sy: 0.82, sz: 0.8, y: 0.995, z: 0.205 }, 12, 10),
    ball(0.055, INK, { sy: 0.72, y: 1.047, z: 0.31 }, 8, 6),
    ...eyes(1.13, 0.237, 0.108, 0.047),
    ...[-1, 1].flatMap(s => [ball(0.085, O.tail, { sz: 0.55, x: s * 0.22, y: 1.27 }, 8, 6), ball(0.048, O.face, { sz: 0.4, x: s * 0.215, y: 1.265, z: 0.045 }, 7, 5),
      ball(0.045, '#e58a86', { sy: 0.65, sz: 0.4, ry: s * 0.8, x: s * 0.215, y: 1.035, z: 0.168 }, 7, 5)]),
    ...refit(hat, 1.03, 1.07, 1.18),
  ];
  for (const s of [-1, 1]) for (let k = 0; k < 2; k++) head.push(cyl(0.006, 0.006, 0.18, '#fff6e6', { rz: Math.PI / 2 + s * (0.1 - k * 0.24), x: s * 0.215, y: 1.0 - k * 0.03, z: 0.27 }, 4));
  const parts = [
    capsule(0.23, 0.34, O.fur, { y: 0.5 }, 4, 14),
    ball(0.19, O.face, { sx: 0.85, sy: 1.45, sz: 0.55, y: 0.48, z: 0.16 }, 12, 10),
    bake(new THREE.CylinderGeometry(0.248, 0.255, 0.3, 16, 1, true, 0.55, Math.PI * 2 - 1.1), vest, { y: 0.53 }),   // colete
    ...limb(head, HEAD, 0, 0.84, 0),
    ...limb([cyl(0.06, 0.13, 0.56, O.tail, { rx: 1.25, y: 0.17, z: -0.34 }, 8), ball(0.066, O.tail, { y: 0.08, z: -0.6 }, 8, 6)], TAIL, 0, 0.25, -0.18),
  ];
  for (const s of [-1, 1]) {
    if (arms) parts.push(...limb([
      capsule(0.072, 0.2, O.fur, { rz: s * 0.28, x: s * 0.285, y: 0.53, z: 0.04 }, 3, 8),
      ball(0.082, O.tail, { x: s * 0.325, y: 0.39, z: 0.055 }, 8, 6),
    ], ARM, s * 0.22, 0.66, 0.03));
    parts.push(...limb(ball(0.108, O.tail, { sy: 0.55, sz: 1.45, x: s * 0.135, y: 0.06, z: 0.09 }, 10, 6), FOOT, s * 0.135, 0.08, 0.06));
  }
  return parts;
}

/** Carregador (lontra de colete coral): peixes crus nas costas (InstancedMesh, 1 draw) e, nos países, um feixe misto
 *  com o que veio dos canteiros (1 draw). { group, body, setCarry(peixes, feixes) } */
export function makeHelper(crops = []) {
  const group = new THREE.Group(), body = new THREE.Group();
  group.add(body);
  const c = T.otter.vestCarrier;
  const cap = [dome(0.19, c, { sy: 0.75, y: 1.17 }), rbox(0.2, 0.035, 0.14, c, { y: 1.19, z: 0.2 }, 0.012)];
  const pile = makeFishInstances('raw', 12);
  const load = crops.length ? new THREE.Mesh(merge([0, 1, 2, 3].map(i => getBundleGeo(crops[i % crops.length]).clone().rotateY(Math.PI / 2 + (i % 2 ? 0.2 : -0.16)).translate(0, i * 0.11, 0))), cropMat()) : null;
  if (load) { load.visible = false; body.add(load); }
  body.add(alive(mesh(rigged(otterParts(c, cap)), null, 0, 0, 0, false), 0.75, () => pile.count > 0 || !!load?.visible), pile);
  contact(group, 1.0);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(0.8, 0.8, 0.8), p = new THREE.Vector3();
  return { group, body, setCarry(n, bundles = 0) {
    if (load) { load.visible = bundles > 0; load.position.set(0, 0.52 + n * 0.13, -0.46); load.scale.setScalar(0.62 + 0.3 * Math.min(1, bundles / 16)); }
    for (let i = 0; i < n; i++) {
      e.set(0, Math.PI / 2 + (i % 2 ? 0.2 : -0.14) + Math.sin(i * 2.3) * 0.08, 0); q.setFromEuler(e);
      pile.setMatrixAt(i, m.compose(p.set(0, 0.5 + i * 0.13, -0.46), q, s));
    }
    pile.count = n; pile.instanceMatrix.needsUpdate = true;
  } };
}

/** Pescador (lontra de chapéu) com vara. { group, body, rod (pivô p/ animar), bob (boia, p/ animar) }. Frente = +z. */
export function makeFisher() {
  const group = new THREE.Group(), body = new THREE.Group();
  group.add(body);
  const h = T.otter.hat;
  const hat = [cyl(0.29, 0.31, 0.035, h, { y: 1.24, z: -0.03 }, 16), cyl(0.14, 0.2, 0.17, h, { y: 1.33, z: -0.02 }, 12), torus(0.19, 0.028, T.otter.vestFisher, { rx: Math.PI / 2, y: 1.28, z: -0.02 }, 5, 14)];   // aba curta para não tapar os olhos
  body.add(alive(mesh(rigged(otterParts(T.otter.vestFisher, hat)), null, 0, 0, 0, false), 0.75, () => true));   // patas na vara
  contact(group, 1.0);
  const rod = new THREE.Group(); rod.position.set(0.3, 0.55, 0.3); rod.rotation.x = -0.75;
  rod.add(mesh(cyl(0.025, 0.045, 2.3, '#c98a4e', { rx: Math.PI / 2, z: 1.0 }, 6), vstd(0.8)));
  // linha + boia ficam na vertical a partir da ponta da vara (grupo próprio, não herda a inclinação)
  const bob = new THREE.Group(); bob.position.set(0.3, 2.0, 1.87);
  bob.add(mesh(merge([cyl(0.008, 0.008, 1.1, '#ffffff', { y: -0.55 }, 4), ball(0.07, '#ff5a6e', { y: -1.1 }, 8, 6)]), vstd(0.6)));   // linha + boia: 1 draw
  body.add(rod, bob);
  return { group, body, rod, bob };
}

// ---------- clientes: pinguins, focas e ursos instanciados ----------
// 3 InstancedMesh (uma por bicho) + sombra = 4 draw calls. O cachecol é tingido por instância (atributo `tint`);
// a coroa do VIP faz parte da malha do urso e fica recolhida nos demais (atributos `crown` + `aVip`).
function tagged(geo, tint = 0, crown = 0) {
  const n = geo.attributes.position.count;
  geo.setAttribute('tint', new THREE.BufferAttribute(new Float32Array(n).fill(tint), 1));
  geo.setAttribute('crown', new THREE.BufferAttribute(new Float32Array(n).fill(crown), 1));
  return geo;
}
// olho grande com brilho (versão leve para a fila)
const cEyes = (y, z, dx, r = 0.05) => [-1, 1].flatMap(s => [
  ball(r, INK, { x: s * dx, y, z, sy: 1.15, sz: 0.6 }, 7, 5),
  bake(new THREE.OctahedronGeometry(r * 0.4), '#ffffff', { x: s * dx + r * 0.3, y: y + r * 0.45, z: z + r * 0.62 }),
]);
const scarf = (color = '#ffffff') => [
  tagged(torus(0.23, 0.072, color, { rx: Math.PI / 2, y: 0.72 }, 5, 14), 1),
  tagged(bake(new THREE.BoxGeometry(0.11, 0.24, 0.05), color, { rz: 0.2, x: 0.13, y: 0.58, z: 0.28 }), 1),
];
const cheeks = (x, y, z) => [-1, 1].map(s => ball(0.047, '#f49aa6', { sy: 0.65, sz: 0.4, ry: s * 0.75, x: s * x, y, z }, 7, 4));
const NECK = 0.74;   // a cabeça gira em torno do pescoço
const headParts = list => limb(list, HEAD, 0, NECK, 0);
// C = cores do corpo e sc = cor do cachecol (os raros passam as próprias; a fila comum tinge por instância)
// acessório local da fila (crown = -1: some no VIP, que já usa a coroa); os raros não levam
const hats = (on, y, r) => (on ? headParts(localHat(y, r)).map(g => tagged(g, 0, -1)) : []);
const animal = (parts, sc) => rigged([...parts.map(g => tagged(g)), ...scarf(sc)]);
function penguinGeo(C = T.customer, sc, hat = true) {
  const P = T.penguin;
  return rigged([...hats(hat, 0.95, 0.285), animal([
    ball(0.27, C.penguin, { sy: 1.2, sz: 0.92, y: 0.42 }, 11, 8),
    ball(0.22, C.penguinBelly, { sx: 0.95, sy: 1.2, sz: 0.62, y: 0.4, z: 0.128 }, 9, 7),
    ...headParts([
      ball(0.285, C.penguin, { y: 0.95 }, 12, 9),
      ...[-1, 1].map(s => ball(0.145, C.penguinBelly, { sz: 0.55, x: s * 0.085, y: 0.955, z: 0.21 }, 10, 7)),
      ball(0.12, C.penguinBelly, { sx: 1.25, sy: 0.7, sz: 0.55, y: 0.865, z: 0.215 }, 8, 6),
      ...cEyes(0.99, 0.282, 0.095),
      ball(0.075, P.beak, { sx: 1.05, sy: 0.55, sz: 1.15, y: 0.898, z: 0.296 }, 8, 6),
      ball(0.05, '#e0683c', { sx: 1.1, sy: 0.45, y: 0.86, z: 0.29 }, 7, 4),
      ...cheeks(0.185, 0.895, 0.213),
    ]),
    ...[-1, 1].flatMap(s => limb(ball(0.1, C.penguin, { sx: 0.55, sy: 1.95, rz: s * 0.36, x: s * 0.305, y: 0.43, z: 0.02 }, 8, 8), ARM, s * 0.24, 0.58, 0.02)),
    ...[-1, 1].flatMap(s => limb(ball(0.1, P.foot, { sy: 0.45, sz: 1.4, x: s * 0.125, y: 0.045, z: 0.1 }, 8, 5), FOOT, s * 0.12, 0.07, 0.08)),
    ...limb(ball(0.075, C.penguin, { sy: 0.6, sz: 1.5, y: 0.2, z: -0.25 }, 6, 4), TAIL, 0, 0.2, -0.18),
  ], sc)]);
}
function sealGeo(C = T.customer, sc, hat = true) {
  return rigged([...hats(hat, 0.95, 0.285), animal([
    ball(0.31, C.seal, { sy: 1.12, sz: 0.95, y: 0.37 }, 11, 8),
    ball(0.23, C.sealLight, { sy: 1.2, sz: 0.55, y: 0.36, z: 0.19 }, 9, 7),
    ...headParts([
      ball(0.285, C.seal, { y: 0.95 }, 12, 9),
      ...[-1, 1].map(s => ball(0.1, C.sealLight, { x: s * 0.077, y: 0.885, z: 0.232 }, 8, 6)),
      ball(0.062, C.sealLight, { y: 0.825, z: 0.235 }, 7, 5),
      ball(0.05, INK, { sy: 0.7, y: 0.935, z: 0.315 }, 7, 5),
      ...cEyes(1.025, 0.255, 0.11, 0.054),
      ...[[-0.11, 1.17, 0.18], [0.03, 1.215, 0.09], [0.13, 1.14, 0.19]].map(([x, y, z]) => bake(new THREE.OctahedronGeometry(0.034), '#6c7f96', { x, y, z })),
      ...[-1, 1].flatMap(s => [0, 1].map(k => bake(new THREE.BoxGeometry(0.15, 0.009, 0.009), '#e8f0f8', { rz: s * (0.14 - k * 0.3), x: s * 0.22, y: 0.9 - k * 0.04, z: 0.255 }))),
    ]),
    ...[-1, 1].flatMap(s => limb(ball(0.11, C.seal, { sx: 0.55, sy: 1.65, rz: s * 0.95, x: s * 0.33, y: 0.33, z: 0.1 }, 8, 6), ARM, s * 0.22, 0.44, 0.08)),
    ...[-1, 1].flatMap(s => limb(ball(0.12, '#8598ae', { sy: 0.35, sz: 1.5, ry: s * 0.6, x: s * 0.15, y: 0.05, z: -0.3 }, 8, 4), FOOT, s * 0.15, 0.05, -0.2)),
  ], sc)]);
}
function bearGeo(C = T.customer, sc, crown = true, hat = true) {
  const gold = !crown ? [] : headParts([
    bake(new THREE.CylinderGeometry(0.165, 0.15, 0.1, 10, 1, true), C.crown, { y: 1.3 }),
    torus(0.155, 0.024, C.crown, { rx: Math.PI / 2, y: 1.255 }, 4, 12),
    ...[0, 1, 2, 3, 4].map(i => { const a = i * Math.PI * 2 / 5; return cone(0.055, 0.15, C.crown, { x: Math.sin(a) * 0.155, y: 1.42, z: Math.cos(a) * 0.155 }, 4); }),
  ]).map(g => tagged(g, 0, 1));
  return rigged([...hats(hat, 0.98, 0.29), ...gold, animal([
    capsule(0.27, 0.18, C.bear, { y: 0.45 }, 3, 12),
    ball(0.2, C.bearLight, { sy: 1.2, sz: 0.55, y: 0.43, z: 0.2 }, 9, 6),
    ...headParts([
      ball(0.29, C.bear, { y: 0.98 }, 12, 9),
      ball(0.13, C.bearLight, { sy: 0.78, sz: 0.9, y: 0.9, z: 0.24 }, 9, 6),
      ball(0.055, INK, { sy: 0.7, y: 0.94, z: 0.355 }, 7, 5),
      ...cEyes(1.045, 0.262, 0.11),
      ...[-1, 1].flatMap(s => [ball(0.1, C.bear, { sz: 0.6, x: s * 0.215, y: 1.215 }, 8, 6), ball(0.055, '#f0b8a8', { sz: 0.4, x: s * 0.212, y: 1.21, z: 0.052 }, 7, 4)]),
      ...cheeks(0.19, 0.935, 0.215),
    ]),
    ...[-1, 1].flatMap(s => limb(ball(0.112, C.bear, { sx: 0.75, sy: 1.75, rz: s * 0.3, x: s * 0.315, y: 0.49, z: 0.04 }, 8, 7), ARM, s * 0.24, 0.65, 0.03)),
    ...[-1, 1].flatMap(s => limb(ball(0.122, C.bear, { sy: 0.6, sz: 1.35, x: s * 0.145, y: 0.073, z: 0.07 }, 8, 5), FOOT, s * 0.14, 0.09, 0.05)),
    ...limb(ball(0.075, C.bear, { y: 0.28, z: -0.27 }, 6, 4), TAIL, 0, 0.28, -0.2),
  ], sc)]);
}
// fila instanciada: o passo sai da própria matriz (hop em y e rolagem); aPose = braços segurando a comida
const CROWD_PARS = 'attribute float tint;\nattribute float crown;\nattribute float aVip;\nattribute float aPose;';
const CROWD_SETUP = `
vec3 ax = instanceMatrix[0].xyz;
float walk = smoothstep(0., .025, instanceMatrix[3].y), swing = clamp(ax.y / max(length(ax), 1e-4) / ${config.queue.roll.toFixed(3)}, -1., 1.);
float carry = aPose, seed = float(gl_InstanceID) * 2.1;`;
function animalMaterial() {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide });
  mat.onBeforeCompile = sh => {
    rigShader(sh, CROWD_PARS, CROWD_SETUP);
    sh.vertexShader = sh.vertexShader
      .replace('#include <color_vertex>', '#include <color_vertex>\n#ifdef USE_INSTANCING_COLOR\n  vColor.rgb = color.rgb * mix(vec3(1.0), instanceColor.rgb, tint);\n#endif')
      .replace('#include <project_vertex>', 'transformed *= 1.0 - step(0.5, crown) * (1.0 - step(0.5, aVip)) - step(0.5, -crown) * step(0.5, aVip);\n#include <project_vertex>');
  };
  mat.customProgramCacheKey = () => 'crowd';
  return mat;
}
let blobTex = null;
function getBlobTex() {
  if (!blobTex) {
    const cv = canvas(64), g = cv.getContext('2d'), gr = g.createRadialGradient(32, 32, 2, 32, 32, 30);
    gr.addColorStop(0, 'rgba(20,40,70,.5)'); gr.addColorStop(0.6, 'rgba(20,40,70,.22)'); gr.addColorStop(1, 'rgba(20,40,70,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    blobTex = canvasTex(cv);
  }
  return blobTex;
}
/** @returns {{group, meshes, variants, setCount(n), set(i,x,z,hop,rotY,scale,roll,hidden,carry), setVariant(i,v,palette,vip)}} */
export function makeCustomerInstanced(count) {
  const group = new THREE.Group(), mat = animalMaterial();
  const species = [penguinGeo(), sealGeo(), bearGeo()].map(geo => {
    geo.setAttribute('aVip', new THREE.InstancedBufferAttribute(new Float32Array(count), 1));
    geo.setAttribute('aPose', new THREE.InstancedBufferAttribute(new Float32Array(count), 1));
    const im = new THREE.InstancedMesh(geo, mat, count);
    im.onBeforeRender = tickClock;
    im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3);
    im.count = 0; im.frustumCulled = false; im.castShadow = false;
    group.add(im);
    return im;
  });
  const BEAR = 2;
  const shadow = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.1, 1.1).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: getBlobTex(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, toneMapped: false }), count);
  shadow.count = 0; shadow.frustumCulled = false; shadow.renderOrder = 1;
  group.add(shadow);

  // dados por cliente (índice lógico); setCount distribui cada um na malha do seu bicho
  const mats = new Float32Array(count * 16), cols = new Float32Array(count * 3), kind = new Uint8Array(count), isVip = new Uint8Array(count), pose = new Uint8Array(count);
  const used = [0, 0, 0];
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), pos = new THREE.Vector3(), sc = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), col = new THREE.Color();
  const qr = new THREE.Quaternion(), qz = new THREE.Quaternion(), Z = new THREE.Vector3(0, 0, 1);
  return {
    group, meshes: [...species, shadow], variants: 12,
    setCount(n) {
      used.fill(0);
      for (let i = 0; i < n; i++) {
        const s = kind[i], k = used[s]++, im = species[s];
        const a = im.instanceMatrix.array, b = im.instanceColor.array;
        for (let j = 0; j < 16; j++) a[k * 16 + j] = mats[i * 16 + j];
        for (let j = 0; j < 3; j++) b[k * 3 + j] = cols[i * 3 + j];
        im.geometry.attributes.aVip.array[k] = isVip[i];
        im.geometry.attributes.aPose.array[k] = pose[i];
      }
      species.forEach((im, s) => {
        im.count = used[s];
        im.instanceMatrix.needsUpdate = im.instanceColor.needsUpdate = im.geometry.attributes.aVip.needsUpdate = im.geometry.attributes.aPose.needsUpdate = true;
      });
      shadow.count = n; shadow.instanceMatrix.needsUpdate = true;
    },
    set(i, x, z, hop = 0, rotY = 0, scale = 1, roll = 0, hidden = false, carry = false) {
      pose[i] = carry ? 1 : 0;
      q.setFromAxisAngle(Y, rotY); sc.setScalar(scale);
      qr.copy(q).multiply(qz.setFromAxisAngle(Z, roll));   // balanço do passo (a sombra não inclina)
      m.compose(pos.set(x, hop, z), qr, sc).toArray(mats, i * 16);
      if (hidden) mats.fill(0, i * 16, i * 16 + 15);   // matriz de escala zero
      sc.setScalar(scale);
      shadow.setMatrixAt(i, m.compose(pos.set(x, 0.025, z), q, sc));
    },
    /** cor do cachecol = fila (palette); VIP = urso de coroa com cachecol dourado (config.vip.color) */
    setVariant(i, v, palette = 0, vip = null) {
      const pal = T.scarves[palette % T.scarves.length];
      kind[i] = vip ? BEAR : v % 3;
      isVip[i] = vip ? 1 : 0;
      col.set(vip ? vip.color : pal[(v >> 2) % pal.length]).toArray(cols, i * 3);
    },
  };
}

// ---------- clientes raros (1 malha por vez = 1 draw call) e álbum ----------
// acessórios: desenhados para uma cabeça em y ~0.98 de raio ~0.23; refit() os ajusta à cabeça de cada bicho
const HEADS = { penguin: 0.95, seal: 0.95, bear: 0.98 };
function accessory(kind, c) {
  const ring = (y, r, col) => torus(r, 0.03, col, { rx: Math.PI / 2, y }, 4, 12);
  switch (kind) {
    case 'pompom': return [dome(0.2, c, { y: 1.1 }), ring(1.11, 0.195, '#fff6e6'), ball(0.085, '#fff6e6', { y: 1.34 })];
    case 'bow': return [...[-1, 1].map(s => cone(0.1, 0.2, c, { rz: s * Math.PI / 2, x: s * 0.11, y: 1.25 }, 6)), ball(0.055, '#ffffff', { y: 1.25 })];
    case 'goggles': return [ring(1.06, 0.225, '#14264a'), ...[-1, 1].map(s => torus(0.065, 0.026, c, { x: s * 0.09, y: 1.12, z: 0.21 }, 4, 10))];
    case 'straw': return [cyl(0.34, 0.34, 0.035, c, { y: 1.19 }, 14), cyl(0.15, 0.19, 0.14, c, { y: 1.27 }, 12), ring(1.22, 0.182, '#c2561a')];
    case 'flower': return [...[0, 1, 2, 3, 4].map(i => { const a = i * Math.PI * 2 / 5; return ball(0.07, '#ffffff', { sy: 0.6, x: 0.14 + Math.cos(a) * 0.085, y: 1.2 + Math.sin(a) * 0.085, z: 0.1 }, 6, 4); }), ball(0.055, c, { x: 0.14, y: 1.2, z: 0.14 }, 6, 4)];
    case 'captain': return [cyl(0.2, 0.17, 0.11, '#f4f7fb', { y: 1.23 }, 12), cyl(0.178, 0.178, 0.05, c, { y: 1.17 }, 12), rbox(0.22, 0.03, 0.14, c, { y: 1.16, z: 0.18 }, 0.01), ball(0.035, '#ffc52e', { y: 1.2, z: 0.18 })];
    case 'earmuffs': return [torus(0.25, 0.025, '#14264a', { y: 1.02 }, 4, 14), ...[-1, 1].map(s => ball(0.105, c, { sx: 0.65, x: s * 0.25, y: 1.0 }))];
    default: return [cyl(0.24, 0.24, 0.03, c, { y: 1.21 }, 14), cyl(0.14, 0.15, 0.27, c, { y: 1.35 }, 12), ring(1.26, 0.148, '#e4546f'),
      ...[-1, 1].map(s => torus(0.06, 0.012, '#ffc52e', { x: s * 0.09, y: 1.04, z: 0.245 }, 3, 10))];   // cartola e óculos
  }
}
const rareGeos = new Map();
/** Malha de um cliente raro (def = item de config.rares.list): corpo do bicho com cores próprias + acessório. */
export function makeRareCustomer(def) {
  if (!rareGeos.has(def.id)) {
    const C = { penguin: def.coat, penguinBelly: def.belly, seal: def.coat, sealLight: def.belly, bear: def.coat, bearLight: def.belly };
    const body = def.species === 'penguin' ? penguinGeo(C, def.scarf, false) : def.species === 'seal' ? sealGeo(C, def.scarf, false) : bearGeo(C, def.scarf, false, false);
    const acc = refit(accessory(def.acc, def.accColor), 0.98, HEADS[def.species], 1.22);
    rareGeos.set(def.id, merge([body, ...headParts(acc).map(g => tagged(g))]));
  }
  // userData.carry: a fila liga quando o raro sai com a comida; como avatar, olha a pilha do jogador
  const m = new THREE.Mesh(rareGeos.get(def.id));
  alive(m, 0.8, () => !!m.userData.carry || (!!m.parent && !m.parent.isScene && m.parent.children.some(o => o.userData.kind)), { side: THREE.DoubleSide });
  m.frustumCulled = false;
  return m;
}

/** Atendentes das barracas: `n` bichos (os do álbum) numa malha só; cada vértice diz de quem é (`who`) e o shader põe cada
 *  um no lugar, com o balanço de andar e os braços à frente. 1 desenho + 1 na sombra. { mesh, setLooks(defs), set(i, ...) } */
export function makeAttendants(n = 4) {
  const at = Array.from({ length: n }, () => new THREE.Vector4()), act = Array.from({ length: n }, () => new THREE.Vector4());
  const PARS = `uniform vec4 uAt[${n}], uAct[${n}];\nattribute float who;`;
  const SETUP = 'int w = int(who + .5); vec4 spot = uAt[w], act = uAct[w];\nfloat swing = sin(act.x), walk = act.y, carry = act.z, seed = who * 2.1;';
  const PLACE = 'transformed = rotY(spot.z) * (transformed * spot.w) + vec3(spot.x, act.w, spot.y);';
  const hook = depth => sh => {
    sh.uniforms.uAt = { value: at }; sh.uniforms.uAct = { value: act };
    if (depth) {   // a sombra não calcula normais: só o lugar de cada um
      sh.uniforms.uTime = CLOCK; sh.uniforms.uCheer = CHEER;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${RIG_PARS}\n${PARS}`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>\n${SETUP}\n${PLACE}`);
      return;
    }
    rigShader(sh, PARS, SETUP);
    sh.vertexShader = sh.vertexShader.replace('objectNormal = R * objectNormal;', 'objectNormal = rotY(spot.z) * (R * objectNormal);')
      .replace('#include <project_vertex>', `${PLACE}\n#include <project_vertex>`);
  };
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, side: THREE.DoubleSide });
  mat.onBeforeCompile = hook(false); mat.customProgramCacheKey = () => 'stalls';
  const m = new THREE.Mesh(new THREE.BufferGeometry(), mat);
  m.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  m.customDepthMaterial.onBeforeCompile = hook(true); m.customDepthMaterial.customProgramCacheKey = () => 'stalls-depth';
  m.frustumCulled = false; m.castShadow = true;
  m.onBeforeRender = tickClock;
  return {
    mesh: m,
    setLooks(defs) {
      const geos = defs.map((d, i) => {
        const g = makeRareCustomer(d).geometry.clone();
        g.setAttribute('who', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(i), 1));
        return g;
      });
      m.geometry.dispose(); m.geometry = merge(geos);
    },
    /** scale 0 = escondido (barraca fechada) */
    set(i, x, z, yaw, scale, phase, walk, carry, hop) { at[i].set(x, z, yaw, scale); act[i].set(phase, walk, carry, hop); },
  };
}

const portraits = new Map();
/** Retrato 2D do raro para o álbum (dataURL); found=false devolve só a silhueta. */
export function rarePortrait(def, found = true) {
  const key = def.id + found;
  if (portraits.has(key)) return portraits.get(key);
  const cv = canvas(128), g = cv.getContext('2d'), ink = '#8aa3b8';
  const col = c => (found ? c : ink);
  const oval = (x, y, rx, ry, c, rot = 0) => { g.fillStyle = col(c); g.beginPath(); g.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2); g.fill(); };
  const box = (x, y, w, h, c, r = 4) => { g.fillStyle = col(c); g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };
  if (def.species === 'bear') [-1, 1].forEach(s => oval(64 + s * 29, 37, 13, 13, def.coat));
  oval(64, 112, 36, 30, def.coat); oval(64, 116, 22, 22, def.belly);
  oval(64, 62, 36, 34, def.coat);
  if (def.species === 'penguin') [-1, 1].forEach(s => oval(64 + s * 13, 64, 17, 20, def.belly));
  else oval(64, 75, 21, 15, def.belly);
  if (found) {
    [-1, 1].forEach(s => oval(64 + s * 15, 60, 4.5, 5.5, INK));
    if (def.species === 'penguin') { g.fillStyle = T.penguin.beak; g.beginPath(); g.moveTo(55, 70); g.lineTo(73, 70); g.lineTo(64, 82); g.fill(); }
    else oval(64, 70, 7, 5, INK);
  }
  box(36, 89, 56, 12, def.scarf, 6);
  const a = def.accColor;
  if (def.acc === 'pompom') { oval(64, 36, 30, 17, a); box(33, 37, 62, 9, '#fff6e6'); oval(64, 16, 10, 10, '#fff6e6'); }
  if (def.acc === 'bow') { [-1, 1].forEach(s => oval(64 + s * 16, 28, 15, 10, a, s * 0.35)); oval(64, 28, 6, 6, '#ffffff'); }
  if (def.acc === 'goggles') { box(29, 39, 70, 6, '#14264a', 3); [-1, 1].forEach(s => { oval(64 + s * 15, 42, 13, 11, a); oval(64 + s * 15, 42, 7, 6, '#eaffff'); }); }
  if (def.acc === 'straw') { oval(64, 37, 48, 10, a); box(44, 14, 40, 24, a, 12); box(44, 29, 40, 6, '#c2561a', 2); }
  if (def.acc === 'flower') { for (let i = 0; i < 5; i++) { const t = i * Math.PI * 2 / 5; oval(86 + Math.cos(t) * 11, 34 + Math.sin(t) * 11, 8, 8, '#ffffff'); } oval(86, 34, 7, 7, a); }
  if (def.acc === 'captain') { box(40, 13, 48, 22, '#f4f7fb', 10); box(42, 30, 44, 9, a, 2); box(44, 37, 40, 7, a, 4); oval(64, 27, 5, 5, '#ffc52e'); }
  if (def.acc === 'earmuffs') { g.strokeStyle = col('#14264a'); g.lineWidth = 6; g.beginPath(); g.arc(64, 60, 40, Math.PI, 0); g.stroke(); [-1, 1].forEach(s => oval(64 + s * 39, 62, 11, 15, a)); }
  if (def.acc === 'tophat') {
    box(46, 4, 36, 32, a, 4); box(34, 32, 60, 7, a, 3); box(46, 24, 36, 7, '#e4546f', 1);
    if (found) { g.strokeStyle = '#c8860f'; g.lineWidth = 3; [-1, 1].forEach(s => { g.beginPath(); g.arc(64 + s * 15, 60, 10, 0, Math.PI * 2); g.stroke(); }); }
  }
  const url = cv.toDataURL();
  portraits.set(key, url);
  return url;
}

/** Partículas de evento (neve / brilho / bolhas): 1 draw call, sem triângulos. Posições escritas por events.js. */
export function makeSnowfall(max) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(max * 3), 3));
  const cv = canvas(32), g = cv.getContext('2d'), gr = g.createRadialGradient(16, 16, 2, 16, 16, 15);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.65, 'rgba(255,255,255,.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 32, 32);
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ map: canvasTex(cv), size: 7, sizeAttenuation: false, transparent: true, depthWrite: false, toneMapped: false }));
  pts.frustumCulled = false; pts.visible = false;
  return pts;
}

// ---------- estações ----------
/** Buraco de pesca redondo no gelo: água escura, peixes rondando e borda de neve.
 *  { group, w, d, setAlert(level), setFill(k) }. Centro na origem do grupo. */
export function makeTank(w, d, fishCount = 160) {
  const group = new THREE.Group(), oval = new THREE.Group();
  oval.scale.z = d / w;
  group.add(oval);
  const R = w / 2, [deep, shallow] = config.world.water, [edge, chunkA, chunkB] = config.world.rim;
  const water = bake(new THREE.CircleGeometry(R * 0.88, 48).rotateX(-Math.PI / 2),
    (x, y, z, c) => { c.set(deep).lerp(_k.set(shallow), clamp01(Math.hypot(x, z) / (R * 0.88)) ** 2); });
  oval.add(mesh(water, vstd(0.18, { metalness: 0.25 }), 0, 0.04, 0));
  const rim = [torus(R * 0.865, 0.085, edge, { rx: Math.PI / 2, y: 0.07 }, 5, 40)];
  for (let i = 0; i < 34; i++) {
    const a = i / 34 * Math.PI * 2, r = R * (0.955 + (i % 3) * 0.018), sz = 0.22 + ((i * 7) % 5) * 0.028;
    rim.push(bake(new THREE.IcosahedronGeometry(sz, 1), i % 4 ? chunkA : chunkB, { sy: 0.55, x: Math.cos(a) * r, y: 0.07, z: Math.sin(a) * r }));
  }
  oval.add(mesh(merge(rim), vstd(0.85), 0, 0, 0, false));
  // peixes rondando à flor d'água
  const n = Math.round(fishCount / 2);
  const fish = new THREE.InstancedMesh(tankFishGeo, liveFishMat, n);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), c = new THREE.Color();
  const jumpers = [], JUMPERS = 6;   // os primeiros saltam de vez em quando
  for (let i = 0; i < n; i++) {
    const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * R * 0.68, depth = rnd();
    p.set(Math.cos(a) * r, 0.02 + depth * 0.09, Math.sin(a) * r);
    const yaw = Math.atan2(p.z, -p.x) + (rnd() - 0.5) * 0.7, size = 0.62 + rnd() * 0.24;
    q.setFromAxisAngle(Y, yaw);
    fish.setMatrixAt(i, m.compose(p, q, s.setScalar(size)));
    const b = 0.45 + depth * 0.65;
    fish.setColorAt(i, c.setRGB(b * 0.85, b, b * 1.05));
    if (i < JUMPERS) jumpers.push({ x: p.x, y: p.y, z: p.z, yaw, size, color: c.clone(), period: 2.7 + (i * 0.83) % 2.3, off: i * 0.97, high: 1.15 + (i % 3) * 0.3 });
  }
  fish.frustumCulled = false;
  // respingo na saída e na volta de cada salto: anel + gotas na mesma geometria (a escala em Y faz as gotas subirem e caírem)
  const splashParts = [bake(new THREE.RingGeometry(0.3, 0.42, 16).rotateX(-Math.PI / 2), '#ffffff')];
  for (let i = 0; i < 7; i++) {
    const a = i / 7 * Math.PI * 2 + (i % 2) * 0.3, r = 0.24 + (i % 3) * 0.08;
    splashParts.push(bake(new THREE.OctahedronGeometry(0.07), '#ffffff', { x: Math.cos(a) * r, y: 0.34 + (i % 3) * 0.16, z: Math.sin(a) * r }));
  }
  const ripples = new THREE.InstancedMesh(merge(splashParts),
    new THREE.MeshBasicMaterial({ color: 0xdff8ff, transparent: true, opacity: 0.75, depthWrite: false, toneMapped: false }), jumpers.length);
  ripples.frustumCulled = false; ripples.renderOrder = 2;
  const qp = new THREE.Quaternion(), X = new THREE.Vector3(1, 0, 0), white = new THREE.Color(1, 1, 1), JUMP = 0.85;
  fish.onBeforeRender = () => {
    const t = tickClock();
    fish.rotation.y = t * 0.12; fish.updateMatrixWorld();
    jumpers.forEach((j, i) => {
      const u = (t + j.off) % j.period, k = u / JUMP, up = k < 1 ? Math.sin(Math.PI * k) : 0;
      // avança no ar, com o focinho subindo e depois mergulhando
      const d = k < 1 ? (k - 0.5) * 0.7 : -0.35;
      p.set(j.x + Math.sin(j.yaw) * d * up, j.y + up * j.high, j.z + Math.cos(j.yaw) * d * up);
      q.setFromAxisAngle(Y, j.yaw).multiply(qp.setFromAxisAngle(X, k < 1 ? (k - 0.5) * 1.9 : 0));
      fish.setMatrixAt(i, m.compose(p, q, s.setScalar(j.size * (1 + up * 0.35))));
      fish.setColorAt(i, up ? white : j.color);
      const splash = k < 0.45 ? k / 0.45 : k >= 1 && k < 1.55 ? (k - 1) / 0.55 : -1;
      p.set(j.x, 0.13, j.z);
      const wide = splash < 0 || fish.count <= i ? 0 : 0.5 + splash * 1.2;
      ripples.setMatrixAt(i, m.compose(p, q.identity(), s.set(wide, wide && Math.sin(Math.PI * splash) * 1.1, wide)));
    });
    fish.instanceMatrix.needsUpdate = fish.instanceColor.needsUpdate = ripples.instanceMatrix.needsUpdate = true;
  };
  fish.add(ripples);
  oval.add(fish);
  // anel de alerta (só entra no desenho quando pisca)
  const am = new THREE.MeshBasicMaterial({ color: 0xff4a5e, transparent: true, opacity: 0, depthWrite: false, toneMapped: false });
  const alert = mesh(new THREE.RingGeometry(R * 0.82, R * 1.02, 48).rotateX(-Math.PI / 2), am, 0, 0.24, 0);
  alert.visible = false; alert.renderOrder = 2;
  oval.add(alert);
  return { group, w, d,
    setAlert(level) { alert.visible = level > 0.01; am.opacity = level * 0.85; },
    setFill(k) { const c2 = Math.round(n * clamp01(k)); if (fish.count !== c2) fish.count = c2; } };
}

/** Rótulo "n/max" (Sprite) para pairar sobre o buraco de pesca. { sprite, set(n, max, low) } */
export function makeTankLabel() {
  const cv = canvas(256, 96), g = cv.getContext('2d'), tex = canvasTex(cv);
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true, toneMapped: false }));
  sprite.scale.set(2.4, 0.9, 1); sprite.renderOrder = 10;
  let last = '';
  return { sprite, set(n, max, low = false) {
    const key = n + '/' + max + low;
    if (key === last) return; last = key;
    g.clearRect(0, 0, 256, 96);
    g.save(); g.shadowColor = 'rgba(0,0,0,.4)'; g.shadowBlur = 8; g.shadowOffsetY = 4;
    g.fillStyle = low ? '#cf3d63' : '#14264a'; g.beginPath(); g.roundRect(14, 14, 228, 68, 30); g.fill(); g.restore();
    g.strokeStyle = low ? '#ffc0ce' : '#6fe0d6'; g.lineWidth = 5; g.beginPath(); g.roundRect(14, 14, 228, 68, 30); g.stroke();
    rawIcon(g, 70, 48, 38);
    g.font = '900 40px Arial Black, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    g.lineWidth = 8; g.strokeStyle = low ? '#5a0f22' : '#0b1830'; g.strokeText(`${n}/${max}`, 156, 50);
    g.fillStyle = '#fff'; g.fillText(`${n}/${max}`, 156, 50);
    tex.needsUpdate = true;
  } };
}

let glowTex = null;
function getGlowTex() {
  if (!glowTex) {
    const cv = canvas(128), g = cv.getContext('2d'), gr = g.createRadialGradient(64, 64, 2, 64, 64, 62);
    gr.addColorStop(0, 'rgba(255,200,110,1)'); gr.addColorStop(0.35, 'rgba(255,120,30,.55)'); gr.addColorStop(1, 'rgba(255,80,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    glowTex = canvasTex(cv);
  }
  return glowTex;
}

/** Fogueira em buraco de pedras com brasas, toras, chamas animadas e grelha. { group, tick(time, level 0..1) }. */
export function makeFirePit() {
  const group = new THREE.Group();
  const parts = [];
  const shades = ['#7c879c', '#929db2', '#69748a', '#a7b1c4'];
  for (let i = 0; i < 11; i++) {
    const a = i / 11 * Math.PI * 2 + 0.2, r = 0.62 + (i % 2) * 0.05, sz = 0.15 + (i * 7 % 3) * 0.035;
    parts.push(bake(new THREE.IcosahedronGeometry(sz, 0), shades[i % 4], { sy: 0.7, ry: i, x: Math.cos(a) * r, y: 0.11, z: Math.sin(a) * r }));
    if (i % 3 === 0) parts.push(dome(sz * 0.8, '#f4fbff', { sy: 0.5, x: Math.cos(a) * r, y: 0.11 + sz * 0.5, z: Math.sin(a) * r }, 7, 3));
  }
  // toras cruzadas + grelha
  for (let i = 0; i < 3; i++) {
    parts.push(cyl(0.07, 0.08, 0.85, (x, y, z, c) => c.set(Math.abs(y) > 0.38 ? '#1d1512' : '#6a4228'), { rz: Math.PI / 2 - 0.15, ry: i * 1.05 + 0.3, y: 0.14 + (i % 2) * 0.05 }, 6));
  }
  parts.push(
    bake(new THREE.BoxGeometry(1.6, 0.06, 0.08), '#24395c', { y: 0.66 }),
    bake(new THREE.BoxGeometry(0.07, 0.6, 0.07), '#24395c', { x: -0.7, y: 0.33 }),
    bake(new THREE.BoxGeometry(0.07, 0.6, 0.07), '#24395c', { x: 0.7, y: 0.33 }),
  );
  group.add(mesh(merge(parts), vstd(0.9), 0, 0, 0, true));
  group.add(mesh(new THREE.CircleGeometry(0.58, 14).rotateX(-Math.PI / 2), std(0x2a1410, 1, { emissive: 0xff5a14, emissiveIntensity: 1.3 }), 0, 0.045, 0));
  const emb = [];
  for (let i = 0; i < 9; i++) { const a = i * 2.4, r = 0.15 + (i % 4) * 0.12; emb.push(bake(new THREE.BoxGeometry(0.1, 0.06, 0.1), i % 2 ? '#ffb23a' : '#ff6a1a', { ry: i, x: Math.cos(a) * r, y: 0.08, z: Math.sin(a) * r })); }
  group.add(mesh(merge(emb), new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false })));
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: getGlowTex(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, opacity: 0.6 }));
  glow.position.y = 0.07; glow.renderOrder = 3;
  group.add(glow);
  const fm = (c, o = 0.92) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, toneMapped: false, depthWrite: false });
  const f0 = mesh(new THREE.ConeGeometry(0.34, 0.8, 7), fm(0xe8421a, 0.85), 0, 0.4, 0);
  const f1 = mesh(new THREE.ConeGeometry(0.26, 0.7, 7), fm(0xff8a1f), 0, 0.4, 0);
  const f2 = mesh(new THREE.ConeGeometry(0.16, 0.5, 6), fm(0xffd45c), 0.1, 0.3, 0.05);
  const f3 = mesh(new THREE.ConeGeometry(0.08, 0.3, 5), fm(0xfff3b0), -0.08, 0.2, -0.04);
  group.add(f0, f1, f2, f3);
  return {
    group,
    tick(time, level = 0) {
      const k = 0.85 + level * 0.6, fl = 1 + Math.sin(time * 14) * 0.12, fl2 = 1 + Math.sin(time * 19 + 1) * 0.15;
      f0.scale.set(k * 1.05, k * fl2, k * 1.05); f0.position.y = 0.12 + 0.4 * k * fl2;
      f1.scale.set(k, k * fl, k); f1.position.y = 0.12 + 0.35 * k * fl; f1.rotation.y = time * 2;
      f2.scale.set(k, k * (2 - fl), k); f2.position.y = 0.1 + 0.25 * k * (2 - fl);
      f3.scale.set(k, k * fl2, k); f3.position.y = 0.08 + 0.15 * k * fl2;
      glow.material.opacity = 0.45 + level * 0.35 + Math.sin(time * 9) * 0.05;
    },
  };
}

/** Barracas de entrega: caixote raso de madeira clara com toldo listrado nos fundos (cor da fila). As `n` são uma malha
 *  só (1 desenho + 1 na sombra); devolve { mesh, set(i, x, z, sx, sy, alerta, ligada) }.
 *  { group, w, d, h, setAlert } */
export function makeCrates(n, w = 2.0, d = 1.4, h = 0.45) {
  const color = '#ffffff';   // o que leva a cor da fila é branco aqui e marcado com `tint`
  const paint = (g, v = 1) => { g.setAttribute('tint', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(v), 1)); return g; };
  const t = 0.1, fy = 0.06, wood = ['#efd3a6', '#e6c38f', '#f4dcb4', '#e9c998'];
  const bx = (bw, bh, bd, x, y, z, c) => rbox(bw, bh, bd, c, { x, y, z }, 0.025);
  const parts = [bx(w, 0.08, d, 0, fy + 0.04, 0, '#c9a06c')];
  for (let i = 0; i < 4; i++) parts.push(bx(w * 0.97, 0.01, d / 4 - 0.02, 0, fy + 0.085, -d / 2 + (i + 0.5) * d / 4, wood[i]));   // tábuas do fundo
  const sh = (h - fy) / 2;
  for (let k = 0; k < 2; k++) {
    const y = fy + sh * (k + 0.5), front = bx(w, sh - 0.01, t, 0, y, d / 2 - t / 2, k ? '#fff6e6' : color);
    parts.push(bx(w, sh - 0.01, t, 0, y, -d / 2 + t / 2, wood[k]), k ? front : paint(front),
      bx(t, sh - 0.01, d, -w / 2 + t / 2, y, 0, wood[k + 1]), bx(t, sh - 0.01, d, w / 2 - t / 2, y, 0, wood[(k + 3) % 4]));
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    parts.push(bx(0.16, h - fy + 0.02, 0.16, sx * (w / 2 - 0.08), fy + (h - fy) / 2, sz * (d / 2 - 0.08), '#b98a55'), bx(0.15, fy, 0.15, sx * (w / 2 - 0.1), fy / 2, sz * (d / 2 - 0.1), '#8a6238'));
  }
  // postes e toldo ficam ao fundo (-z) para não esconder os peixes da câmera
  const back = -d / 2 - 0.13;
  for (const sx of [-1, 1]) parts.push(cyl(0.055, 0.065, 1.7, '#8a6238', { x: sx * (w / 2 - 0.06), y: 0.85, z: back }, 7));
  const stripes = 7, sw = (w + 0.3) / stripes, ay = 1.68, az = back - 0.16, tilt = 0.42;
  for (let i = 0; i < stripes; i++) {
    const x = -(w + 0.3) / 2 + (i + 0.5) * sw, c = i % 2 ? '#fff6e6' : color;
    const pano = rbox(sw + 0.005, 0.07, 0.74, c, { rx: tilt, x, y: ay, z: az }, 0.02);
    const barrado = bake(new THREE.CylinderGeometry(sw / 2, sw / 2, 0.05, 8, 1, false, -Math.PI / 2, Math.PI), c, { rx: Math.PI / 2, x, y: ay - 0.16, z: az + 0.34 });
    parts.push(...(i % 2 ? [pano, barrado] : [paint(pano), paint(barrado)]));
  }
  parts.push(capsule(0.08, w + 0.2, config.world.capColor, { rz: Math.PI / 2, y: ay + 0.19, z: az - 0.33 }, 3, 7));   // neve no alto do toldo (país: ripa colorida)
  // placa da frente: a comida pronta em 3D sobre um medalhão, fundida na barraca (sem draw extra)
  const py = fy + sh + 0.03;
  parts.push(cyl(0.25, 0.25, 0.035, '#14264a', { rx: Math.PI / 2, y: py, z: d / 2 + 0.012 }, 20), torus(0.248, 0.022, '#ffffff', { y: py, z: d / 2 + 0.032 }, 5, 24),
    cookedFishGeo.clone().rotateY(Math.PI / 2).rotateX(Math.PI / 2).scale(0.38, 0.38, 0.38).translate(-0.015, py, d / 2 + 0.06));
  for (const p of parts) if (!p.attributes.tint) paint(p, 0);
  const geo = merge(parts), alert = new THREE.InstancedBufferAttribute(new Float32Array(n), 1);
  geo.setAttribute('aAlert', alert);
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide });
  mat.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float tint, aAlert;\nvarying float vAlert;')
      .replace('#include <color_vertex>', '#include <color_vertex>\n#ifdef USE_INSTANCING_COLOR\n  vColor.rgb = color.rgb * mix(vec3(1.0), instanceColor.rgb, tint);\n#endif\nvAlert = aAlert;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vAlert;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(0.9, 0.005, 0.005) * vAlert;');
  };
  mat.customProgramCacheKey = () => 'stall';
  const im = new THREE.InstancedMesh(geo, mat, n), zero = new THREE.Matrix4().makeScale(0, 0, 0), m = new THREE.Matrix4(), col = new THREE.Color();
  for (let i = 0; i < n; i++) { im.setMatrixAt(i, zero); im.setColorAt(i, col.set(T.scarves[i % T.scarves.length][0])); }
  im.castShadow = true; im.frustumCulled = false;
  return {
    mesh: im,
    /** sx/sy = pulinho da venda; level 0..1 pisca vermelho; on=false esconde */
    set(i, x, z, sx, sy, level, on) {
      im.setMatrixAt(i, on ? m.makeScale(sx, sy, sx).setPosition(x, 0, z) : zero); im.instanceMatrix.needsUpdate = true;
      if (alert.array[i] !== level) { alert.array[i] = level; alert.needsUpdate = true; }
    },
  };
}

/** Bancada quadrada onde entram os ingredientes, com cada item da receita desenhado no tampo e a quantidade dele.
 *  kinds = ['raw', ...matérias-primas]. Metade de trás: desenho e número (quem entrega não tapa); da frente: as pilhas.
 *  1 desenho (tampo e laterais na mesma malha). { group, h, slot(k, i, out) = lugar do i-ésimo item da pilha k,
 *  set({ k: n }), setAlert(0..1) } */
export function makeCounter(kinds, size = 2.6, h = 0.3) {
  const S = 512, H = S + 64, cv = canvas(S, H), g = cv.getContext('2d'), tex = canvasTex(cv), n = kinds.length, cell = S / n;
  // o tampo usa a parte de cima do canvas; as laterais usam a faixa branca de baixo, tingida pela cor do vértice
  const flat = geo => { const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.5, 32 / H); return geo; };
  const top = new THREE.PlaneGeometry(size, size).rotateX(-Math.PI / 2), uv = top.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setY(i, (64 + uv.getY(i) * S) / H);
  const side = (w, ht, d, c, x, y, z) => flat(rbox(w, ht, d, c, { x, y, z }, 0.02));
  const parts = [bake(top, '#ffffff', { y: h + 0.004 }), flat(bake(new THREE.BoxGeometry(size, h - 0.06, size), (x, y, z, c) => c.set(z > size / 2 - 0.01 ? '#d69a5c' : '#b47c44'), { y: (h - 0.06) / 2 + 0.06 }))];
  for (const k of [-1, 1]) parts.push(side(size + 0.1, 0.07, 0.09, '#ff8a3d', 0, h, k * (size / 2 + 0.005)), side(0.09, 0.07, size - 0.08, '#2a86b8', k * (size / 2 + 0.005), h, 0));   // friso
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push(side(0.2, 0.1, 0.2, '#2a86b8', sx * (size / 2 - 0.12), 0.05, sz * (size / 2 - 0.12)));   // pés
  const mat = new THREE.MeshBasicMaterial({ map: tex, vertexColors: true, toneMapped: false });
  const group = new THREE.Group();
  group.add(new THREE.Mesh(merge(parts), mat));

  let last = null;
  function set(counts) {
    const key = kinds.map(k => counts[k] ?? 0).join('|');
    if (key === last) return;
    last = key;
    g.fillStyle = '#ffffff'; g.fillRect(0, S, S, 64);
    g.fillStyle = '#f2d6a4'; g.fillRect(0, 0, S, S);
    g.strokeStyle = 'rgba(150,100,45,.35)'; g.lineWidth = 3;
    for (let y = 102; y < S; y += 102) { g.beginPath(); g.moveTo(0, y); g.lineTo(S, y); g.stroke(); }   // tábuas
    kinds.forEach((k, i) => {
      const x = i * cell, v = counts[k] ?? 0, one = n === 1;
      g.fillStyle = 'rgba(120,75,30,.2)'; g.beginPath(); g.roundRect(x + 14, S * 0.56, cell - 28, S * 0.4, 26); g.fill();   // onde a pilha fica
      g.fillStyle = v > 0 ? '#14264a' : '#cf3d63'; g.strokeStyle = v > 0 ? '#6fe0d6' : '#ffc0ce'; g.lineWidth = 9;
      g.beginPath(); g.roundRect(x + 10, S * 0.02, cell - 20, S * 0.49, 30); g.fill(); g.stroke();
      const cx = one ? S * 0.3 : x + cell / 2, cy = one ? S * 0.265 : S * 0.18, r = one ? 104 : Math.min(66, cell / 2 - 18);
      disc(g, cx, cy, r, '#fff6e6', null);
      if (k === 'raw') rawIcon(g, cx, cy, r * 0.9); else cropIcon(g, k, cx, cy, r * 0.82);
      g.fillStyle = '#ffffff'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = `900 ${one ? 170 : 104}px Arial Black, Arial, sans-serif`;
      g.fillText(String(v), one ? S * 0.69 : x + cell / 2, one ? S * 0.28 : S * 0.4, one ? S * 0.5 : cell - 30);
    });
    tex.needsUpdate = true;
  }
  set({});
  return {
    group, h, set,
    /** pilha do item k: coluna própria, atrás do desenho */
    slot(k, i, out) {
      const cols = n === 1 ? 3 : 1, rows = n === 1 ? 3 : 2, per = cols * rows, j = i % per;
      return out.set(group.position.x - size / 2 + (kinds.indexOf(k) + 0.5) * size / n + (j % cols - (cols - 1) / 2) * 0.74,
        h + 0.09 + Math.floor(i / per) * 0.13, group.position.z + size * 0.26 + (Math.floor(j / cols) - (rows - 1) / 2) * 0.3);
    },
    setAlert(level) { mat.color.setRGB(1, 1 - level * 0.45, 1 - level * 0.45); },
  };
}

/** junta a esteira `b` nos mesmos dois desenhos de `a` (faixa com faixa, carcaça com carcaça); `b.pointAt` continua valendo */
export function joinConveyor(a, b) {
  a.group.children.forEach((m, i) => { m.geometry = merge([m.geometry, b.group.children[i].geometry]); });
  return a;
}

/** Ladrilho redondo de gelo no chão, com ícone, número e rótulo.
 *  style 'blue' | 'gray' (compra) | 'red' | 'locked' | 'max' (setStyle troca depois).
 *  set({ style, sub, text, coin }): ladrilho de melhoria, com a linha "Nv x/máx"; só redesenha quando muda.
 *  Devolve { group, size, setText, setStyle, set }. */
export function makePad(icon, text = '', style = 'blue', size = 2.2, label = '') {
  const S = 256, cv = canvas(S), g = cv.getContext('2d');
  const tex = canvasTex(cv);
  const group = new THREE.Group();
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(size, size).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false }));
  plane.position.y = 0.03;
  group.add(plane);
  const PAL = {
    blue: { fill: '#1d9fb0', hi: '#4fd0d4', edge: '#dcfbff', num: '#ffffff', numLine: '#0a3f52' },
    gray: { fill: '#1d3158', hi: '#3a5c8c', edge: '#cdeeff', num: '#ffd85a', numLine: '#0b1830' },
    red: { fill: '#cf3d63', hi: '#f06d88', edge: '#ffd5de', num: '#ffffff', numLine: '#5a0f22' },
    locked: { fill: '#66738c', hi: '#8b98ae', edge: '#c3ccda', num: '#eef2f8', numLine: '#2b3446' },
    max: { fill: '#a8740a', hi: '#eebb3c', edge: '#fff3b0', num: '#ffffff', numLine: '#5a3a00' },
  };
  let txt = text, lv = null, withCoin = true, key = '';
  // texto centrado que encolhe até caber em `w`
  const fit = (str, x, y, px, w, font = 'Arial Black, Arial, sans-serif') => {
    g.font = `900 ${px}px ${font}`;
    const k = Math.min(px, Math.floor(px * w / g.measureText(str).width));
    g.font = `900 ${k}px ${font}`;
    g.strokeText(str, x, y); g.fillText(str, x, y);
  };
  function draw() {
    const pal = PAL[style], C = S / 2;
    g.clearRect(0, 0, S, S);
    g.globalAlpha = style === 'locked' ? 0.7 : 1;
    g.save(); g.shadowColor = 'rgba(10,30,60,.45)'; g.shadowBlur = 12; g.shadowOffsetY = 6;
    disc(g, C, C - 3, 119, pal.edge, null); g.restore();
    const gr = g.createRadialGradient(C - 30, C - 50, 10, C, C, 118); gr.addColorStop(0, pal.hi); gr.addColorStop(1, pal.fill);
    disc(g, C, C - 3, 108, gr, null);
    // lascas de gelo na borda
    g.strokeStyle = 'rgba(255,255,255,.3)'; g.lineWidth = 4; g.lineCap = 'round';
    for (let i = 0; i < 6; i++) {
      const a = i * Math.PI / 3 + 0.3;
      g.beginPath(); g.moveTo(C + Math.cos(a) * 107, C - 3 + Math.sin(a) * 107); g.lineTo(C + Math.cos(a + 0.12) * 86, C - 3 + Math.sin(a + 0.12) * 86); g.stroke();
    }
    g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 7; g.beginPath(); g.arc(C, C - 3, 98, Math.PI * 1.1, Math.PI * 1.35); g.stroke();
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    const ic = ICONS[icon];
    if (label) {   // faixa na largura toda do ladrilho: o nome fica legível mesmo pequeno
      g.font = '900 34px Arial, sans-serif';
      const px = Math.min(34, Math.floor(34 * 222 / g.measureText(label).width));
      g.font = `900 ${px}px Arial, sans-serif`;
      const bw = g.measureText(label).width + 24;
      g.fillStyle = 'rgba(8,20,44,.9)'; g.beginPath(); g.roundRect(C - bw / 2, 34, bw, 44, 18); g.fill();
      g.fillStyle = '#fff'; g.fillText(label, C, 58);
    }
    if (lv != null) {   // melhoria: ícone, nível e preço (ou requisito / MÁX)
      g.globalAlpha = style === 'locked' ? 0.45 : 1;
      ic?.(g, C, 105, 30);
      g.globalAlpha = 1;
      g.lineWidth = 7; g.strokeStyle = pal.numLine; g.fillStyle = '#fff';
      fit(lv, C, 147, 34, 190);
      g.lineWidth = 10; g.fillStyle = pal.num;
      if (withCoin) {
        g.font = '900 52px Arial Black, Arial, sans-serif';
        const tw = g.measureText(String(txt)).width, x0 = C - (tw + 44) / 2;
        coinShape(g, x0 + 19, 190, 19);
        g.textAlign = 'left'; g.strokeText(String(txt), x0 + 44, 192); g.fillStyle = pal.num; g.fillText(String(txt), x0 + 44, 192);
      } else fit(String(txt), C, 190, style === 'max' ? 52 : 30, 168);
      g.textAlign = 'center';
    } else if (txt !== '') {
      ic?.(g, C, label ? 115 : 100, 40);
      g.font = '900 60px Arial Black, Arial, sans-serif';
      const str = String(txt), tw = g.measureText(str).width, x0 = C - (tw + 48) / 2;
      coinShape(g, x0 + 21, 187, 21);
      g.lineWidth = 11; g.strokeStyle = pal.numLine; g.textAlign = 'left';
      g.strokeText(str, x0 + 48, 189); g.fillStyle = pal.num; g.fillText(str, x0 + 48, 189);
    } else ic?.(g, C, C + (label ? 14 : -2), label ? 62 : 76);
    tex.needsUpdate = true;
  }
  draw();
  return {
    group, size, setText(t) { txt = t; draw(); }, setStyle(st) { if (st !== style) { style = st; draw(); } },
    set(o) {
      const k = `${o.style}|${o.sub}|${o.text}`;
      if (k === key) return;
      key = k; style = o.style; lv = o.sub; txt = o.text; withCoin = o.coin;
      draw();
    },
  };
}

/** Forno-iglu de pedra com boca de fogo, chaminé e cata-vento que gira cozinhando. { group, valve, tick(time, level) } (frente = +z). */
export function makeOven() {
  const group = new THREE.Group();
  const stones = ['#aab6ca', '#c3cddc', '#97a3ba', '#b6c1d3'];
  const parts = [
    cyl(0.93, 0.98, 0.14, '#6d7890', { y: 0.07 }, 20),
    dome(0.76, '#3a4258', { y: 0.12 }, 18, 6),                       // miolo escuro (rejunte)
  ];
  let k = 0;
  [[0.14, 14], [0.38, 12], [0.6, 10], [0.8, 6]].forEach(([y, n], row) => {
    const r = Math.sqrt(Math.max(0.05, 0.86 * 0.86 - y * y)) - 0.06, tilt = -Math.asin(y / 0.9);
    for (let i = 0; i < n; i++) {
      const a = (i + (row % 2) * 0.5) / n * Math.PI * 2;
      if (row < 2 && Math.cos(a) > 0.8) continue;   // abre a boca do forno
      const g = chamferBox(Math.PI * 2 * r / n * 0.93, 0.23, 0.17, 0.05);
      g.rotateX(tilt); g.translate(0, y + 0.1, r); g.rotateY(a);
      parts.push(bake(g, stones[k++ % stones.length]));
    }
  });
  parts.push(
    ball(0.44, '#f4fbff', { sy: 0.34, y: 0.98 }, 14, 8),             // neve no topo
    torus(0.43, 0.11, '#c3cddc', { z: 0.76, y: 0.18 }, 6, 20),       // arco da boca (metade de baixo fica na base)
    rbox(0.98, 0.1, 0.22, '#6d7890', { y: 0.15, z: 0.82 }, 0.03),
    cyl(0.12, 0.15, 0.75, '#8b97ae', { x: 0.45, y: 1.05, z: -0.25 }, 9),
    cyl(0.17, 0.17, 0.08, '#ff8a5b', { x: 0.45, y: 1.45, z: -0.25 }, 9),
    cyl(0.025, 0.025, 0.3, '#24395c', { x: 0.45, y: 1.62, z: -0.25 }, 5),
  );
  group.add(mesh(merge(parts), vstd(0.85), 0, 0, 0, true));
  const fm = new THREE.MeshBasicMaterial({ color: 0xff8a1f, toneMapped: false });
  const fire = mesh(new THREE.CircleGeometry(0.36, 18, 0, Math.PI), fm, 0, 0.2, 0.775);
  group.add(fire);
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.4), new THREE.MeshBasicMaterial({ map: getGlowTex(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, opacity: 0.55 }));
  glow.position.set(0, 0.36, 0.95); glow.renderOrder = 3;
  group.add(glow);
  const valve = new THREE.Group(); valve.position.set(0.45, 1.8, -0.22);
  const vparts = [
    ...[0, 1, 2, 3].map(i => { const a = i * Math.PI / 2; return ball(0.13, i % 2 ? '#ffd04a' : '#1f9c94', { sx: 1.5, sy: 0.6, sz: 0.25, rz: a, x: Math.cos(a) * 0.19, y: Math.sin(a) * 0.19 }, 8, 6); }),
    ball(0.07, '#ff8a5b', { z: 0.03 }, 8, 6),
  ];
  valve.add(mesh(merge(vparts), vstd(0.5)));   // sem sombra: 1 draw a menos por forno
  group.add(valve);
  return {
    group, valve,
    tick(time, level = 0) {   // level: 1 cozinhando, 0 aceso, -1 apagado (sem lenha)
      const on = level > 0, off = level < 0;
      valve.rotation.z = on ? time * 4 : valve.rotation.z;
      fm.color.setHex(off ? 0x1c2130 : on ? 0xffb02f : 0xe0701a);
      fire.scale.y = 1 + (on ? Math.sin(time * 18) * 0.08 : 0);
      glow.material.opacity = off ? 0 : (on ? 0.75 : 0.45) + Math.sin(time * 8) * 0.05;
    },
  };
}

// ---- fogo de cada chef nos países (mesma interface { group, tick(time, level) } da fogueira/forno) ----
const stonesRing = (parts, r, shades) => {
  for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2 + 0.3; parts.push(bake(new THREE.IcosahedronGeometry(0.15 + (i % 3) * 0.025, 0), shades[i % shades.length], { sy: 0.7, ry: i, x: Math.cos(a) * r, y: 0.1, z: Math.sin(a) * r })); }
};
// cada construtor enche `parts` (fixo) e devolve { flame: [x,y,z,escala] | null, food: [[x,y,z,escala]...] } (comida à mostra ao preparar)
const KITCHENS = {
  brasil(parts, up) {   // tacho de fritura; melhorado: fogão a lenha de tijolo com dois tachos
    const pan = (x, y, r) => parts.push(
      bake(new THREE.SphereGeometry(r, 16, 5, 0, Math.PI * 2, Math.PI * 0.6, Math.PI * 0.4), '#4a5066', { x, y: y + r * 0.31 }),
      bake(new THREE.CircleGeometry(r * 0.92, 18).rotateX(-Math.PI / 2), '#f0a92c', { x, y: y - 0.02 }),
      torus(r * 0.95, 0.04, '#2a2f40', { rx: Math.PI / 2, x, y }, 5, 20));
    if (!up) {
      stonesRing(parts, 0.7, ['#b9825a', '#a56f4a', '#cf9a6a']);
      pan(0, 0.72, 0.66);
      for (let i = 0; i < 3; i++) { const a = i * Math.PI * 2 / 3 + 0.5; parts.push(cyl(0.045, 0.055, 0.66, '#2a2f40', { x: Math.cos(a) * 0.55, y: 0.33, z: Math.sin(a) * 0.55 }, 6)); }
      return { flame: [0, 0.05, 0.1, 1.15], food: [[-0.17, 0.75, -0.08, 0.5], [0.2, 0.75, 0.15, 0.45]] };
    }
    parts.push(rbox(1.75, 0.66, 1.05, '#c4663f', { y: 0.33 }, 0.05), rbox(1.85, 0.08, 1.15, '#e8d8c0', { y: 0.69 }, 0.03), rbox(0.6, 0.36, 0.06, '#2a1410', { y: 0.24, z: 0.52 }, 0.02),
      cyl(0.13, 0.16, 0.9, '#c4663f', { x: 0.7, y: 1.1, z: -0.42 }, 9), cyl(0.18, 0.18, 0.08, '#3fae6a', { x: 0.7, y: 1.58, z: -0.42 }, 9));
    for (const y of [0.18, 0.46]) for (const x of [-0.62, 0.62]) parts.push(rbox(0.42, 0.03, 0.02, '#f0c8a8', { x, y, z: 0.53 }, 0.005));
    for (const x of [-0.42, 0.42]) pan(x, 0.98, 0.4);
    return { flame: [0, 0.08, 0.5, 0.6], food: [[-0.42, 0.99, 0, 0.45], [0.42, 0.99, 0, 0.45]] };
  },
  japao(parts, up) {   // bancada de corte, sem fogo; melhorada: cortina e lanternas
    parts.push(rbox(1.75, 0.11, 0.98, '#e8bd7c', { y: 0.7 }, 0.03), rbox(1.62, 0.3, 0.86, '#7a4a30', { y: 0.5 }, 0.04));
    for (const x of [-0.72, 0.72]) for (const z of [-0.34, 0.34]) parts.push(cyl(0.07, 0.08, 0.4, '#5a3a2a', { x, y: 0.2, z }, 7));
    parts.push(rbox(0.72, 0.05, 0.6, '#f8e8c8', { x: -0.42, y: 0.78 }, 0.015), rawFishGeo.clone().scale(0.62, 0.62, 0.62).rotateY(Math.PI / 2).translate(-0.42, 0.87, 0),
      rbox(0.4, 0.02, 0.09, '#e8eef6', { ry: 0.25, x: -0.36, y: 0.82, z: 0.36 }, 0.005), rbox(0.18, 0.05, 0.08, '#3a2a22', { ry: 0.25, x: -0.07, y: 0.82, z: 0.29 }, 0.015),
      cyl(0.25, 0.21, 0.2, '#a86f3c', { x: 0.55, y: 0.86, z: -0.18 }, 14), dome(0.22, '#fffaf0', { sy: 0.55, x: 0.55, y: 0.95, z: -0.18 }, 12, 4),
      torus(0.23, 0.025, '#5a3a2a', { rx: Math.PI / 2, x: 0.55, y: 0.83, z: -0.18 }, 4, 14));
    if (up) {
      for (const x of [-0.95, 0.95]) parts.push(cyl(0.05, 0.06, 1.9, '#7a3a34', { x, y: 0.95, z: -0.5 }, 7), ball(0.17, '#e8485a', { sy: 1.25, x, y: 1.68, z: -0.36 }, 10, 8), cyl(0.09, 0.09, 0.06, '#2a1a18', { x, y: 1.9, z: -0.36 }, 8));
      parts.push(rbox(2.1, 0.09, 0.09, '#7a3a34', { y: 1.92, z: -0.5 }, 0.02));
      for (let i = 0; i < 5; i++) parts.push(rbox(0.33, 0.46, 0.03, '#2b3f8c', { x: -0.72 + i * 0.36, y: 1.65, z: -0.5 }, 0.01), ball(0.07, '#fffaf0', { sz: 0.25, x: -0.72 + i * 0.36, y: 1.66, z: -0.475 }, 8, 6));
    }
    return { flame: null, food: [[0.34, 0.86, 0.2, 0.55]] };
  },
  italia(parts, up) {   // forno a lenha de tijolo (desde o começo); melhorado: faixa nas três cores e chaminé alta
    parts.push(cyl(0.95, 1.0, 0.48, '#c9b996', { y: 0.24 }, 18), dome(0.78, '#8a3f2c', { y: 0.48 }, 18, 6));
    const bricks = ['#c96a45', '#d9804f', '#b4573a'];
    let k = 0;
    [[0.13, 14], [0.37, 12], [0.58, 9], [0.74, 5]].forEach(([y, n], row) => {
      const r = Math.sqrt(Math.max(0.05, 0.86 * 0.86 - y * y)) - 0.07, tilt = -Math.asin(y / 0.9);
      for (let i = 0; i < n; i++) {
        const a = (i + (row % 2) * 0.5) / n * Math.PI * 2;
        if (row < 2 && Math.cos(a) > 0.8) continue;   // boca do forno
        const g = new THREE.BoxGeometry(Math.PI * 2 * r / n * 0.92, 0.21, 0.15);
        g.rotateX(tilt); g.translate(0, y + 0.48, r); g.rotateY(a);
        parts.push(bake(g, bricks[k++ % 3]));
      }
    });
    parts.push(bake(new THREE.CircleGeometry(0.34, 16, 0, Math.PI), '#2a1410', { y: 0.52, z: 0.79 }), bake(new THREE.TorusGeometry(0.37, 0.075, 5, 14, Math.PI), '#e8dcc0', { y: 0.52, z: 0.8 }),
      rbox(0.98, 0.09, 0.36, '#e8dcc0', { y: 0.48, z: 0.92 }, 0.03),
      cyl(0.12, 0.15, up ? 0.85 : 0.55, '#c9b996', { x: 0.4, y: up ? 1.42 : 1.27, z: -0.25 }, 9), cyl(0.17, 0.17, 0.08, '#c65a3a', { x: 0.4, y: up ? 1.88 : 1.58, z: -0.25 }, 9));
    if (up) ['#2f8f4e', '#f1ead8', '#d93a2f'].forEach((c, i) => parts.push(rbox(0.32, 0.14, 0.04, c, { x: (i - 1) * 0.32, y: 0.24, z: 0.99 }, 0.01)));
    return { flame: [0, 0.54, 0.83, 0.55], food: [[0, 0.56, 1.02, 0.52]] };
  },
  mexico(parts, up) {   // chapa sobre pedras; melhorada: fogão de barro com azulejos e chapa maior
    const plate = (y, r) => parts.push(cyl(r, r * 0.96, 0.08, '#454b5e', { y }, 20), torus(r, 0.035, '#2a2f40', { rx: Math.PI / 2, y: y + 0.04 }, 4, 22));
    if (!up) {
      stonesRing(parts, 0.72, ['#b5533c', '#d98a55', '#9a4a38']);
      for (let i = 0; i < 3; i++) { const a = i * Math.PI * 2 / 3 + 0.5; parts.push(rbox(0.2, 0.5, 0.2, '#9a4a38', { ry: -a, x: Math.cos(a) * 0.56, y: 0.25, z: Math.sin(a) * 0.56 }, 0.05)); }
      plate(0.55, 0.72);
      return { flame: [0, 0.04, 0.3, 1.05], food: [[-0.25, 0.64, -0.05, 0.55], [0.27, 0.64, 0.12, 0.55]] };
    }
    parts.push(rbox(1.75, 0.6, 1.08, '#d98a55', { y: 0.3 }, 0.09), rbox(0.55, 0.32, 0.06, '#2a1410', { y: 0.22, z: 0.53 }, 0.02),
      cyl(0.14, 0.18, 0.95, '#d98a55', { x: 0.68, y: 1.05, z: -0.42 }, 9), cyl(0.2, 0.2, 0.08, '#2fa39a', { x: 0.68, y: 1.55, z: -0.42 }, 9));
    for (let i = 0; i < 8; i++) parts.push(rbox(0.18, 0.12, 0.03, ['#2fa39a', '#f4f0e0', '#e0407a'][i % 3], { x: -0.72 + i * 0.206, y: 0.5, z: 0.545 }, 0.01));
    plate(0.66, 0.66);
    return { flame: [0, 0.07, 0.51, 0.55], food: [[-0.24, 0.75, -0.08, 0.55], [0.26, 0.75, 0.12, 0.55]] };
  },
};
let flameGeo = null;
/** Posto de preparo de um chef: fogueira/forno de gelo, ou o do país (3 a 4 desenhos). */
export function makeStation(upgraded) {
  if (!PAIS) return upgraded ? makeOven() : makeFirePit();
  const group = new THREE.Group(), parts = [];
  const K = KITCHENS[PAIS](parts, upgraded);
  group.add(mesh(merge(parts), vstd(0.85, { side: THREE.DoubleSide }), 0, 0, 0, true));
  let flame = null, glow = null;
  if (K.flame) {
    flameGeo ||= merge([cone(0.2, 0.52, '#e8421a', { y: 0.26 }, 7), cone(0.13, 0.42, '#ff8a1f', { x: 0.19, y: 0.21 }, 6), cone(0.13, 0.38, '#ff8a1f', { x: -0.18, y: 0.19 }, 6), cone(0.09, 0.34, '#ffd45c', { y: 0.17, z: 0.13 }, 6)]);
    const [x, y, z, s] = K.flame;
    flame = mesh(flameGeo, new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }), x, y, z);
    glow = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: getGlowTex(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, opacity: 0.5 }));
    glow.position.y = 0.06; glow.renderOrder = 3;
    flame.scale.setScalar(s);
    group.add(flame, glow);
  }
  const food = mesh(merge(K.food.map(([x, y, z, s]) => cookedFishGeo.clone().scale(s, s, s).translate(x, y, z))), cookedFishMat);
  food.visible = false;
  group.add(food);
  return {
    group,
    tick(time, level = 0) {   // level: 1 preparando, 0 à espera, -1 sem lenha
      food.visible = level > 0;
      food.position.y = level > 0 ? Math.abs(Math.sin(time * 9)) * 0.06 : 0;
      if (!flame) return;
      flame.visible = level >= 0;
      const s = K.flame[3] * (level > 0 ? 1.15 : 0.75);
      flame.scale.set(s, s * (1 + Math.sin(time * 14) * 0.16), s);
      glow.material.opacity = level < 0 ? 0 : (level > 0 ? 0.7 : 0.4) + Math.sin(time * 9) * 0.05;
    },
  };
}

/** Copos de caldo de cana nas mãos de quem sai (Brasil): 1 desenho. count=0 inicial. */
export function makeCupInstances(max) {
  const geo = merge([cyl(0.11, 0.085, 0.24, '#c4e45a', {}, 9), cyl(0.114, 0.111, 0.04, '#f2ffd0', { y: 0.1 }, 9), cyl(0.014, 0.014, 0.26, '#e4475f', { rz: -0.3, x: 0.05, y: 0.18 }, 5)]);
  const im = new THREE.InstancedMesh(geo, vstd(0.45, { emissive: 0x1c2a06, emissiveIntensity: 0.5 }), max);
  im.count = 0; im.frustumCulled = false;
  return im;
}

/** Esteira ao longo de `path` [{x,z}...]. { group, setStyle('blue'|'hazard' = rápida), scroll(offset), length, pointAt(s,out) }. */
export function makeConveyor(path, width = 1.3, lift = 0) {
  const group = new THREE.Group();
  const mkTex = (fast) => cachedTex('belt' + fast, () => {
    const cv = canvas(128), g = cv.getContext('2d');
    g.fillStyle = fast ? '#3d4a70' : '#56789c'; g.fillRect(0, 0, 128, 128);   // borracha fosca: o que salta aos olhos é a comida
    for (let x = 0; x < 128; x += 16) {   // gomos de borracha: sulco escuro e quina clara
      g.fillStyle = 'rgba(10,25,60,.28)'; g.fillRect(x, 0, 4, 128);
      g.fillStyle = 'rgba(255,255,255,.09)'; g.fillRect(x + 4, 0, 3, 128);
    }
    g.fillStyle = 'rgba(10,25,60,.35)'; g.fillRect(0, 0, 128, 9); g.fillRect(0, 119, 128, 9);
    g.strokeStyle = fast ? 'rgba(255,207,82,.85)' : 'rgba(214,240,255,.55)'; g.lineWidth = 9; g.lineCap = 'round'; g.lineJoin = 'round';
    for (const x of fast ? [24, 76] : [50]) { g.beginPath(); g.moveTo(x, 40); g.lineTo(x + 26, 64); g.lineTo(x, 88); g.stroke(); }
    return canvasTex(cv, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping });
  });
  const top = lift > 0 ? lift + 0.12 : 0.17, hw = width / 2 - 0.1, rw = 0.1, R = 0.1;
  // caminho com os cantos (90°) arredondados; cada ponto guarda a distância percorrida s
  const pts = path.map(p => new THREE.Vector3(p.x, 0, p.z)), line = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) {
    const P = pts[i], d1 = P.clone().sub(pts[i - 1]), d2 = pts[i + 1].clone().sub(P);
    const t = Math.min(width * 0.58, d1.length() / 2, d2.length() / 2);
    d1.normalize(); d2.normalize();
    const a = P.clone().addScaledVector(d1, -t), c = a.clone().addScaledVector(d2, t);
    const va = a.clone().sub(c), vb = P.clone().addScaledVector(d2, t).sub(c);
    for (let k = 0; k <= 18; k++) { const th = k / 18 * Math.PI / 2; line.push(c.clone().addScaledVector(va, Math.cos(th)).addScaledVector(vb, Math.sin(th))); }   // cantos lisos (setas sem serrilhar)
  }
  line.push(pts[pts.length - 1]);
  const way = [];
  let length = 0;
  for (let i = 0; i < line.length; i++) {
    if (i) { const d = line[i].distanceTo(line[i - 1]); if (d < 1e-4) continue; length += d; }
    way.push({ p: line[i], s: length });
  }
  // direção e lateral de cada ponto
  way.forEach((w, i) => {
    const d = way[Math.min(way.length - 1, i + 1)].p.clone().sub(way[Math.max(0, i - 1)].p).normalize();
    Object.assign(w, { x: w.p.x, z: w.p.z, dx: d.x, dz: d.z });
  });
  /** fita ao longo do caminho: liga o ponto lateral a = [desvio, y] ao b = [desvio, y]; y null = altura da amostra */
  const strip = (list, a, b, color) => {
    const pos = [], uv = [], idx = [];
    list.forEach((w, i) => {
      for (const [o, y] of [a, b]) pos.push(w.x - w.dz * o, y ?? w.y, w.z + w.dx * o);
      uv.push(w.s / width, 0, w.s / width, 1);
      if (i) { const v = i * 2 - 2; idx.push(v, v + 1, v + 2, v + 2, v + 1, v + 3); }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return color ? bake(g, color) : g;
  };
  // faixa: parte reta em cima e, nas pontas, dando a volta por cima do rolete
  const A = way[0], Z = way[way.length - 1], wrap = (w, sign) => [1, 2, 3, 4, 5].map(k => {
    const th = k / 5 * Math.PI * 0.75;
    return { x: w.x + sign * w.dx * R * Math.sin(th), z: w.z + sign * w.dz * R * Math.sin(th), dx: w.dx, dz: w.dz, y: top - R * (1 - Math.cos(th)), s: w.s + sign * R * th };
  });
  const run = [...wrap(A, -1).reverse(), ...way.map(w => ({ ...w, y: top })), ...wrap(Z, 1)];
  const beltMat = new THREE.MeshStandardMaterial({ map: mkTex(false).clone(), roughness: 0.75, side: THREE.DoubleSide, emissive: 0xffffff, emissiveIntensity: 0.06 });
  beltMat.map.needsUpdate = true; beltMat.emissiveMap = beltMat.map;
  const belt = new THREE.Mesh(strip(run, [-hw, null], [hw, null]), beltMat);
  belt.receiveShadow = true;
  // carcaça: bordas, roletes com eixo, apoios (tudo fundido: 1 draw)
  const parts = [], base = lift > 0 ? top - 0.17 : 0, lip = top + 0.075, o = hw + rw;
  for (const k of [-1, 1]) {
    parts.push(strip(way, [k * hw, lip], [k * o, lip], '#cdeeff'));                                        // friso claro
    parts.push(k > 0 ? strip(way, [o, lip], [o, base], '#2b4470') : strip(way, [-o, base], [-o, lip], '#2b4470'));   // lado de fora
    parts.push(k > 0 ? strip(way, [hw, top - 0.02], [hw, lip], '#5b7bb0') : strip(way, [-hw, lip], [-hw, top - 0.02], '#5b7bb0'));
  }
  if (lift > 0) parts.push(strip(way, [o, base], [-o, base], '#1d3158'));                                  // fundo
  for (const [w, sign] of [[A, -1], [Z, 1]]) {
    const ry = Math.atan2(-w.dz, w.dx), at = (y, color, r, len, seg) => cyl(r, r, len, color, { rx: Math.PI / 2, ry, x: w.x, y, z: w.z }, seg);
    parts.push(at(top - R, '#9aa8c0', R - 0.012, width + 0.07, 12), at(top - R, '#ff9a48', 0.045, width + 0.15, 8));
    for (const k of [-1, 1]) parts.push(ball(0.07, '#cdeeff', { sy: 0.8, x: w.x - w.dz * k * (hw + rw / 2), y: lip - 0.015, z: w.z + w.dx * k * (hw + rw / 2) }, 8, 6),
      rbox(0.1, lip - base, rw + 0.012, '#2b4470', { ry: -Math.atan2(w.dz, w.dx), x: w.x - w.dz * k * (hw + rw / 2), y: (lip + base) / 2 - 0.01, z: w.z + w.dx * k * (hw + rw / 2) }, 0.02));
  }
  const n = Math.max(1, Math.round((length - 0.4) / 1.5));
  for (let k = 0; k <= n; k++) {   // apoios igualmente espaçados
    const s = 0.2 + (length - 0.4) * k / n;
    let i = 1;
    while (i < way.length - 1 && way[i].s < s) i++;
    const a = way[i - 1], b = way[i], f = clamp01((s - a.s) / (b.s - a.s)), x = a.x + (b.x - a.x) * f, z = a.z + (b.z - a.z) * f;
    const dx = (b.x - a.x) / (b.s - a.s), dz = (b.z - a.z) / (b.s - a.s), ry = -Math.atan2(dz, dx);
    for (const side of [-1, 1]) {
      const off = side * (lift > 0 ? hw + 0.02 : o + 0.03), px = x - dz * off, pz = z + dx * off;
      if (lift > 0) parts.push(cyl(0.055, 0.075, base, '#24395c', { x: px, y: base / 2, z: pz }, 8), rbox(0.2, 0.05, 0.2, '#5b7bb0', { ry, x: px, y: 0.025, z: pz }, 0.02));
      else parts.push(rbox(0.22, 0.1, 0.13, '#5b7bb0', { ry, x: px, y: 0.05, z: pz }, 0.025));
    }
    if (lift > 0) parts.push(rbox(0.07, 0.06, 2 * hw, '#24395c', { ry, x, y: base * 0.4, z }, 0.015));   // travessa
  }
  group.add(belt, mesh(merge(parts), vstd(0.7, { side: THREE.DoubleSide }), 0, 0, 0, lift > 0));
  return {
    group, length,
    setStyle(st) { const t = mkTex(st === 'hazard').clone(); t.needsUpdate = true; beltMat.map = beltMat.emissiveMap = t; },
    scroll(off) { beltMat.map.offset.x = -off / width; },
    pointAt(s, out) {
      let i = 1;
      while (i < way.length - 1 && way[i].s < s) i++;
      const a = way[i - 1], b = way[i];
      return out.lerpVectors(a.p, b.p, clamp01((s - a.s) / (b.s - a.s)));
    },
  };
}

/** Plaquinhas com a contagem de cada tipo carregado, sob o jogador. { sprite, set([[n, cor], ...]) } (até 4) */
export function makeCountBadge() {
  const cv = canvas(600), g = cv.getContext('2d');
  cv.height = 160;
  const tex = canvasTex(cv);
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true, toneMapped: false }));
  sprite.scale.set(3, 0.8, 1); sprite.renderOrder = 10;
  let last = '';
  return { sprite, set(list) {
    const key = list.join('|');
    if (key === last) return; last = key;
    g.clearRect(0, 0, cv.width, cv.height);
    g.font = '900 62px Arial Black, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const step = Math.min(140, cv.width / list.length), half = step * 0.455;   // até 6 tipos nas costas
    list.forEach(([n, color], i) => {
      const cx = cv.width / 2 + (i - (list.length - 1) / 2) * step;
      g.save(); g.shadowColor = 'rgba(0,0,0,.4)'; g.shadowBlur = 8; g.shadowOffsetY = 4;
      g.fillStyle = color; g.beginPath(); g.roundRect(cx - half, 38, half * 2, 86, 40); g.fill(); g.restore();
      g.strokeStyle = '#6fe0d6'; g.lineWidth = 7; g.beginPath(); g.roundRect(cx - half, 38, half * 2, 86, 40); g.stroke();
      g.fillStyle = '#fff'; g.fillText(String(n), cx, 84);
    });
    tex.needsUpdate = true;
  } };
}

let checkMat = null;
/** Check (Sprite) para sobre o chef. */
export function makeCheck() {
  if (!checkMat) {
    const cv = canvas(128), g = cv.getContext('2d');
    g.save(); g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 8; g.shadowOffsetY = 3;
    disc(g, 64, 62, 54, '#1f9c94', null); g.restore();
    g.strokeStyle = '#fff'; g.lineWidth = 14; g.lineCap = 'round'; g.lineJoin = 'round';
    g.beginPath(); g.moveTo(36, 64); g.lineTo(56, 84); g.lineTo(92, 42); g.stroke();
    checkMat = new THREE.SpriteMaterial({ map: canvasTex(cv), depthTest: false, transparent: true, toneMapped: false });
  }
  const s = new THREE.Sprite(checkMat); s.scale.set(0.7, 0.7, 1); s.renderOrder = 10;
  return s;
}

/** InstancedMesh de partículas (faíscas, cor por instância) para flashes/explosões. */
export function makeParticles(max) {
  const im = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.13, 0), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }), max);
  im.count = 0; im.frustumCulled = false;
  return im;
}

/** Seta 3D do tutorial: aponta para baixo (ponta em y=0 do grupo), com contorno escuro. `size` = altura total. */
export function makeArrow(color = 0xff8a5b, size = 1.1) {
  // cabeça (pirâmide invertida) e haste; o contorno é uma cópia inflada em volta do próprio centro, com as faces
  // viradas. Tudo numa malha só (1 draw): sem teste de profundidade, os triângulos do contorno saem antes dos do miolo.
  const mk = k => [new THREE.ConeGeometry(0.5 * k, 0.7 * k, 4).rotateX(Math.PI).rotateY(Math.PI / 4).translate(0, 0.35, 0), new THREE.BoxGeometry(0.32 * k, 0.55 * k, 0.32 * k).translate(0, 0.98, 0)];
  const inside = g => {
    for (const { array, itemSize: n, count } of Object.values(g.attributes)) {
      for (let i = 0; i < count; i += 3) for (let k = 0; k < n; k++) { const a = (i + 1) * n + k, b = (i + 2) * n + k; [array[a], array[b]] = [array[b], array[a]]; }
    }
    return g;
  };
  const geo = merge([...mk(1.28).map(g => inside(bake(g, '#14264a'))), ...mk(1).map(g => bake(g, color))]);
  const arrow = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, depthTest: false }));
  arrow.renderOrder = 20;
  const g = new THREE.Group();
  g.add(arrow);
  g.scale.setScalar(size / 1.25);
  return g;
}

/** Anel de flash (Mesh unitário, escale e opacidade via material). */
export function makeFlashRing(color = 0x4aa8ff) {
  return new THREE.Mesh(new THREE.RingGeometry(0.7, 1, 40).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
}

// ---------- moedas e marcações ----------
let coinGeo = null;
/** Par de moedas empilhadas (um item da pilha). */
function getCoinGeo() {
  if (!coinGeo) {
    const C = T.coin, parts = [];
    for (const [x, y, z] of [[0, 0, 0], [0.035, 0.095, -0.02]]) {
      parts.push(
        cyl(0.27, 0.27, 0.085, C.rim, { x, y, z }, 10),
        bake(new THREE.CircleGeometry(0.235, 10), C.gold, { rx: -Math.PI / 2, x, y: y + 0.044, z }),
      );
    }
    for (let i = 0; i < 3; i++) parts.push(bake(new THREE.PlaneGeometry(0.24, 0.045), C.shine, { rx: -Math.PI / 2, ry: i * Math.PI / 3, x: 0.035, y: 0.141 + i * 0.001, z: -0.02 }));
    coinGeo = merge(parts);
  }
  return coinGeo;
}
const coinMat = () => vstd(0.35, { metalness: 0.35, emissive: 0x6a4500, emissiveIntensity: 0.6 });
/** Moeda dourada (Mesh). */
export function makeBill() { return new THREE.Mesh(getCoinGeo(), coinMat()); }
/** InstancedMesh de moedas espalhadas no chão. */
export function makeBillInstances(max) {
  const im = new THREE.InstancedMesh(getCoinGeo(), coinMat(), max);
  im.count = 0; im.frustumCulled = false;
  return im;
}

// ---------- baú das moedas e caixa registradora ----------
/** plaquinha (Sprite) com texto e, se `coin`, a moeda ao lado; redesenha só quando muda */
function makeTag(sx = 1.5) {
  const cv = canvas(256, 80), g = cv.getContext('2d'), tex = canvasTex(cv);
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true, toneMapped: false }));
  sprite.scale.set(sx, sx * 80 / 256, 1); sprite.renderOrder = 9;
  let last = null;
  return { sprite, set(text, coin = true) {
    if (text === last) return; last = text;
    g.clearRect(0, 0, 256, 80);
    g.font = '900 46px Arial Black, Arial, sans-serif'; g.textBaseline = 'middle'; g.textAlign = 'left';
    const tw = g.measureText(text).width, cw = coin ? 52 : 0, w = Math.min(252, tw + cw + 36), x0 = 128 - (tw + cw) / 2;
    g.fillStyle = 'rgba(20,38,74,.94)'; g.beginPath(); g.roundRect(128 - w / 2, 6, w, 68, 30); g.fill();
    g.strokeStyle = '#ffcb3d'; g.lineWidth = 5; g.stroke();
    if (coin) coinShape(g, x0 + 22, 40, 22);
    g.fillStyle = '#fff'; g.fillText(text, x0 + cw, 43);
    tex.needsUpdate = true;
  } };
}

let chestGeo = null;
function getChestGeo() {
  if (chestGeo) return chestGeo;
  const bx = (w, h, d, x, y, z, c) => rbox(w, h, d, c, { x, y, z }, 0.025);
  const W = 0.92, D = 0.6, H = 0.42, ICE = '#9fdcf0';
  const box = [bx(W, 0.08, D, 0, 0.08, 0, '#8a6238')];
  for (let k = 0; k < 2; k++) {
    const y = 0.12 + 0.15 * (k + 0.5), c = k ? '#c98f52' : '#b47c44';
    box.push(bx(W, 0.14, 0.08, 0, y, D / 2 - 0.04, c), bx(W, 0.14, 0.08, 0, y, -D / 2 + 0.04, c), bx(0.08, 0.14, D, -W / 2 + 0.04, y, 0, c), bx(0.08, 0.14, D, W / 2 - 0.04, y, 0, c));
  }
  for (const x of [-0.3, 0.3]) box.push(bx(0.09, H, D + 0.03, x, H / 2 + 0.04, 0, ICE));   // cintas de gelo
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) box.push(ball(0.09, '#f4fbff', { sy: 0.6, x: sx * 0.42, y: 0.05, z: sz * 0.27 }, 7, 5));   // pés de neve
  // tampa: origem na dobradiça (fundo), cresce para +z
  const lid = [bx(W + 0.04, 0.1, D + 0.04, 0, 0.05, D / 2, '#c98f52'), bx(W - 0.1, 0.09, D - 0.14, 0, 0.13, D / 2, '#a86f3a')];
  for (const x of [-0.3, 0.3]) lid.push(bx(0.09, 0.14, D + 0.06, x, 0.1, D / 2, ICE));
  lid.push(capsule(0.05, W - 0.35, '#f4fbff', { rz: Math.PI / 2, y: 0.19, z: D / 2 - 0.08 }, 3, 7), bx(0.14, 0.16, 0.05, 0, 0.02, D + 0.03, T.coin.gold));
  const gold = [];
  for (let i = 0; i < 11; i++) gold.push(cyl(0.11, 0.11, 0.035, i % 2 ? T.coin.gold : T.coin.shine, { rx: (i % 3 - 1) * 0.3, rz: (i % 4 - 1.5) * 0.18, x: (i % 4 - 1.5) * 0.18, y: 0.36 + (i % 3) * 0.035, z: (Math.floor(i / 4) - 1) * 0.14 }, 9));
  // as moedas vão fundidas na caixa (a tampa fechada as cobre): um desenho a menos por baú
  return (chestGeo = { box: merge([...box, ...gold]), lid: merge(lid), D, H });
}
/** Baú de madeira e gelo. { group, set(tampa 0..1, temMoedas, texto) } */
export function makeChests(n) {
  const G = getChestGeo(), mat = vstd(0.75), zero = new THREE.Matrix4().makeScale(0, 0, 0);
  const boxes = new THREE.InstancedMesh(G.box, mat, n), lids = new THREE.InstancedMesh(G.lid, mat, n);
  for (const im of [boxes, lids]) { im.frustumCulled = false; for (let i = 0; i < n; i++) im.setMatrixAt(i, zero); }
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  return { meshes: [boxes, lids], make(i) {
    const group = new THREE.Group(), tag = makeTag(1.5); tag.sprite.position.set(0, 1.25, 0);
    group.add(tag.sprite);
    contact(group, 1.5);   // sombra de contato no lugar da sombra projetada
    return { group, set(open, full, text) {
      const at = group.position;
      boxes.setMatrixAt(i, m.makeTranslation(at.x, at.y, at.z)); boxes.instanceMatrix.needsUpdate = true;
      lids.setMatrixAt(i, m.compose(p.set(at.x, at.y + G.H + 0.03, at.z - G.D / 2), q.setFromEuler(e.set(-1.7 * open, 0, 0)), one)); lids.instanceMatrix.needsUpdate = true;
      tag.sprite.visible = full;
      if (full) tag.set(text);
    } };
  } };
}

/** Atendente da caixa (lontra de boné e colete próprios): braços num pivô só, para digitar e comemorar. { group, tick(dt), cheer() } */
function makeClerk() {
  const K = config.register.clerk, O = T.otter, group = new THREE.Group(), body = new THREE.Group(), arms = new THREE.Group();
  const cap = [dome(0.2, K.vest, { sy: 0.8, y: 1.17 }), rbox(0.22, 0.035, 0.18, K.vest, { y: 1.19, z: 0.22 }, 0.012), ball(0.045, T.coin.gold, { y: 1.25, z: 0.18 }, 8, 6)];
  body.add(alive(mesh(rigged(otterParts(K.vest, cap, false)), null, 0, 0, 0, false)));
  contact(group, 1.0);
  arms.position.set(0, 0.72, 0.08);   // ombros
  arms.add(mesh(merge([-1, 1].flatMap(s => [
    capsule(0.065, 0.26, O.fur, { rx: Math.PI / 2, x: s * 0.22, z: 0.18 }, 2, 6),
    ball(0.085, O.tail, { x: s * 0.2, z: 0.38 }, 8, 6),
  ])), vstd(0.75)));
  body.add(arms);
  group.add(body);
  group.position.set(K.x, 0, K.z); group.rotation.y = K.ry; group.scale.setScalar(K.scale);
  let t = 0, joy = 0;
  return { group,
    cheer() { joy = K.cheer; },
    tick(dt) {
      t += dt; joy = Math.max(0, joy - dt);
      const up = Math.min(1, joy * 6);   // 0 digitando, 1 de braços erguidos
      body.position.y = up * Math.abs(Math.sin(t * 11)) * 0.18;
      arms.rotation.set(-0.2 - up * 1.7, 0, (1 - up) * Math.sin(t * K.typeSpeed) * 0.22);   // o balanço alterna as patas
      arms.scale.x = 1 + up * 0.7;   // abre os braços para não sumirem dentro da cabeça
    } };
}

/** Caixa registradora de gelo sobre um balcão, com atendente. { group, mouthY, ring(), tick(dt) } */
export function makeRegister() {
  const bx = (w, h, d, x, y, z, c, o = {}) => rbox(w, h, d, c, { x, y, z, ...o }, 0.04);
  const parts = [
    bx(1.3, 0.55, 0.85, 0, 0.32, 0, '#c98f52'), bx(1.42, 0.08, 0.97, 0, 0.63, 0, '#f4dcb4'), bx(1.34, 0.1, 0.89, 0, 0.06, 0, '#8a6238'),
    bx(0.95, 0.3, 0.6, 0, 0.82, 0, '#8fd8ea'), bx(0.82, 0.08, 0.34, 0, 1.0, 0.09, '#2a86b8', { rx: 0.4 }),   // corpo e teclado
    bx(0.62, 0.3, 0.14, 0, 1.17, -0.2, '#2a86b8'), bx(0.5, 0.18, 0.02, 0, 1.18, -0.12, '#fff6e6'),             // visor
    bx(0.8, 0.14, 0.05, 0, 0.8, 0.31, '#e9f8ff'),   // gaveta
    capsule(0.06, 0.55, '#f4fbff', { rz: Math.PI / 2, y: 1.36, z: -0.2 }, 3, 7),
    cyl(0.04, 0.04, 0.26, '#8a6238', { x: 0.54, y: 0.88, z: 0 }, 7), ball(0.085, '#e4546f', { x: 0.54, y: 1.03, z: 0 }),   // alavanca
  ];
  for (let i = 0; i < 8; i++) parts.push(cyl(0.045, 0.045, 0.05, i % 3 ? '#fff6e6' : '#ff8a5b', { rx: 0.4, x: (i % 4 - 1.5) * 0.18, y: 1.06 - Math.floor(i / 4) * 0.055, z: 0.04 + Math.floor(i / 4) * 0.13 }, 8));
  parts.push(cyl(0.16, 0.16, 0.04, T.coin.gold, { rx: Math.PI / 2, y: 0.33, z: 0.45 }, 14));
  const group = new THREE.Group(), body = mesh(merge(parts), vstd(0.6), 0, 0, 0, true);
  const clerk = makeClerk();
  group.add(body, clerk.group);
  let kick = 0;
  return { group, mouthY: 1.15,
    ring() { kick = 1; clerk.cheer(); },
    tick(dt) { kick = Math.max(0, kick - dt * 6); body.scale.set(1 + kick * 0.06, 1 - kick * 0.08, 1 + kick * 0.06); clerk.tick(dt); } };
}

let ringTex = null;
/** Anel indicando zona de interação (Mesh, y=0.02, centrado na origem). */
export function makeZoneRing(radius, color = 0xffffff) {
  if (!ringTex) {
    const cv = canvas(128), g = cv.getContext('2d');
    g.fillStyle = 'rgba(255,255,255,.12)'; g.beginPath(); g.arc(64, 64, 58, 0, Math.PI * 2); g.fill();
    g.shadowColor = '#fff'; g.shadowBlur = 8; g.strokeStyle = 'rgba(255,255,255,.95)'; g.lineWidth = 6; g.setLineDash([22, 14]);
    g.beginPath(); g.arc(64, 64, 56, 0, Math.PI * 2); g.stroke();
    ringTex = canvasTex(cv);
  }
  const s = radius * 2 * (64 / 60);
  return new THREE.Mesh(
    new THREE.PlaneGeometry(s, s).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: ringTex, color, transparent: true, opacity: 0.8, depthWrite: false, toneMapped: false })
  ).translateY(0.02);
}

// ---------- desafios ----------
/** Barra de paciência (Sprite). set(0..1): verde-água -> amarelo -> vermelho; redesenha só quando muda 1/24. */
export function makePatienceBar() {
  const cv = canvas(128, 24), g = cv.getContext('2d'), tex = canvasTex(cv);
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthWrite: false, depthTest: false, toneMapped: false }));
  sprite.scale.set(1.15, 0.22, 1); sprite.renderOrder = 5;
  let last = -1;
  return { sprite, set(f) {
    const n = Math.ceil(clamp01(f) * 24);
    if (n === last) return;
    last = n;
    g.clearRect(0, 0, 128, 24);
    g.fillStyle = 'rgba(11,24,48,.85)'; g.beginPath(); g.roundRect(0, 0, 128, 24, 12); g.fill();
    g.fillStyle = n > 12 ? '#5fe0c0' : n > 6 ? '#ffd04a' : '#ff5a72';
    if (n) { g.beginPath(); g.roundRect(4, 4, Math.max(12, 120 * n / 24), 16, 8); g.fill(); }
    tex.needsUpdate = true;
  } };
}

let logGeoCache = null;
const getLogGeo = () => (logGeoCache ||= merge([
  cyl(0.14, 0.14, 0.62, '#7a4a30', { rz: Math.PI / 2 }, 8),
  ...[-1, 1].map(s => bake(new THREE.CircleGeometry(0.135, 8), '#efcb94', { ry: s * Math.PI / 2, x: s * 0.312 })),
]));
/** Tora carregável (Mesh, kind 'wood'). */
export function makeLog() { const m = new THREE.Mesh(getLogGeo(), vstd(0.9)); m.userData.kind = 'wood'; return m; }

/** Pilha de toras (fonte infinita) com neve por cima: geometria fundida, 1 draw. */
export function makeWoodpile() {
  const parts = [];
  [[5, 0], [4, 1], [3, 2], [2, 3]].forEach(([n, layer]) => {
    for (let i = 0; i < n; i++) parts.push(getLogGeo().clone().rotateY(Math.PI / 2).scale(1, 1, 1.8).translate((i - (n - 1) / 2) * 0.29, 0.15 + layer * 0.25, 0));
  });
  const cap = config.world.capColor;
  for (const s of [-1, 1]) parts.push(cyl(0.08, 0.1, 1.1, '#24395c', { x: s * 0.85, y: 0.55 }, 7), ball(0.11, cap, { sy: 0.6, x: s * 0.85, y: 1.12 }, 7, 5));
  parts.push(capsule(0.09, 0.3, cap, { sy: 0.55, rz: Math.PI / 2, y: 1.03 }, 3, 7));
  const group = new THREE.Group();
  group.add(mesh(merge(parts), vstd(0.9), 0, 0, 0, true));
  return { group };
}

/** Placa "tora N/max" sobre o forno (Sprite). set(n, max): vermelho quando vazio. */
export function makeWoodLabel() {
  const cv = canvas(192, 72), g = cv.getContext('2d'), tex = canvasTex(cv);
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthWrite: false, toneMapped: false }));
  sprite.scale.set(1.5, 0.56, 1);
  let last = '';
  return { sprite, set(n, max) {
    const key = n + '/' + max;
    if (key === last) return;
    last = key;
    g.clearRect(0, 0, 192, 72);
    g.fillStyle = n < 1 ? '#cf3d63' : n <= 3 ? '#e8801f' : 'rgba(20,38,74,.85)'; g.beginPath(); g.roundRect(4, 4, 184, 64, 26); g.fill();
    g.fillStyle = '#9a6240'; g.beginPath(); g.roundRect(18, 26, 44, 22, 11); g.fill();
    g.fillStyle = '#efcb94'; g.beginPath(); g.ellipse(60, 37, 8, 11, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#fff'; g.font = '900 34px Arial Black, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(key, 128, 38);
    tex.needsUpdate = true;
  } };
}

/** Lenhador (lontra de colete violeta e gorro de orelhas), toras nas costas (InstancedMesh). { group, body, setCarry(n) } */
export function makeLumberjack() {
  const group = new THREE.Group(), body = new THREE.Group();
  group.add(body);
  const red = '#df3f6e';
  const hat = [dome(0.23, red, { sy: 0.9, y: 1.14 }), ball(0.06, '#fff6e6', { y: 1.37 }, 6, 5),
    ...[-1, 1].map(s => rbox(0.06, 0.18, 0.14, red, { x: s * 0.23, y: 1.08 }, 0.02))];
  const pile = new THREE.InstancedMesh(getLogGeo(), vstd(0.9), 8);
  pile.count = 0; pile.frustumCulled = false;
  body.add(alive(mesh(rigged(otterParts(T.otter.vestLumber, hat)), null, 0, 0, 0, false), 0.75, () => pile.count > 0), pile);
  contact(group, 1.0);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(0.8, 0.8, 0.8), p = new THREE.Vector3();
  return { group, body, setCarry(n) {
    for (let i = 0; i < n; i++) pile.setMatrixAt(i, m.compose(p.set(0, 0.5 + i * 0.2, -0.46), q, s));
    pile.count = n; pile.instanceMatrix.needsUpdate = true;
  } };
}

// ---------- balões e emojis (Sprites, materiais em cache) ----------
const bubbleMats = new Map();
/** Balão 'full' (chef descansando): peixe assado com a faixa "CHEIO". */
function fullBubble() {
  const cv = canvas(192), g = cv.getContext('2d');
  g.save(); g.shadowColor = 'rgba(10,30,60,.35)'; g.shadowBlur = 8; g.shadowOffsetY = 4;
  g.fillStyle = '#14264a'; g.beginPath(); g.roundRect(12, 10, 168, 132, 46); g.fill();
  g.beginPath(); g.moveTo(68, 136); g.lineTo(96, 182); g.lineTo(124, 136); g.fill();
  g.restore();
  g.strokeStyle = '#6fe0d6'; g.lineWidth = 7; g.beginPath(); g.roundRect(12, 10, 168, 132, 46); g.stroke();
  cookedIcon(g, 98, 55, 42);
  g.fillStyle = '#ffe27a'; g.font = '900 46px Arial Black, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('CHEIO', 96, 110, 150);
  return new THREE.SpriteMaterial({ map: canvasTex(cv), depthWrite: false, toneMapped: false });
}
/** Balão: 'fish' (branco, peixe laranja) | 'alert' (vermelho, "!" + peixe cru). Sprite ~0.9. */
export function makeBubble(icon = 'fish') {
  const s = new THREE.Sprite(bubbleMaterial(icon));
  s.scale.set(0.9, 0.9, 1);
  return s;
}
/** Material do balão: 'fish' | 'fish2' | 'fish3' (peixe + "xN") | 'vip1'..'vip3' (dourado, estrela + peixe + "xN") | 'alert' | 'nowood' ("!" + tora). */
export function bubbleMaterial(icon) {
  if (icon === 'full' && !bubbleMats.has(icon)) bubbleMats.set(icon, fullBubble());
  if (!bubbleMats.has(icon)) {
    const cv = canvas(192), g = cv.getContext('2d'), crop = icon.startsWith('crop:') ? icon.slice(5) : null, red = icon === 'alert' || icon === 'nowood' || !!crop, vip = icon.startsWith('vip'), n = +icon.slice(-1) || 1;
    g.save(); g.shadowColor = 'rgba(10,30,60,.35)'; g.shadowBlur = 8; g.shadowOffsetY = 4;
    g.fillStyle = red ? '#df3f6e' : vip ? '#ffd04a' : '#f4fdff'; g.strokeStyle = red ? '#8e1f42' : vip ? '#b97b00' : '#7fd0d6'; g.lineWidth = 6; g.lineJoin = 'round';
    g.beginPath(); g.roundRect(12, 10, 168, 132, 62); g.fill();
    g.beginPath(); g.moveTo(68, 136); g.lineTo(96, 182); g.lineTo(124, 136); g.fill();
    g.restore();
    g.beginPath(); g.roundRect(12, 10, 168, 132, 62); g.stroke();
    if (red) {
      g.fillStyle = '#fff'; g.font = '900 96px Arial Black, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('!', 52, 80);
      if (icon === 'alert') rawIcon(g, 118, 78, 42);
      else if (crop) { disc(g, 118, 76, 46, '#fff6e6', null); cropIcon(g, crop, 118, 76, 38); }
      else {
        g.fillStyle = '#7a4a30'; g.beginPath(); g.roundRect(78, 58, 72, 38, 19); g.fill();
        g.fillStyle = '#efcb94'; g.beginPath(); g.ellipse(148, 77, 13, 19, 0, 0, Math.PI * 2); g.fill();
      }
    } else if (n > 1 || vip) {
      cookedIcon(g, 70, 82, 50);
      g.font = '900 54px Arial Black, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
      g.lineWidth = 9; g.strokeStyle = vip ? '#7a4a00' : '#a83a12'; g.strokeText('x' + n, 136, 84);
      g.fillStyle = '#fff'; g.fillText('x' + n, 136, 84);
      if (vip) starShape(g, 156, 28, 22);
    } else cookedIcon(g, 92, 78, 62);
    if (!red && n > 1 && config.combo) cupShape(g, 36, 40, 26);   // Brasil: o caldo vai junto
    bubbleMats.set(icon, new THREE.SpriteMaterial({ map: canvasTex(cv), depthWrite: false, toneMapped: false }));
  }
  return bubbleMats.get(icon);
}
/** Estrela dourada de 5 pontas (canvas). */
function starShape(g, cx, cy, r) {
  g.save(); g.lineJoin = 'round'; g.lineWidth = r * 0.22; g.strokeStyle = '#a86400'; g.fillStyle = '#fff3a0';
  g.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r; g[i ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); }
  g.closePath(); g.fill(); g.stroke(); g.restore();
}

const emojiMats = new Map();
// Rostos desenhados em canvas (não dependem de fonte). Chave = caractere usado em config.emojis.
function drawFace(g, kind) {
  const C = 80, R = 66;
  const faces = {
    angry: ['#ffa24a', '#e8421a'], tired: ['#ffe27a', '#f0a622'], rage: ['#ff6a55', '#c91f1f'],
  };
  const [c1, c2] = faces[kind];
  g.save(); g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 8; g.shadowOffsetY = 4;
  const gr = g.createRadialGradient(C - 18, C - 24, 8, C, C, R); gr.addColorStop(0, c1); gr.addColorStop(1, c2);
  g.fillStyle = gr; g.beginPath(); g.arc(C, C, R, 0, Math.PI * 2); g.fill(); g.restore();
  g.strokeStyle = '#7a1a0a'; g.lineWidth = 4; g.beginPath(); g.arc(C, C, R, 0, Math.PI * 2); g.stroke();
  g.lineCap = 'round'; g.lineJoin = 'round';
  const eye = (x, y) => { g.fillStyle = '#fff'; g.beginPath(); g.ellipse(x, y, 13, 15, 0, 0, Math.PI * 2); g.fill(); g.fillStyle = '#1a1010'; g.beginPath(); g.arc(x + (x < C ? 3 : -3), y + 3, 6.5, 0, Math.PI * 2); g.fill(); };
  g.strokeStyle = '#2a1008'; g.lineWidth = 8;
  if (kind === 'tired') {
    g.lineWidth = 7;
    g.beginPath(); g.moveTo(40, 66); g.lineTo(58, 74); g.lineTo(40, 82); g.stroke();
    g.beginPath(); g.moveTo(120, 66); g.lineTo(102, 74); g.lineTo(120, 82); g.stroke();
    g.beginPath(); g.ellipse(80, 108, 11, 8, 0, 0, Math.PI * 2); g.fillStyle = '#7a2a12'; g.fill();
    g.fillStyle = 'rgba(255,255,255,.95)'; g.strokeStyle = '#9fb3c8'; g.lineWidth = 3;
    for (const [x, y, r] of [[128, 118, 12], [142, 106, 9], [140, 128, 8]]) { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); g.stroke(); }
  } else {
    eye(56, 74); eye(104, 74);
    g.beginPath(); g.moveTo(38, 48); g.lineTo(70, 62); g.moveTo(122, 48); g.lineTo(90, 62); g.stroke();
    if (kind === 'angry') { g.lineWidth = 7; g.beginPath(); g.arc(80, 122, 20, Math.PI * 1.15, Math.PI * 1.85); g.stroke(); }
    else {
      g.fillStyle = '#2a0a0a'; g.beginPath(); g.roundRect(48, 106, 64, 28, 8); g.fill();
      g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.moveTo(58, 106); g.lineTo(58, 134); g.moveTo(80, 106); g.lineTo(80, 134); g.moveTo(102, 106); g.lineTo(102, 134); g.stroke();
    }
  }
}
/** Emoji flutuante (Sprite): 😠 raiva, 😮‍💨 cansaço, 🤬 fúria — desenhados em canvas. */
export function makeEmoji(char = '😮‍💨') {
  if (!emojiMats.has(char)) {
    const cv = canvas(160), g = cv.getContext('2d');
    if (char === '⭐') { g.save(); g.shadowColor = 'rgba(255,200,0,.9)'; g.shadowBlur = 18; starShape(g, 80, 84, 66); g.restore(); }
    else drawFace(g, char.includes('💨') ? 'tired' : char === '🤬' ? 'rage' : 'angry');
    emojiMats.set(char, new THREE.SpriteMaterial({ map: canvasTex(cv), depthWrite: false, toneMapped: false }));
  }
  const s = new THREE.Sprite(emojiMats.get(char));
  s.scale.set(0.75, 0.75, 1);
  return s;
}

// ---------- matérias-primas dos países (crops.js): ícones, plantas, feixes, canteiros, ferramentas e colhedora ----------
const octa = (r, c, o) => bake(new THREE.OctahedronGeometry(r, 0), c, o);
const ico = (r, c, o) => bake(new THREE.IcosahedronGeometry(r, 0), c, o);
const box = (w, h, d, c, o) => bake(new THREE.BoxGeometry(w, h, d), c, o);
const cropMat = () => vstd(0.75, { emissive: 0x1a1408, emissiveIntensity: 0.6 });

/** ícone 2D (mesma linguagem dos outros: cheio, contorno escuro) */
function cropIcon(g, id, cx, cy, s) {
  g.save(); g.lineCap = 'round'; g.lineJoin = 'round';
  const line = (pts, color, w) => { g.strokeStyle = color; g.lineWidth = w * s; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(cx + x * s, cy + y * s) : g.moveTo(cx + x * s, cy + y * s))); g.stroke(); };
  const oval = (x, y, rx, ry, rot, fill) => { g.beginPath(); g.ellipse(cx + x * s, cy + y * s, rx * s, ry * s, rot, 0, Math.PI * 2); inked(g, s * 0.8, fill); };
  if (id === 'trigo' || id === 'arroz') {
    for (const [x, t] of [[-0.55, -0.3], [0.55, 0.3], [0, 0]]) {
      line([[0, 0.9], [x, -0.2]], id === 'trigo' ? '#b9861c' : '#4f8a2a', 0.14);
      oval(x, -0.45, 0.2, 0.48, t, id === 'trigo' ? '#ffc93a' : '#fbf3cc');
    }
  } else if (id === 'cana') {
    for (const x of [-0.45, 0, 0.45]) { line([[x, 0.85], [x + 0.14, -0.75]], OUT, 0.36); line([[x, 0.85], [x + 0.14, -0.75]], '#9ccb3c', 0.22); for (const y of [0.35, -0.25]) line([[x - 0.1, y], [x + 0.18, y]], '#4f6a1c', 0.09); }
    line([[0.14, -0.75], [0.85, -0.95]], '#3f9a34', 0.2); line([[-0.3, -0.75], [-0.9, -0.9]], '#3f9a34', 0.2);
  } else if (id === 'alga') {
    for (const [x, h] of [[-0.45, 0.6], [0.05, 0.95], [0.5, 0.7]]) {
      const pts = [0, 1, 2, 3, 4].map(k => [x + (k % 2 ? 0.2 : -0.08), 0.85 - k * h * 0.43]);
      line(pts, OUT, 0.38); line(pts, '#2f9c6a', 0.24);
    }
  } else if (id === 'tomate') {
    oval(0, 0.12, 0.78, 0.7, 0, '#e8402c'); dot(g, cx - s * 0.3, cy - s * 0.12, s * 0.14, '#ff9a80');
    for (let i = 0; i < 5; i++) { const a = i * Math.PI * 2 / 5 - Math.PI / 2; line([[0, -0.52], [Math.cos(a) * 0.42, -0.52 + Math.sin(a) * 0.3]], '#2f8f3a', 0.17); }
  } else if (id === 'milho') {
    oval(0, -0.1, 0.38, 0.82, 0, '#ffd23a');
    for (let i = 0; i < 9; i++) dot(g, cx + (i % 3 - 1) * s * 0.2, cy + (Math.floor(i / 3) - 1.3) * s * 0.3, s * 0.07, '#d99a10');
    oval(-0.38, 0.42, 0.18, 0.55, 0.55, '#4fa83c'); oval(0.38, 0.42, 0.18, 0.55, -0.55, '#4fa83c');
  } else {
    g.beginPath(); g.moveTo(cx - s * 0.25, cy - s * 0.45);
    g.quadraticCurveTo(cx + s * 0.75, cy - s * 0.55, cx + s * 0.45, cy + s * 0.25); g.quadraticCurveTo(cx + s * 0.15, cy + s * 0.95, cx - s * 0.75, cy + s * 0.85);
    g.quadraticCurveTo(cx - s * 0.05, cy + s * 0.4, cx - s * 0.25, cy - s * 0.45); inked(g, s * 0.8, '#e0261f');
    line([[0.15, -0.48], [0.05, -0.92]], '#2f8f3a', 0.2);
  }
  g.restore();
}

// planta no canteiro (base em y = 0); somem na colheita e rebrotam
const stalks = (n, stem, grain, h, ear, tilt = 0) => Array.from({ length: n }, (_, i) => {
  const a = i * 2.4, r = 0.03 + (i % 3) * 0.05, x = Math.cos(a) * r, z = Math.sin(a) * r, y = h + (i % 3) * 0.07;
  return [cyl(0.012, 0.018, y, stem, { x, y: y / 2, z }, 3), octa(0.05, grain, { sy: ear, rz: tilt * Math.cos(a), x: x + tilt * 0.1 * Math.cos(a), y: y + 0.08, z })];
}).flat();
const PLANT_GEOS = {
  trigo: () => stalks(6, '#c9a23a', '#ffcf3d', 0.52, 2.4),
  arroz: () => stalks(7, '#5f9a2e', '#fbf2c4', 0.38, 2, 0.7),
  cana: () => [[-0.11, 0.04], [0.1, -0.06], [0.03, 0.1]].flatMap(([x, z], i) => [
    cyl(0.035, 0.042, 0.92 + i * 0.08, '#a6cc3c', { x, y: 0.46 + i * 0.04, z }, 5),
    ...[0.3, 0.62].map(y => cyl(0.048, 0.048, 0.035, '#5c7a20', { x, y, z }, 5)),
    ...[-1, 1].map(k => cone(0.05, 0.46, '#3f9a34', { sz: 0.3, rz: k * -0.95, x: x + k * 0.17, y: 0.98 + i * 0.08, z }, 3)),
  ]),
  alga: () => [[-0.13, 0, 0.5, 0.14], [0.02, 0.06, 0.78, -0.08], [0.14, -0.04, 0.6, -0.16], [-0.02, -0.09, 0.42, 0.05]].flatMap(([x, z, h, t], i) => [
    cone(0.085, h, i % 2 ? '#2f9c6a' : '#1f7a55', { sz: 0.3, rz: t, x, y: h / 2, z }, 4),
    octa(0.06, '#3fb07d', { sy: 1.8, sz: 0.4, rz: -t * 4, x: x - t * 0.4, y: h * 0.6, z: z + 0.02 }),
  ]),
  tomate: () => [cyl(0.018, 0.018, 0.72, '#8a6238', { y: 0.36 }, 3), ico(0.17, '#3f8f3a', { sy: 0.9, y: 0.28 }), ico(0.13, '#4fa844', { y: 0.55 }),
    ...[[0.15, 0.3, 0.09], [-0.12, 0.42, 0.11], [0.04, 0.2, 0.17], [-0.05, 0.62, 0.1]].map(([x, y, z]) => ico(0.075, '#e8341f', { x, y, z }))],
  milho: () => [cyl(0.022, 0.032, 0.85, '#6f9a2e', { y: 0.42 }, 4), cone(0.05, 0.2, '#e8c65a', { y: 0.95 }, 4),
    ...[[1, 0.3], [-1, 0.45], [1, 0.62]].map(([k, y]) => cone(0.06, 0.45, '#4fa83c', { sz: 0.25, rz: k * -1.15, x: k * 0.19, y }, 3)),
    ...[[0.07, 0.52], [-0.06, 0.7]].flatMap(([x, y]) => [cyl(0.05, 0.038, 0.22, '#ffd23a', { rz: -x * 4, x, y, z: 0.05 }, 6), cone(0.05, 0.14, '#8fbf3a', { rx: Math.PI, x, y: y - 0.14, z: 0.05 }, 4)])],
  pimenta: () => [cyl(0.015, 0.02, 0.3, '#5d4434', { y: 0.15 }, 3), ico(0.19, '#2f7f36', { sy: 0.75, y: 0.4 }),
    ...[0, 1, 2, 3, 4].map(i => { const a = i * 1.26 + 0.6; return cone(0.045, 0.22, i % 2 ? '#e0261f' : '#f2451f', { rx: Math.PI, rz: Math.cos(a) * 0.35, x: Math.cos(a) * 0.18, y: 0.34 + (i % 2) * 0.07, z: Math.sin(a) * 0.18 }, 4); })],
};

// feixe nas costas / em voo: deitado como o peixe, comprimento em z
const tie = c => cyl(0.1, 0.1, 0.08, c, { rx: Math.PI / 2, z: -0.06 }, 6);
const along = (i, n) => [(i % 3 - 1) * 0.075 + (i > 2 ? 0.035 : 0), Math.floor(i / 3) * 0.06 - 0.02 * (n > 3)];
const BUNDLE_GEOS = {
  trigo: (stem = '#c9a23a', grain = '#ffcf3d', band = '#c8402c') => [...Array.from({ length: 6 }, (_, i) => { const [x, y] = along(i, 6); return [cyl(0.016, 0.016, 0.5, stem, { rx: Math.PI / 2, x, y, z: -0.1 }, 3), octa(0.055, grain, { sz: 2.6, x: x * 1.6, y, z: 0.27 })]; }).flat(), tie(band)],
  arroz: () => BUNDLE_GEOS.trigo('#5f9a2e', '#fbf2c4', '#2b3f8c'),
  cana: () => [...[0, 1, 2, 3, 4].flatMap(i => { const [x, y] = along(i, 5); return [cyl(0.038, 0.038, 0.8, i % 2 ? '#a6cc3c' : '#8fb832', { rx: Math.PI / 2, x, y }, 5), cyl(0.045, 0.045, 0.035, '#5c7a20', { rx: Math.PI / 2, x, y, z: 0.2 }, 5)]; }), tie('#fff6e6')],
  alga: () => [...[0, 1, 2, 3, 4].map(i => cone(0.085, 0.66, i % 2 ? '#2f9c6a' : '#1f7a55', { sz: 0.3, rx: Math.PI / 2, ry: (i - 2) * 0.16, x: (i - 2) * 0.045, y: i * 0.015, z: 0.05 }, 4)), tie('#ffd4a0')],
  tomate: () => [box(0.36, 0.08, 0.54, '#b47c44', { y: -0.05 }), ...[[-0.08, -0.15], [0.09, -0.04], [-0.07, 0.11], [0.08, 0.17]].map(([x, z]) => ico(0.11, '#e8341f', { x, y: 0.05, z })), ...[-0.15, 0.07].map(z => octa(0.04, '#3f8f3a', { sy: 0.4, x: z, y: 0.16, z }))],
  milho: () => [...[[-0.11, 0], [0.11, 0], [0, 0.09]].flatMap(([x, y], i) => [cyl(0.085, 0.06, 0.48, i === 2 ? '#ffdf5a' : '#ffd23a', { rx: Math.PI / 2, x, y, z: 0.05 }, 6), cone(0.09, 0.26, '#6fae36', { rx: -Math.PI / 2, x, y, z: -0.27 }, 4)])],
  pimenta: () => [...[0, 1, 2, 3, 4, 5].map(i => { const [x, y] = along(i, 6); return cone(0.055, 0.4, i % 2 ? '#e0261f' : '#f2451f', { rx: Math.PI / 2, ry: (i % 3 - 1) * 0.3, x: x * 1.4, y, z: 0.05 + (i % 2) * 0.09 }, 5); }), tie('#2fa39a')],
};
const bundleGeos = new Map();
function getBundleGeo(id) {
  if (!bundleGeos.has(id)) bundleGeos.set(id, merge(BUNDLE_GEOS[id]()));
  return bundleGeos.get(id);
}
export function makeCropBundle(id) { const m = new THREE.Mesh(getBundleGeo(id), cropMat()); m.userData.kind = id; return m; }

/** Canteiros (1 por matéria-prima): terra ou água, anel da zona, placa com o nome e as plantas.
 *  5 draw calls para os dois. { group, set(i, k, x, z, grow) } (grow 1 = madura, 0 = toco colhido) */
export function makeCropPlots(ids, spots, radius, count) {
  const group = new THREE.Group(), K = config.crops.kinds;
  const beds = ids.flatMap((id, i) => {
    const { x, z } = spots[i], water = K[id].water;
    return [box(3, 0.08, 2.4, water ? '#2f9ab0' : '#80502c', { x, y: 0.04, z }),
      ...[-1, 1].flatMap(s => [box(3.2, 0.15, 0.14, '#c98a4e', { x, y: 0.075, z: z + s * 1.26 }), box(0.14, 0.15, 2.38, '#c98a4e', { x: x + s * 1.53, y: 0.075, z })]),
      ...[-0.72, 0.72].map(dx => box(0.08, 1.1, 0.08, '#8a6238', { x: x + dx, y: 0.55, z: z - 1.4 }))];
  });
  group.add(mesh(merge(beds), vstd(0.9)));
  const ring = makeZoneRing(radius, 0xfff0a8);
  group.add(new THREE.Mesh(merge(spots.slice(0, ids.length).map(s => ring.geometry.clone().translate(s.x, 0.11, s.z))), ring.material));
  // placas: as duas numa textura só
  const cv = canvas(256 * ids.length, 128), g = cv.getContext('2d');
  ids.forEach((id, i) => {
    g.save(); g.translate(i * 256, 0);
    g.fillStyle = '#fff6e6'; g.strokeStyle = K[id].color; g.lineWidth = 10; g.beginPath(); g.roundRect(8, 14, 240, 100, 30); g.fill(); g.stroke();
    cropIcon(g, id, 58, 64, 36);
    g.fillStyle = OUT; g.font = '900 38px Arial Black, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(K[id].name.toUpperCase(), 168, 66, 138);
    g.restore();
  });
  const signs = ids.map((id, i) => {
    const geo = new THREE.PlaneGeometry(1.8, 0.9), uv = geo.attributes.uv;
    for (let k = 0; k < uv.count; k++) uv.setX(k, (i + uv.getX(k)) / ids.length);
    return geo.rotateX(-0.6).translate(spots[i].x, 1.35, spots[i].z - 1.36);
  });
  group.add(new THREE.Mesh(merge(signs), new THREE.MeshBasicMaterial({ map: canvasTex(cv), transparent: true, toneMapped: false })));
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), sc = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
  const plants = ids.map(id => {
    const im = new THREE.InstancedMesh(merge(PLANT_GEOS[id]()), cropMat(), count);
    group.add(im);
    return im;
  });
  return { group, set(i, k, x, z, grow) {
    const s = grow >= 1 ? 1 : 0.16 + 0.68 * grow * grow;
    plants[i].setMatrixAt(k, m.compose(p.set(x, 0.08, z), q.setFromAxisAngle(Y, k * 2.1), sc.setScalar(s * (0.92 + (k % 3) * 0.08))));
    plants[i].instanceMatrix.needsUpdate = true;
  } };
}

/** Lontra colhedora (colete verde e chapéu de palha); o feixe vai nas costas. Sem sombra própria (tem a de contato).
 *  { group, body, setCarry(n, id) } */
export function makeHarvester(ids) {
  const group = new THREE.Group(), body = new THREE.Group();
  group.add(body);
  const vest = '#5a9e3a';
  const hat = [cyl(0.27, 0.29, 0.03, '#f2cf63', { y: 1.23, z: -0.03 }, 12), cyl(0.13, 0.18, 0.15, '#f2cf63', { y: 1.31, z: -0.02 }, 10), torus(0.175, 0.026, vest, { rx: Math.PI / 2, y: 1.27, z: -0.02 }, 4, 12)];
  const piles = Object.fromEntries(ids.map(id => { const im = new THREE.InstancedMesh(getBundleGeo(id), cropMat(), 12); im.count = 0; im.frustumCulled = false; return [id, im]; }));
  body.add(alive(mesh(rigged(otterParts(vest, hat)), null), 0.75, () => ids.some(id => piles[id].count > 0)), ...Object.values(piles));
  contact(group, 1.0);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(0.75, 0.75, 0.75), p = new THREE.Vector3();
  return { group, body, setCarry(n, id) {
    const pile = piles[id];
    for (let i = 0; i < n; i++) {
      e.set(0, Math.PI / 2 + (i % 2 ? 0.2 : -0.14), 0); q.setFromEuler(e);
      pile.setMatrixAt(i, m.compose(p.set(0, 0.5 + i * 0.12, -0.46), q, s));
    }
    pile.count = n; pile.instanceMatrix.needsUpdate = true;
  } };
}

// ferramentas na asa do pinguim (frente = +z): a origem é a "mão", para girar no golpe
const TOOL_GEOS = {
  vara: () => [cyl(0.018, 0.035, 1.3, '#c98a4e', { rx: 0.87, y: 0.4, z: 0.5 }, 6), cyl(0.006, 0.006, 1.25, '#ffffff', { y: 0.2, z: 1.0 }, 3), ball(0.075, '#ff4a5e', { y: -0.42, z: 1.0 }, 8, 6)],
  foice: () => [cyl(0.03, 0.035, 0.5, '#a86f3c', { rx: 1.15, y: 0.08, z: 0.2 }, 6), bake(new THREE.TorusGeometry(0.22, 0.032, 4, 12, Math.PI * 1.15), '#dfe8f4', { rx: Math.PI / 2, x: -0.22, y: 0.18, z: 0.43 })],
  facao: () => [cyl(0.036, 0.036, 0.2, '#5a3a2a', { rx: 1.2, y: 0.02, z: 0.1 }, 6), box(0.035, 0.14, 0.58, '#dfe8f4', { rx: -0.37, y: 0.17, z: 0.47 }), box(0.04, 0.05, 0.14, '#9aa6bc', { rx: -0.37, y: 0.07, z: 0.21 })],
  gancho: () => [cyl(0.024, 0.024, 1.25, '#a86f3c', { rx: 1.9, y: -0.1, z: 0.5 }, 6), box(0.46, 0.06, 0.07, '#6d7890', { y: -0.3, z: 1.1 }), ...[-0.18, -0.06, 0.06, 0.18].map(x => cone(0.028, 0.18, '#6d7890', { rx: Math.PI, x, y: -0.41, z: 1.1 }, 4))],
  cesta: () => [bake(new THREE.CylinderGeometry(0.22, 0.16, 0.22, 10, 1, true), (x, y, z, c) => c.set(y > 0 ? '#d9a860' : '#a8743f'), { x: -0.3, y: -0.08, z: 0.34 }),
    torus(0.22, 0.03, '#a8743f', { rx: Math.PI / 2, x: -0.3, y: 0.03, z: 0.34 }, 4, 12), bake(new THREE.CircleGeometry(0.17, 10), '#8a5a2c', { rx: -Math.PI / 2, x: -0.3, y: -0.16, z: 0.34 }),
    bake(new THREE.TorusGeometry(0.2, 0.022, 4, 10, Math.PI), '#a8743f', { x: -0.3, y: 0.03, z: 0.34 })],
};
export function makeTool(kind) {
  return mesh(merge(TOOL_GEOS[kind]()), vstd(0.55, { side: THREE.DoubleSide, metalness: 0.2 }), 0.34, 0.52, 0.16);
}

// ---------- mundo ----------
/** Neve em volta (com reflexo da aurora ao longe) + chão de gelo azul-esverdeado com manchas de neve. */
/** desenho do piso de cada vila, por cima da cor base (S = lado da textura, que cobre a área do restaurante) */
function paintFloor(x, S, kind) {
  const tone = (light, dark, a) => (rnd() > 0.5 ? `rgba(${light},${rnd() * a})` : `rgba(${dark},${rnd() * a})`);
  const rect = (px, py, w, h, fill, r = 0) => { x.fillStyle = fill; x.beginPath(); x.roundRect(px, py, w, h, r); x.fill(); };
  /** lajotas em grade: rejunte, tom de cada peça, luz em cima e sombra embaixo */
  const tiles = (n, joint, light, dark, a, r, each) => {
    const t = S / n;
    rect(0, 0, S, S, joint);
    const base = x.createPattern(floorBase, 'repeat');
    for (let i = 0; i < n; i++) for (let k = 0; k < n; k++) {
      const px = i * t + 2, py = k * t + 2, w = t - 4;
      rect(px, py, w, w, base, r); rect(px, py, w, w, tone(light, dark, a), r);
      rect(px, py, w, 3, 'rgba(255,255,255,.22)'); rect(px, py + w - 3, w, 3, 'rgba(60,30,20,.16)');
      each?.(i, k, px, py, w);
    }
  };
  // amostra da cor base (antes de o piso ser desenhado) para preencher as peças
  const floorBase = canvas(64); floorBase.getContext('2d').drawImage(x.canvas, S / 2, S / 2, 64, 64, 0, 0, 64, 64);
  if (kind === 'plank') {
    // deck: tábuas no sentido leste-oeste, cada uma com um tom, junta escura e emendas desencontradas
    const h = S / 40;
    for (let r = 0; r < 40; r++) {
      const y = r * h;
      for (let px = -rnd() * 300; px < S;) {
        const len = 200 + rnd() * 220;
        rect(px, y, len, h, rnd() > 0.5 ? `rgba(255,225,180,${rnd() * 0.16})` : `rgba(110,60,25,${rnd() * 0.14})`);
        rect(px + len - 2, y, 2, h, 'rgba(95,52,22,.35)');
        px += len;
      }
      rect(0, y, S, 2, 'rgba(95,52,22,.38)');
    }
  } else if (kind === 'calcada') {
    // calçada de pedrinhas com ondas largas (Brasil)
    const band = S / 12;
    for (let k = 0; k < 13; k += 2) {
      x.beginPath();
      for (let px = 0; px <= S; px += 8) x.lineTo(px, k * band + Math.sin(px / S * Math.PI * 10) * band * 0.36);
      for (let px = S; px >= 0; px -= 8) x.lineTo(px, (k + 0.82) * band + Math.sin(px / S * Math.PI * 10) * band * 0.36);
      x.fillStyle = 'rgba(150,100,60,.2)'; x.fill();
    }
    const t = 16;
    for (let py = 0; py < S; py += t) for (let px = -((py / t) % 2) * 8; px < S; px += t) {
      rect(px + 1, py + 1, t - 2, t - 2, tone('255,250,225', '150,105,60', 0.14), 4);
    }
  } else if (kind === 'tatami') {
    // esteiras de tatame: pares alternando o sentido, com a fita escura nas bordas (Japão)
    const n = 10, t = S / n;
    for (let i = 0; i < n; i++) for (let k = 0; k < n; k++) for (let m = 0; m < 2; m++) {
      const flat = (i + k) % 2, px = i * t + (flat ? 0 : m * t / 2), py = k * t + (flat ? m * t / 2 : 0), w = flat ? t : t / 2, h = flat ? t / 2 : t;
      rect(px, py, w, h, tone('255,250,205', '110,120,60', 0.16));
      for (let q = 5; q < (flat ? h : w) - 3; q += 6) rect(flat ? px : px + q, flat ? py + q : py, flat ? w : 1.5, flat ? 1.5 : h, 'rgba(110,100,50,.13)');
      x.strokeStyle = 'rgba(62,84,52,.55)'; x.lineWidth = 4; x.strokeRect(px + 2, py + 2, w - 4, h - 4);
    }
  } else if (kind === 'terracota') {
    // lajotas de barro com um losango claro nos encontros (Itália)
    tiles(20, 'rgba(235,210,180,.95)', '255,200,160', '110,40,20', 0.18, 3);
    for (let i = 1; i < 20; i += 2) for (let k = 1; k < 20; k += 2) {
      const cx = i * S / 20, cy = k * S / 20;
      x.fillStyle = 'rgba(240,222,190,.95)'; x.beginPath(); x.moveTo(cx, cy - 11); x.lineTo(cx + 11, cy); x.lineTo(cx, cy + 11); x.lineTo(cx - 11, cy); x.fill();
    }
  } else if (kind === 'talavera') {
    // lajotas de barro com cantos pintados formando flores a cada duas peças (México)
    tiles(18, 'rgba(250,225,180,.9)', '255,225,160', '150,70,30', 0.16, 4);
    for (let i = 0; i <= 18; i += 2) for (let k = 0; k <= 18; k += 2) {
      const cx = i * S / 18, cy = k * S / 18, alt = (i + k) % 4 === 0;
      for (let a = 0; a < 4; a++) {
        x.fillStyle = alt ? 'rgba(40,150,140,.55)' : 'rgba(190,70,55,.45)';
        x.beginPath(); x.ellipse(cx + Math.cos(a * Math.PI / 2) * 9, cy + Math.sin(a * Math.PI / 2) * 9, 10, 5.5, a * Math.PI / 2, 0, Math.PI * 2); x.fill();
      }
      x.fillStyle = 'rgba(255,240,200,.85)'; x.beginPath(); x.arc(cx, cy, 4, 0, Math.PI * 2); x.fill();
    }
  } else if (kind === 'gelo') {
    // lajes de gelo com juntas que brilham como a aurora (Vila da Aurora)
    tiles(16, 'rgba(110,235,215,.55)', '150,170,255', '20,20,80', 0.24, 8, (i, k, px, py, w) => {
      if (rnd() > 0.72) { x.strokeStyle = 'rgba(200,225,255,.2)'; x.lineWidth = 2; x.beginPath(); x.moveTo(px + w * 0.2, py + w * 0.75); x.lineTo(px + w * 0.45, py + w * 0.3); x.stroke(); }
    });
  } else {
    // pedras chatas em fiadas de larguras diferentes (Águas Mornas)
    const n = 18, h = S / n;
    rect(0, 0, S, S, 'rgba(130,80,65,.42)');
    const base = x.createPattern(floorBase, 'repeat');
    for (let r = 0; r < n; r++) for (let px = -rnd() * 60; px < S;) {
      const w = 48 + rnd() * 66, py = r * h + 2;
      rect(px + 2, py, w - 4, h - 4, base, 13); rect(px + 2, py, w - 4, h - 4, tone('255,232,215', '120,70,60', 0.2), 13);
      rect(px + 10, py + 3, w - 20, 3, 'rgba(255,255,255,.25)', 2);
      px += w;
    }
  }
}

export function makeGround(W) {
  const g = new THREE.Group();
  const R = W.restaurant;
  const sg = new THREE.PlaneGeometry(W.sizeX + 30, W.sizeZ + 30, 45, 46).rotateX(-Math.PI / 2);
  const sp = sg.attributes.position, sc = new Float32Array(sp.count * 3), near = new THREE.Color(0xf4f9fe), far = new THREE.Color(0xbfd3ee), cc = new THREE.Color();
  const green = new THREE.Color(W.tint ? 0x8fe6c8 : 0xdfe8d8), violet = new THREE.Color(W.tint ? 0xb9a6ee : 0xeee2d4);
  for (let i = 0; i < sp.count; i++) {
    const x = sp.getX(i) + W.cx, z = sp.getZ(i) + W.cz;
    const dist = Math.hypot(Math.max(0, Math.abs(x - R.x) - R.w / 2), Math.max(0, Math.abs(z - R.z) - R.d / 2));
    cc.copy(near).lerp(far, clamp01(dist / 16)).lerp(Math.sin(x * 0.11 + z * 0.05) > 0 ? green : violet, clamp01((dist - 5) / 18) * 0.5).multiply(_k.set(W.snowColor));
    sc[i * 3] = cc.r; sc[i * 3 + 1] = cc.g; sc[i * 3 + 2] = cc.b;
  }
  sg.setAttribute('color', new THREE.BufferAttribute(sc, 3));
  const snow = new THREE.Mesh(sg, std(0xffffff, 1, { vertexColors: true }));
  snow.position.set(W.cx, 0, W.cz); snow.receiveShadow = true;
  const ftex = cachedTex('floor', () => {
    const S = 1024, cv = canvas(S), x = cv.getContext('2d');
    x.fillStyle = '#' + new THREE.Color(W.floorColor).getHexString(); x.fillRect(0, 0, S, S);
    const spot = (px, py, r, rgb, a) => {
      const gr = x.createRadialGradient(px, py, 0, px, py, r); gr.addColorStop(0, `rgba(${rgb},${a})`); gr.addColorStop(1, `rgba(${rgb},0)`);
      x.fillStyle = gr; x.fillRect(px - r, py - r, r * 2, r * 2);
    };
    // variação de luz bem suave por baixo do desenho do piso
    for (let i = 0; i < 40; i++) spot(rnd() * S, rnd() * S, 90 + rnd() * 170, rnd() > 0.5 ? W.floorSpots[0] : W.floorSpots[1], 0.07 + rnd() * 0.1);
    paintFloor(x, S, W.plank ? 'plank' : W.floor);
    // neve encostada na mureta
    const e = 46;
    for (const [x0, y0, x1, y1, rx, ry, rw, rh] of [[0, 0, e, 0, 0, 0, e, S], [S, 0, S - e, 0, S - e, 0, e, S], [0, 0, 0, e, 0, 0, S, e], [0, S, 0, S - e, 0, S - e, S, e]]) {
      const gr = x.createLinearGradient(x0, y0, x1, y1); gr.addColorStop(0, `rgba(${W.edge},.95)`); gr.addColorStop(1, `rgba(${W.edge},0)`);
      x.fillStyle = gr; x.fillRect(rx, ry, rw, rh);
    }
    return canvasTex(cv);
  });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(R.w, R.d).rotateX(-Math.PI / 2), std(0xffffff, 0.72, { map: ftex }));
  floor.position.set(R.x, 0.01, R.z); floor.receiveShadow = true;
  g.add(snow, floor);
  return g;
}

/** Mureta de blocos com neve (instanciada, com sombra) em volta do restaurante, com portões. */
export function makeFence(W) {
  const R = W.restaurant;
  // bloco: pedra grande, pedra menor mais clara e neve em cima (42 triângulos)
  const stoneG = merge([
    bake(new THREE.BoxGeometry(0.47, 0.52, 0.36), W.fenceColor, { y: 0.26 }),
    bake(new THREE.BoxGeometry(0.4, 0.2, 0.3), new THREE.Color(W.fenceColor).multiplyScalar(1.3), { y: 0.62 }),
    dome(0.25, W.capColor, { sy: 0.42, sz: 0.74, y: 0.72 }, 6, 2),
  ]);
  const pts = [], blocks = [];
  const seg = (x1, z1, x2, z2) => {
    const len = Math.hypot(x2 - x1, z2 - z1), n = Math.max(1, Math.round(len / 0.34));
    for (let i = 0; i <= n; i++) pts.push([x1 + (x2 - x1) * i / n, z1 + (z2 - z1) * i / n]);
    const k = Math.max(1, Math.round(len / 0.5)), ang = Math.atan2(z1 - z2, x2 - x1);
    for (let i = 0; i <= k; i++) blocks.push([x1 + (x2 - x1) * i / k, z1 + (z2 - z1) * i / k, ang]);
  };
  const x0 = R.x - R.w / 2, x1 = R.x + R.w / 2, z0 = R.z - R.d / 2, z1 = R.z + R.d / 2, gh = W.fenceGate / 2;
  const GE = W.fenceGateEast;
  const GW = W.fenceGateWest;
  seg(x0, z0, x1, z0);
  if (GW) { seg(x0, z0, x0, GW.z - GW.w / 2); seg(x0, GW.z + GW.w / 2, x0, z1); } else seg(x0, z0, x0, z1);
  if (GE) { seg(x1, z0, x1, GE.z - GE.w / 2); seg(x1, GE.z + GE.w / 2, x1, z1); } else seg(x1, z0, x1, z1);
  let cx = x0;
  for (const gx of [...W.fenceGateXs].sort((a, b) => a - b)) { seg(cx, z1, gx - gh, z1); cx = gx + gh; }
  seg(cx, z1, x1, z1);
  const im = new THREE.InstancedMesh(stoneG, vstd(0.9, { flatShading: true }), blocks.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), c = new THREE.Color();
  blocks.forEach(([x, z, ang], i) => {
    const hh = 0.93 + rnd() * 0.15;
    im.setMatrixAt(i, m.compose(p.set(x, 0, z), q.setFromAxisAngle(Y, ang + (rnd() - 0.5) * 0.1), s.set(1, hh, 1)));
    const b = 0.9 + rnd() * 0.16; im.setColorAt(i, c.setRGB(b, b, b * (0.98 + rnd() * 0.05)));
  });
  im.castShadow = true; im.receiveShadow = false; im.frustumCulled = false;
  const g = new THREE.Group(); g.add(im);
  g.userData.pts = pts;   // posições das pedras (makeDecor apoia lampiões/bandeirolas nelas)
  return g;
}

/** Decoração que acumula por nível do restaurante: lv2 lampiões na mureta, lv3 bandeirolas, lv4 faixa dourada no chão.
 *  `pts` = fence.userData.pts. { group, setLevel(n), tick(time) } — 3 draw calls no total. */
export function makeDecor(W, pts) {
  const group = new THREE.Group(), R = W.restaurant;
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(1, 1, 1), c = new THREE.Color();
  // lampiões: poste + globo quente, um a cada 3 pedras (lv2); a cada 2 no lv3+
  const lan = pts.map((pt, i) => ({ pt, i })).filter(o => o.pt[1] > R.z - R.d / 2 + 0.01);   // a mureta de cima é dos mestres
  const lanterns = new THREE.InstancedMesh(merge([
    cyl(0.035, 0.045, 0.5, '#24395c', { y: 0.86 }, 4),
    ball(0.15, '#ffd98a', { y: 1.22 }, 7, 4), cone(0.13, 0.12, '#24395c', { y: 1.41 }, 6),
  ]), new THREE.MeshBasicMaterial({ color: 0xffffff, vertexColors: true, toneMapped: false }), lan.length);
  lanterns.frustumCulled = false; lanterns.count = 0;
  const lanternIdx = (every) => lan.filter(o => o.i % every === 0);
  // bandeirolas em varal, com a barriga da corda entre um mastro e outro (lv3); cada peça = 1 trecho de corda + 1 bandeira
  const flagPts = [], FL = [T.scarves[0][0], '#fff6e6', T.scarves[1][0], '#fff6e6', T.scarves[2][0], '#fff6e6'];
  const x0 = R.x - R.w / 2, x1 = R.x + R.w / 2, z0 = R.z - R.d / 2, z1 = R.z + R.d / 2;
  const STEP = 0.6, SPAN = 5, SAG = 0.2;
  const line = (ax, az, bx, bz) => {
    const len = Math.hypot(bx - ax, bz - az), n = Math.round(len / STEP), ang = Math.atan2(bz - az, bx - ax);
    const hang = i => -SAG * Math.sin(Math.PI * ((i % SPAN) / SPAN));
    for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, y0 = hang(i), y1 = hang(i + 1); flagPts.push([ax + (bx - ax) * t, az + (bz - az) * t, (y0 + y1) / 2, ang, Math.atan2(y1 - y0, len / n)]); }
  };
  line(x0 + 0.05, z0, x0 + 0.05, z1); line(x1 - 0.05, z0, x1 - 0.05, z1);
  const tri = new THREE.BufferGeometry();
  tri.setAttribute('position', new THREE.Float32BufferAttribute([-0.18, 0, 0, 0, -0.34, 0, 0.18, 0, 0], 3));
  tri.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1, 0.5, 0, 1, 1], 2));
  tri.computeVertexNormals();
  const flagGeo = merge([bake(tri, '#ffffff'), box(STEP + 0.02, 0.025, 0.025, '#cbb896', {})]);
  const flags = new THREE.InstancedMesh(flagGeo, std(0xffffff, 0.8, { side: THREE.DoubleSide, vertexColors: true }), flagPts.length);
  const Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1), qz = new THREE.Quaternion();
  flagPts.forEach(([x, z, dy, ang, tilt], i) => { flags.setMatrixAt(i, m.compose(p.set(x, 1.34 + dy, z), q.setFromAxisAngle(Y, -ang).multiply(qz.setFromAxisAngle(Z, tilt)), s)); flags.setColorAt(i, c.set(FL[i % FL.length])); });
  flags.frustumCulled = false; flags.visible = false;
  // lv4: friso dourado fino no chão, junto à mureta
  const frame = (a, b) => {
    const sh = new THREE.Shape(), hole = new THREE.Path();
    sh.moveTo(x0 + a, z0 + a); sh.lineTo(x1 - a, z0 + a); sh.lineTo(x1 - a, z1 - a); sh.lineTo(x0 + a, z1 - a); sh.closePath();
    hole.moveTo(x0 + b, z0 + b); hole.lineTo(x0 + b, z1 - b); hole.lineTo(x1 - b, z1 - b); hole.lineTo(x1 - b, z0 + b); hole.closePath();
    sh.holes.push(hole);
    return new THREE.ShapeGeometry(sh).rotateX(Math.PI / 2);
  };
  // lv5: barrado de losangos por dentro do friso; lv6: estrelas douradas sobre a mureta.
  // friso, barrado e estrelas são uma malha só (1 draw): o nível escolhe até onde desenhar
  const gems = [];
  const run = (ax, az, bx, bz) => { const n = Math.round(Math.hypot(bx - ax, bz - az) / 0.78); for (let i = 0; i < n; i++) gems.push([ax + (bx - ax) * (i + 0.5) / n, az + (bz - az) * (i + 0.5) / n]); };
  const G = 1.04;
  run(x1 - G, z0 + G, x1 - G, z1 - G); run(x1 - G, z1 - G, x0 + G, z1 - G); run(x0 + G, z1 - G, x0 + G, z0 + G);
  const gemColor = i => new THREE.Color(T.scarves[i % 2 ? 3 : 0][0]).lerp(_k.set('#ffffff'), 0.18);
  const parts = [
    bake(merge([frame(0.42, 0.56), frame(0.66, 0.72)]), '#ffcf52', { y: 0.02 }),
    merge(gems.map(([x, z], i) => bake(new THREE.CircleGeometry(0.21, 4).rotateX(-Math.PI / 2), gemColor(i), { x, y: 0.022, z }))),
    merge(lan.filter(o => o.i % 8 === 4).map(o => bake(new THREE.OctahedronGeometry(0.2), '#ffe27a', { x: o.pt[0], y: 1.62, z: o.pt[1] }))),
  ];
  const ends = parts.reduce((a, g) => a.concat((a.at(-1) ?? 0) + g.attributes.position.count), []);
  const trim = new THREE.Mesh(merge(parts), new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, toneMapped: false }));
  trim.frustumCulled = false; trim.visible = false;
  group.add(lanterns, flags, trim);
  let pop = 1;
  function setLevel(n) {
    const idx = n >= 3 ? lanternIdx(2) : n >= 2 ? lanternIdx(3) : [];
    idx.forEach((o, k) => { lanterns.setMatrixAt(k, m.compose(p.set(o.pt[0], 0, o.pt[1]), q.identity(), s)); lanterns.setColorAt(k, c.setRGB(1, 1, 1)); });
    lanterns.count = idx.length; lanterns.instanceMatrix.needsUpdate = true; if (lanterns.instanceColor) lanterns.instanceColor.needsUpdate = true;
    flags.visible = n >= 3; trim.visible = n >= 4; trim.geometry.setDrawRange(0, ends[Math.min(n, 6) - 4] ?? 0); pop = 0;
  }
  return { group, setLevel, tick(dt) { if (pop < 1) { pop = Math.min(1, pop + dt / 0.6); const k = 1 + Math.sin(pop * Math.PI) * 0.35; group.scale.set(1, k, 1); } else if (group.scale.y !== 1) group.scale.set(1, 1, 1); } };
}

/** Iglu de blocos (geometria fundida), entrada virada para +z, raio ~1. */
function iglooGeo() {
  const parts = [dome(0.93, '#8fa6c8', {}, 12, 5)];
  let k = 0;
  [[0.14, 13], [0.4, 12], [0.63, 10], [0.82, 7], [0.95, 3]].forEach(([y, n], row) => {
    const r = Math.sqrt(Math.max(0.04, 1 - y * y)) - 0.03;
    for (let i = 0; i < n; i++) {
      const a = (i + (row % 2) * 0.5) / n * Math.PI * 2;
      const g = new THREE.BoxGeometry(Math.PI * 2 * r / n * 0.92, 0.23, 0.14);
      g.rotateX(-Math.asin(y)); g.translate(0, y, r); g.rotateY(a);
      parts.push(bake(g, ['#f6fbff', '#e4f0fc', '#d6e8fa'][k++ % 3]));
    }
  });
  parts.push(
    bake(new THREE.CylinderGeometry(0.42, 0.42, 0.7, 10, 1, false, Math.PI / 2, Math.PI), '#e4f0fc', { rx: -Math.PI / 2, z: 1.05 }),   // túnel
    bake(new THREE.CircleGeometry(0.29, 10, 0, Math.PI), '#25324f', { z: 1.41 }),
    torus(0.36, 0.075, '#ffffff', { z: 1.4 }, 5, 14),
  );
  return merge(parts);
}

// ---- cenário dos países: árvore, casa, enfeite baixo e montinho (os mesmos 4 desenhos do cenário de gelo) ----
function houseGeo(style) {
  const door = { brasil: '#2f8f4e', japao: '#5a3a2a', italia: '#2f6b4a', mexico: '#2fa39a' }[style];
  const parts = [rbox(1.7, 1.05, 1.4, style === 'italia' ? '#f0cf8a' : style === 'mexico' ? '#e8a56a' : '#fff6e6', { y: 0.52 }, 0.07),
    rbox(0.38, 0.64, 0.05, door, { y: 0.32, z: 0.71 }, 0.02),
    ...[-1, 1].flatMap(s => [rbox(0.34, 0.3, 0.04, '#2a3a5c', { x: s * 0.52, y: 0.62, z: 0.71 }, 0.02), rbox(0.4, 0.06, 0.08, door, { x: s * 0.52, y: 0.44, z: 0.72 }, 0.015)])];
  const roof = (r, h, y, c) => bake(new THREE.ConeGeometry(r, h, 4), c, { ry: Math.PI / 4, y });
  if (style === 'japao') parts.push(roof(1.6, 0.46, 1.26, '#3a4060'), rbox(0.95, 0.4, 0.8, '#fff6e6', { y: 1.55 }, 0.03), roof(1.02, 0.52, 1.98, '#3a4060'), ball(0.09, '#e8b04a', { y: 2.28 }, 6, 5));
  else if (style === 'mexico') parts.push(rbox(1.86, 0.16, 1.56, '#b5533c', { y: 1.1 }, 0.04), rbox(0.7, 0.3, 0.6, '#e8a56a', { x: -0.45, y: 1.32, z: -0.3 }, 0.05),
    ...[-0.6, -0.2, 0.2, 0.6].map(x => cyl(0.055, 0.055, 0.2, '#6a4028', { rx: Math.PI / 2, x, y: 0.9, z: 0.76 }, 6)));
  else parts.push(roof(1.32, 0.78, 1.43, style === 'italia' ? '#c65a3a' : '#d9642f'), rbox(0.18, 0.42, 0.18, '#c9b996', { x: 0.5, y: 1.55, z: -0.25 }, 0.02));
  return merge(parts);
}
function treeGeo(style) {
  if (style === 'brasil') {   // coqueiro
    const parts = [0, 1, 2, 3].map(i => cyl(0.12 - i * 0.01, 0.15 - i * 0.01, 0.66, i % 2 ? '#a8743f' : '#96632f', { rz: -0.1 * i, x: i * i * 0.035, y: 0.32 + i * 0.62 }, 7));
    for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; parts.push(bake(new THREE.ConeGeometry(0.28, 1.35, 4), i % 2 ? '#2f9c52' : '#3fb05f', { sz: 0.18, rz: -Math.PI / 2 - 0.3, ry: a, x: 0.32 + Math.cos(a) * 0.62, y: 2.55, z: -Math.sin(a) * 0.62 })); }
    for (const x of [0.2, 0.46]) parts.push(ball(0.13, '#8a5a2c', { x, y: 2.4, z: 0.08 }, 7, 5));
    return merge(parts);
  }
  if (style === 'japao') return merge([cyl(0.12, 0.2, 1.3, '#5d3a34', { y: 0.65 }, 7), cyl(0.06, 0.08, 0.8, '#5d3a34', { rz: -0.7, x: 0.3, y: 1.35 }, 5),
    ...[[0, 2.1, 0, 0.82], [0.68, 1.85, 0.1, 0.55], [-0.62, 1.9, -0.1, 0.6], [0.05, 2.65, 0, 0.52]].map(([x, y, z, r], i) => bake(new THREE.IcosahedronGeometry(r, 1), i % 2 ? '#ffc2d6' : '#ff9fc0', { sy: 0.8, x, y, z }))]);
  if (style === 'italia') return merge([cyl(0.1, 0.14, 0.5, '#5d4434', { y: 0.25 }, 6), ball(0.52, '#2f6b45', { sy: 3, y: 1.9 }, 9, 8), ball(0.3, '#3d7f52', { sy: 2.4, x: 0.12, y: 1.5, z: 0.24 }, 7, 6)]);
  const arm = s => [capsule(0.13, 0.45, '#3f8f5a', { rz: Math.PI / 2, x: s * 0.42, y: 1.1 + s * 0.2 }, 2, 7), capsule(0.13, 0.55, '#479c63', { x: s * 0.66, y: 1.45 + s * 0.2 }, 2, 7)];
  return merge([capsule(0.26, 1.9, '#3f8f5a', { y: 1.2 }, 3, 9), ...arm(-1), ...arm(1), ball(0.1, '#ff6f9c', { sy: 0.6, y: 2.42 }, 7, 5)]);
}
function propGeo(style) {
  if (style === 'brasil') return merge([...[[0, 0.28, 0, 0.34], [0.32, 0.2, 0.12, 0.24], [-0.3, 0.2, 0.08, 0.26]].map(([x, y, z, r]) => bake(new THREE.IcosahedronGeometry(r, 1), '#3fa055', { sy: 0.8, x, y, z })),
    ...[[0, 0.58, 0.1], [0.34, 0.4, 0.26], [-0.32, 0.42, 0.24], [0.14, 0.5, -0.22]].map(([x, y, z], i) => ball(0.085, i % 2 ? '#ffd23a' : '#ff5a6e', { x, y, z }, 6, 4))]);
  if (style === 'japao') return merge([cyl(0.28, 0.34, 0.14, '#9a9faa', { y: 0.07 }, 6), cyl(0.09, 0.12, 0.55, '#b5bac6', { y: 0.4 }, 6), rbox(0.36, 0.3, 0.36, '#ffe6a0', { y: 0.82 }, 0.03),
    bake(new THREE.ConeGeometry(0.44, 0.28, 4), '#8a8f9c', { ry: Math.PI / 4, y: 1.11 }), ball(0.08, '#8a8f9c', { y: 1.29 }, 6, 4)]);
  if (style === 'italia') return merge([cyl(0.32, 0.22, 0.48, '#c96a45', { y: 0.24 }, 10), torus(0.32, 0.045, '#d9804f', { rx: Math.PI / 2, y: 0.47 }, 4, 12),
    ...[[0, 0.72, 0, 0.3], [0.2, 0.62, 0.1, 0.2], [-0.18, 0.66, -0.08, 0.22]].map(([x, y, z, r]) => bake(new THREE.IcosahedronGeometry(r, 1), '#8a9a55', { x, y, z }))]);
  return merge(Array.from({ length: 9 }, (_, i) => { const a = i * Math.PI * 2 / 9, t = i % 3 ? 0.75 : 0.35; return bake(new THREE.ConeGeometry(0.11, 0.82, 4), i % 2 ? '#5f9a86' : '#4f8a78', { sz: 0.45, rz: -t, ry: a, x: Math.cos(a) * 0.24, y: 0.34, z: -Math.sin(a) * 0.24 }); }));
}
const HOUSE_TINTS = { brasil: ['#ffffff', '#ffd9c4', '#c9ecff', '#e4ffc8', '#ffe9a0', '#f0d4ff'] };
const MOUNDS = { brasil: 0x86c560, japao: 0xf6bed0, italia: 0x93ae55, mexico: 0xd9904f };

/** Iglus ao fundo, pinheiros, cristais de gelo e montinhos de neve em volta do restaurante. */
export function makeScenery(W) {
  const R = W.restaurant, g = new THREE.Group();
  const ring = 3.5;
  const x0 = R.x - R.w / 2 - ring, x1 = R.x + R.w / 2 + ring, z0 = R.z - R.d / 2 - ring, z1 = R.z + R.d / 2 + ring;
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), c = new THREE.Color();
  const scatter = (geo, mat, list, fn) => {
    const im = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach((it, i) => { const [x, z, sc, ry = i, y = 0] = fn(it, i); im.setMatrixAt(i, m.compose(p.set(x, y, z), q.setFromAxisAngle(Y, ry), s.setScalar(sc))); });
    im.frustumCulled = false; g.add(im);
    return im;
  };
  // pinheiros: duas fileiras ao fundo e uma nas laterais e na frente
  const pts = [];
  for (let x = x0; x <= x1; x += 3.6) { pts.push([x + ((x * 7) % 2), z0 - 0.4]); pts.push([x + 1.5, z1 + 2 + Math.abs((x * 3) % 2)]); }
  for (let z = z0 + 3; z < z1; z += 4) { pts.push([x0 - Math.abs((z * 5) % 2), z]); pts.push([x1 + Math.abs((z * 5) % 2), z]); }
  const tier = (r, hgt, y) => [
    cone(r, hgt, '#1f6a70', { y }, 9),
    cone(r * 0.62, hgt * 0.48, '#e9f7ff', { y: y + hgt * 0.29 }, 9),
  ];
  const pine = merge([cyl(0.14, 0.2, 0.6, '#5d4434', { y: 0.3 }, 6), ...tier(0.95, 1.5, 1.25), ...tier(0.74, 1.3, 2.05), ...tier(0.5, 1.15, 2.85)]);
  const trees = scatter(PAIS ? treeGeo(PAIS) : pine, vstd(0.9, PAIS ? { side: THREE.DoubleSide } : {}), pts, ([x, z], i) => [x, z, 0.8 + ((i * 37) % 5) * 0.13]);
  pts.forEach((_, i) => { const b = 0.86 + ((i * 13) % 5) * 0.06; trees.setColorAt(i, c.setRGB(b, b, b)); });
  // iglus: arco ao fundo e alguns nas laterais, entradas voltadas para o restaurante
  const igloos = [
    [-19, z0 - 4.5, 2.2], [-11.5, z0 - 3.2, 1.8], [-4.5, z0 - 5, 2.6], [3.5, z0 - 3.4, 1.9], [11, z0 - 5, 2.5], [19, z0 - 3.6, 2],
    [-8, z0 - 9.5, 2.1], [6, z0 - 10, 2.3],
    [x0 - 4, -14, 2], [x0 - 4.5, -1, 1.7], [x1 + 4, -9, 2.1], [x1 + 4.5, 5, 1.8],
  ];
  const homes = scatter(PAIS ? houseGeo(PAIS) : iglooGeo(), vstd(0.85), igloos, ([x, z, sc]) => [x, z, sc, Math.atan2(R.x - x, R.z - z) * 0.8]);
  if (HOUSE_TINTS[PAIS]) igloos.forEach((_, i) => homes.setColorAt(i, c.set(HOUSE_TINTS[PAIS][i % HOUSE_TINTS[PAIS].length])));
  // cristais de gelo em touceiras
  const shard = (r, h, x, z, rz, col) => bake(new THREE.OctahedronGeometry(r, 0), col, { sy: h / r, rz, x, y: h * 0.62, z });
  const crystal = merge([shard(0.28, 1.15, 0, 0, 0.05, '#a6f4ee'), shard(0.2, 0.75, 0.36, 0.1, -0.4, '#74d8e8'), shard(0.17, 0.6, -0.32, 0.16, 0.45, '#b9b4f6')]);
  const spots = [];
  for (let i = 0; i < 26; i++) {
    const side = i % 4, t = (i * 0.381966) % 1, off = 1.3 + ((i * 31) % 5) * 0.55;
    if (side === 0) spots.push([R.x - R.w / 2 + t * R.w, R.z - R.d / 2 - off]);
    else if (side === 1) spots.push([R.x - R.w / 2 - off, R.z - R.d / 2 + t * R.d]);
    else if (side === 2) spots.push([R.x + R.w / 2 + off, R.z - R.d / 2 + t * R.d]);
    else spots.push([R.x - R.w / 2 + t * R.w, R.z + R.d / 2 + off]);
  }
  scatter(PAIS ? propGeo(PAIS) : crystal, PAIS ? vstd(0.85, { side: THREE.DoubleSide }) : vstd(0.15, { flatShading: true, emissive: 0x1d6f86, emissiveIntensity: 0.55 }), spots, ([x, z], i) => [x, z, 0.7 + ((i * 17) % 5) * 0.2]);
  // montinhos de neve fora da mureta
  const mpts = [];
  for (let i = 0; i < 34; i++) {
    const side = i % 4, t = (i * 0.618) % 1;
    const off = 1.8 + ((i * 29) % 7) * 0.6;
    if (side === 0) mpts.push([x0 + ring + t * (R.w + 2) - 1, z0 + ring - off]);
    else if (side === 1) mpts.push([x0 + ring - off, z0 + ring + t * (R.d + 2)]);
    else if (side === 2) mpts.push([x1 - ring + off, z0 + ring + t * (R.d + 2)]);
    else mpts.push([x0 + ring + t * (R.w + 2), z1 - ring + off + 0.5]);
  }
  const moundG = new THREE.SphereGeometry(1, 10, 4, 0, Math.PI * 2, 0, Math.PI / 2).scale(1.4, 0.42, 1);
  scatter(moundG, std(PAIS ? MOUNDS[PAIS] : 0xf2f8ff, 1), mpts, ([x, z], i) => [x, z, 0.7 + ((i * 17) % 6) * 0.3, i, -0.02]);
  return g;
}

/** enfeite dos países nas vagas livres (1 desenho): guarda-sol, lanterna de papel, mesinha de praça ou bandeirinhas recortadas */
function localDecorGeo(kind) {
  const parts = [];
  if (kind === 'feira') {
    parts.push(cyl(0.04, 0.05, 1.7, '#fff6e6', { y: 0.85 }, 6), bake(new THREE.ConeGeometry(1.0, 0.42, 16, 1, true), (x, y, z, c) => c.set(Math.floor((Math.atan2(z, x) + Math.PI) / (Math.PI / 4)) % 2 ? '#fff6e6' : '#ff6a4a'), { y: 1.72 }),
      ball(0.07, '#1f9d55', { y: 1.97 }, 6, 4), rbox(1.3, 0.05, 0.6, '#2f85ea', { y: 0.04, z: 0.55 }, 0.02), rbox(1.3, 0.06, 0.14, '#ffd23a', { y: 0.05, z: 0.55 }, 0.02));
  } else if (kind === 'bonbori') {
    parts.push(cyl(0.05, 0.07, 1.5, '#5a2e2a', { y: 0.75 }, 6), rbox(0.7, 0.07, 0.07, '#5a2e2a', { x: 0.28, y: 1.5 }, 0.015), cyl(0.3, 0.36, 0.12, '#8a8f9c', { y: 0.06 }, 8),
      ball(0.3, '#ff5a5e', { sy: 1.2, x: 0.55, y: 1.08 }, 12, 9), cyl(0.15, 0.15, 0.07, '#2a1a18', { x: 0.55, y: 1.44 }, 10), cyl(0.13, 0.13, 0.07, '#2a1a18', { x: 0.55, y: 0.72 }, 10),
      torus(0.3, 0.012, '#ffd0a0', { rx: Math.PI / 2, x: 0.55, y: 1.08 }, 3, 16));
  } else if (kind === 'piazza') {
    parts.push(cyl(0.06, 0.08, 0.7, '#3a4258', { y: 0.35 }, 7), cyl(0.3, 0.34, 0.05, '#3a4258', { y: 0.03 }, 10));
    for (let i = 0; i < 16; i++) parts.push(bake(new THREE.BoxGeometry(0.25, 0.05, 0.25), (i + Math.floor(i / 4)) % 2 ? '#d93a2f' : '#fff6e6', { x: -0.375 + (i % 4) * 0.25, y: 0.73, z: -0.375 + Math.floor(i / 4) * 0.25 }));
    parts.push(cyl(0.07, 0.09, 0.26, '#2f6b45', { x: 0.14, y: 0.89, z: -0.1 }, 8), cyl(0.03, 0.04, 0.14, '#2f6b45', { x: 0.14, y: 1.08, z: -0.1 }, 6));
    for (const x of [-0.85, 0.85]) parts.push(cyl(0.22, 0.2, 0.08, '#c97c55', { x, y: 0.45 }, 10), cyl(0.05, 0.08, 0.42, '#3a4258', { x, y: 0.21 }, 6));
  } else {
    const col = ['#e0407a', '#1fa89c', '#f28a1f', '#7a3fb0', '#ffd23a'];
    for (const x of [-1.15, 1.15]) parts.push(cyl(0.05, 0.07, 1.9, '#8a6238', { x, y: 0.95 }, 6), ball(0.09, '#2fa39a', { x, y: 1.94 }, 6, 4));
    col.forEach((c, i) => { const x = -0.8 + i * 0.4, y = 1.62 - Math.sin((i + 0.5) / 5 * Math.PI) * 0.16; parts.push(rbox(0.33, 0.3, 0.02, c, { x, y, z: 0 }, 0.005), cone(0.07, 0.13, c, { rx: Math.PI, x, y: y - 0.2 }, 4)); });
    parts.push(rbox(2.3, 0.025, 0.025, '#fff6e6', { y: 1.72 }, 0.005));
  }
  return merge(parts);
}
/** moenda de caldo de cana, com barraquinha listrada (Brasil): 1 desenho */
function moendaGeo() {
  const parts = [rbox(1.3, 0.55, 0.75, '#c98a4e', { y: 0.45 }, 0.05), rbox(1.4, 0.08, 0.85, '#f4dcb4', { y: 0.76 }, 0.02),
    ...[-0.5, 0.5].map(x => torus(0.2, 0.055, '#3a4258', { x, y: 0.22, z: 0.42 }, 5, 14)),
    rbox(0.42, 0.34, 0.34, '#b9c2d4', { x: -0.32, y: 0.97 }, 0.04), cyl(0.09, 0.09, 0.4, '#6d7890', { rx: Math.PI / 2, x: -0.32, y: 1.04 }, 8), torus(0.19, 0.028, '#d93a2f', { ry: Math.PI / 2, x: -0.57, y: 0.99 }, 4, 14),
    cyl(0.12, 0.1, 0.3, '#c4e45a', { x: 0.14, y: 0.95, z: 0.1 }, 10), ...[0.36, 0.53].map(x => cyl(0.07, 0.055, 0.15, '#c4e45a', { x, y: 0.88, z: 0.2 }, 8))];
  for (let i = 0; i < 4; i++) parts.push(cyl(0.035, 0.035, 0.95, i % 2 ? '#8fbf3a' : '#b8a640', { rz: Math.PI / 2 - 0.35, x: -0.75, y: 1.12 + i * 0.05, z: -0.2 + i * 0.1 }, 6));
  for (const x of [-0.66, 0.66]) parts.push(cyl(0.035, 0.035, 1.5, '#8a6238', { x, y: 1.5, z: -0.32 }, 6));
  for (let i = 0; i < 6; i++) parts.push(rbox(0.27, 0.06, 0.62, i % 2 ? '#ffd23a' : '#1f9d55', { rx: 0.3, x: -0.665 + i * 0.266, y: 2.2, z: -0.18 }, 0.015));
  return merge(parts);
}

/** Enfeites próprios das vilas novas (2 draw calls, sem sombra). 'lanternas': estrelas-do-norte flutuando com poça
 *  de luz no chão.'termas': poças mornas com pedras e vapor. spots = [[x, z, escala]]. { group, tick(dt) } ou null. */
export function makeVillageDecor(kind, spots, moenda) {
  if (!kind) return null;
  const group = new THREE.Group(), n = spots.length;
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Color(), Y = new THREE.Vector3(0, 1, 0);
  const inst = (geo, mat, count) => { const im = new THREE.InstancedMesh(geo, mat, count); im.frustumCulled = false; group.add(im); return im; };
  if (PAIS) {
    const deco = inst(localDecorGeo(kind), vstd(0.8, { side: THREE.DoubleSide }), n);
    spots.forEach(([x, z, k], i) => deco.setMatrixAt(i, m.compose(p.set(x, 0, z), q.setFromAxisAngle(Y, Math.sin(i * 2.7) * 0.4), s.setScalar(k))));
    if (moenda) group.add(mesh(moendaGeo(), vstd(0.7), moenda.x, 0, moenda.z, true));
    return { group, tick() {} };
  }
  let time = 0, move;
  if (kind === 'lanternas') {
    const shape = new THREE.Shape();   // estrela de 4 pontas (a de cima mais comprida)
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4 + Math.PI / 2, r = i % 2 ? 0.17 : i ? 0.56 : 0.8;
      shape[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r);
    }
    const lamp = inst(merge([
      bake(new THREE.ExtrudeGeometry(shape, { depth: 0.1, bevelEnabled: false }), '#ffffff', { z: -0.05 }),
      bake(new THREE.CircleGeometry(0.17, 10), '#fffbe0', { z: 0.06 }),
    ]), new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }), n);
    const e = new THREE.Euler();
    const soft = cachedTex('softGlow', () => {
      const cv = canvas(128), g = cv.getContext('2d'), gr = g.createRadialGradient(64, 64, 2, 64, 64, 62);
      gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.45, 'rgba(255,255,255,.4)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
      return canvasTex(cv);
    });
    const pool = inst(new THREE.PlaneGeometry(3.6, 3.6).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: soft, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }), n);
    const tones = ['#7dffd0', '#c3a6ff', '#ff9ad6', '#ffd97a'];
    spots.forEach(([x, z, k], i) => {
      lamp.setColorAt(i, c.set(tones[i % tones.length]));
      pool.setColorAt(i, c.set(tones[i % tones.length]));
      pool.setMatrixAt(i, m.compose(p.set(x, 0.05, z), q.identity(), s.setScalar(k)));
    });
    move = () => {
      // deitada para trás, de frente para a câmera; balança devagar
      spots.forEach(([x, z, k], i) => lamp.setMatrixAt(i, m.compose(p.set(x, 1.7 + Math.sin(time * 1.3 + i * 1.7) * 0.22, z), q.setFromEuler(e.set(-0.95, 0, Math.sin(time * 0.8 + i * 2) * 0.3)), s.setScalar(k))));
      lamp.instanceMatrix.needsUpdate = true;
    };
  } else {
    const parts = [bake(new THREE.CircleGeometry(1.05, 20).rotateX(-Math.PI / 2), (x, y, z, col) => col.set('#8ff0e0').lerp(_k.set('#1f8f9c'), clamp01(1 - Math.hypot(x, z) / 1.05)), { y: 0.05 })];
    for (let i = 0; i < 11; i++) {
      const a = i / 11 * Math.PI * 2;
      parts.push(bake(new THREE.IcosahedronGeometry(0.2 + (i * 5 % 3) * 0.05, 0), ['#9c6b62', '#b8857a', '#7f5a5c'][i % 3], { sy: 0.65, ry: i, x: Math.cos(a) * 1.14, y: 0.1, z: Math.sin(a) * 1.14 }));
    }
    const bath = inst(merge(parts), vstd(0.5, { emissive: 0x0e3a3c, emissiveIntensity: 0.6 }), n);
    spots.forEach(([x, z, k], i) => bath.setMatrixAt(i, m.compose(p.set(x, 0, z), q.setFromAxisAngle(Y, i * 1.3), s.setScalar(k))));
    const PUFFS = 3;
    const steam = inst(new THREE.IcosahedronGeometry(0.3, 1), new THREE.MeshBasicMaterial({ color: 0xfff6ee, transparent: true, opacity: 0.3, depthWrite: false, toneMapped: false }), n * PUFFS);
    move = () => {
      spots.forEach(([x, z, k], i) => {
        for (let j = 0; j < PUFFS; j++) {
          const t = (time * 0.28 + j / PUFFS + i * 0.37) % 1;
          p.set(x + Math.sin(i + j * 2.1 + t * 3) * 0.4 * k, 0.15 + t * 1.9 * k, z + Math.cos(i * 2 + j) * 0.4 * k);
          steam.setMatrixAt(i * PUFFS + j, m.compose(p, q.identity(), s.setScalar(Math.max(0.01, Math.sin(t * Math.PI)) * (0.6 + t) * k)));
        }
      });
      steam.instanceMatrix.needsUpdate = true;
    };
  }
  move();
  return { group, tick(dt) { time += dt; move(); } };
}

/** Hemisfério azulado + sol baixo com sombra. A área de sombra acompanha o jogador: g.userData.follow(x, z). */
export function makeLights(W) {
  const g = new THREE.Group(), R = W.restaurant, L = W.light, K = W.contrast;
  g.add(new THREE.HemisphereLight(L.sky, L.ground, L.hemi * K.hemi));
  const sun = new THREE.DirectionalLight(L.sun, L.sunPower * K.sun);
  sun.castShadow = true;
  const size = Math.max(window.innerWidth, window.innerHeight) < 900 ? 1024 : 2048;
  sun.shadow.mapSize.set(size, size);
  const half = 16, sc = sun.shadow.camera;
  sc.left = -half; sc.right = half; sc.top = half; sc.bottom = -half; sc.near = 1; sc.far = 70;
  sun.shadow.radius = 4; sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.02;
  g.add(sun, sun.target);
  // sol a ~47° vindo do leste: sombras compridas. O alvo anda de texel em texel do mapa para a sombra não tremer.
  const off = new THREE.Vector3(14, 18, 7), fwd = off.clone().normalize(), t = new THREE.Vector3();
  const right = new THREE.Vector3(0, 1, 0).cross(fwd).normalize(), up = fwd.clone().cross(right), texel = 2 * half / size;
  const snap = v => Math.round(v / texel) * texel;
  g.userData.follow = (x, z) => {
    t.set(x, 0, z);
    sun.target.position.copy(right).multiplyScalar(snap(t.dot(right))).addScaledVector(up, snap(t.dot(up))).addScaledVector(fwd, t.dot(fwd));
    sun.position.copy(sun.target.position).add(off);
  };
  g.userData.follow(R.x, R.z);
  return g;
}

// ---------- mestres das melhorias: um bicho por melhoria, atrás do ladrilho ----------
// Os 15 bichos são UMA malha só (1 draw): cada vértice diz de qual bicho é (`npc`) e o shader põe cada um no lugar
// (uAt) e diz se está comemorando ou bloqueado (uSt). Os ladrilhos saem de um atlas só (1 draw, InstancedMesh).
const FIELD_MAX = 16;
const kEyes = (y, z, dx, r = 0.05) => cEyes(y, z, dx, r);
/** corpo comum: tronco em ovo, barriga, braços e pés animáveis, cabeça redonda com o que vier em `head` */
function critter({ coat, belly, head, arm = coat, foot = coat, hr = 0.27, br = 0.27, tail = null, body = [] }) {
  const parts = [
    ball(br, coat, { sy: 1.15, sz: 0.9, y: 0.42 }, 10, 8),
    ball(br * 0.8, belly, { sx: 0.92, sy: 1.2, sz: 0.6, y: 0.4, z: br * 0.48 }, 9, 7),
    ...limb([ball(hr, coat, { y: 0.95 }, 11, 9), ...head], HEAD, 0, 0.74, 0),
    ...body,
  ];
  for (const s of [-1, 1]) parts.push(
    ...limb(ball(0.1, arm, { sx: 0.62, sy: 1.75, rz: s * 0.42, x: s * (br + 0.045), y: 0.46, z: 0.03 }, 7, 6), ARM, s * br * 0.82, 0.62, 0.02),
    ...limb(ball(0.11, foot, { sy: 0.5, sz: 1.35, x: s * 0.13, y: 0.055, z: 0.08 }, 7, 5), FOOT, s * 0.13, 0.08, 0.06),
  );
  if (tail) parts.push(...limb(tail, TAIL, 0, 0.25, -0.18));
  return parts;
}
const muzzle = (c, y, z, r = 0.11) => [ball(r, c, { sx: 1.2, sy: 0.8, sz: 0.75, y, z }, 8, 6), ball(r * 0.42, INK, { sy: 0.75, y: y + r * 0.42, z: z + r * 0.66 }, 6, 5)];
const roundEars = (c, inner, y, dx, r = 0.09) => [-1, 1].flatMap(s => [ball(r, c, { sz: 0.55, x: s * dx, y }, 7, 5), ball(r * 0.55, inner, { sz: 0.4, x: s * dx, y: y - 0.005, z: r * 0.5 }, 6, 4)]);
const beret = (c, y, r = 0.2) => [dome(r, c, { sy: 0.7, y }, 10, 3), rbox(r * 1.1, 0.035, r * 0.8, c, { y: y + 0.01, z: r * 0.95 }, 0.012)];
const fishTail = (c, x, y, z, rz = 0) => cone(0.075, 0.2, c, { sz: 0.35, rz: Math.PI + rz, x, y, z }, 4);
const coinDisc = (r, x, y, z) => [cyl(r, r, 0.07, T.coin.rim, { rx: Math.PI / 2, x, y, z }, 14), cyl(r * 0.76, r * 0.76, 0.085, T.coin.gold, { rx: Math.PI / 2, x, y, z }, 14),
  ...[0, 1, 2].map(i => box(r * 0.95, r * 0.11, 0.095, T.coin.shine, { rz: i * Math.PI / 3, x, y, z }))];

const KEEPERS = {
  // CARGA: foca carregadora com o cesto transbordando de peixe
  carga: () => [...critter({ coat: '#8fa9c4', belly: '#e4edf5', foot: '#6f88a5', br: 0.3,
    head: [...[-1, 1].map(s => ball(0.095, '#e4edf5', { x: s * 0.075, y: 0.89, z: 0.22 }, 7, 5)), ball(0.048, INK, { sy: 0.7, y: 0.935, z: 0.3 }, 6, 5), ...kEyes(1.03, 0.245, 0.11),
      ...beret('#f29b1f', 1.15)] }),
    cyl(0.23, 0.17, 0.36, '#b97a3c', { x: 0.47, y: 0.18, z: 0.1 }, 10), torus(0.23, 0.035, '#8a5626', { rx: Math.PI / 2, x: 0.47, y: 0.36, z: 0.1 }, 4, 12),
    fishTail('#3f8ea8', 0.4, 0.49, 0.06, 0.35), fishTail('#e9682a', 0.52, 0.52, 0.14, -0.2), fishTail('#3f8ea8', 0.58, 0.45, 0.04, -0.6)],
  // VELOCIDADE: lebre de óculos de corrida e patins
  velocidade: () => [...critter({ coat: '#f2f6fb', belly: '#ffffff', foot: '#dbe4ee', hr: 0.25, br: 0.23,
    head: [...muzzle('#ffffff', 0.89, 0.2, 0.09), ...kEyes(1.03, 0.225, 0.1),
      ...[-1, 1].flatMap(s => [capsule(0.066, 0.3, '#f2f6fb', { rz: -s * 0.22, x: s * 0.13, y: 1.38, z: -0.03 }, 2, 7), capsule(0.032, 0.24, '#f6a9b4', { rz: -s * 0.22, x: s * 0.13, y: 1.38, z: 0.028 }, 2, 6),
        torus(0.07, 0.02, '#e4475f', { x: s * 0.1, y: 1.13, z: 0.225 }, 4, 10)]),
      torus(0.245, 0.03, '#e4475f', { rx: Math.PI / 2, y: 1.12 }, 4, 14)],
    tail: [ball(0.1, '#ffffff', { y: 0.3, z: -0.28 }, 7, 5)] }),
    ...[-1, 1].flatMap(s => [rbox(0.13, 0.09, 0.27, '#e4475f', { x: s * 0.13, y: 0.1, z: 0.09 }, 0.035), box(0.025, 0.035, 0.34, '#c9d6e6', { x: s * 0.13, y: 0.018, z: 0.09 })]),
    ...[0, 1, 2].map(i => box(0.2 - i * 0.04, 0.028, 0.028, '#7fd9ee', { x: -0.48 + i * 0.03, y: 0.3 + i * 0.16, z: -0.05 }))],
  // PESCA: pelicano com o puçá
  pesca: () => [...critter({ coat: '#fbf7ee', belly: '#ffffff', arm: '#d8cfc0', foot: '#f2a23c', hr: 0.24,
    head: [ball(0.1, '#ffb13c', { sx: 0.9, sy: 0.45, sz: 2.2, y: 0.93, z: 0.37 }, 8, 6), ball(0.11, '#f58a3c', { sx: 0.8, sy: 0.75, sz: 1.5, y: 0.85, z: 0.3 }, 8, 6),
      ...kEyes(1.06, 0.215, 0.11), ball(0.07, '#f4cf55', { sy: 1.5, y: 1.22, z: -0.03 }, 6, 5), ...beret('#1f9c94', 1.11, 0.19)] }),
    cyl(0.022, 0.022, 1.0, '#b47c44', { rz: -0.3, x: 0.47, y: 0.55, z: 0.12 }, 5), torus(0.17, 0.024, '#8a5626', { x: 0.63, y: 1.08, z: 0.12 }, 4, 12),
    cone(0.16, 0.25, '#bfe6ee', { rz: Math.PI, x: 0.63, y: 0.95, z: 0.12 }, 7)],
  // FOGÃO/FORNO: boi-almiscarado com o fogareiro aceso (no Japão, a faca e a pedra de amolar)
  forno: () => [...critter({ coat: '#5a4236', belly: '#8a6b55', foot: '#3a2a24', br: 0.32, hr: 0.28,
    head: [...muzzle('#c9b29a', 0.86, 0.23, 0.12), ...kEyes(1.02, 0.25, 0.115), ball(0.2, '#3d2c24', { sy: 0.45, y: 1.19, z: 0.02 }, 8, 5),
      ...[-1, 1].flatMap(s => [capsule(0.05, 0.17, '#efe2c4', { rz: s * 1.15, x: s * 0.27, y: 1.11, z: 0.05 }, 2, 6), cone(0.055, 0.18, '#d8c59a', { rz: -s * 0.35, x: s * 0.37, y: 1.14, z: 0.07 }, 6)])] }),
    ...(PAIS === 'japao'
      ? [rbox(0.3, 0.12, 0.18, '#8a95a8', { x: 0.5, y: 0.06, z: 0.12 }, 0.03), rbox(0.05, 0.09, 0.14, '#5a3a2a', { x: 0.45, y: 0.55, z: 0.12 }, 0.015), box(0.02, 0.36, 0.1, '#e8eef6', { x: 0.45, y: 0.77, z: 0.12 })]
      : [cyl(0.17, 0.2, 0.3, '#4a536a', { x: 0.52, y: 0.15, z: 0.1 }, 10), torus(0.17, 0.03, '#2b3146', { rx: Math.PI / 2, x: 0.52, y: 0.31, z: 0.1 }, 4, 12),
        cone(0.11, 0.3, '#ff7a2a', { x: 0.52, y: 0.45, z: 0.1 }, 7), cone(0.065, 0.2, '#ffd23f', { x: 0.53, y: 0.43, z: 0.16 }, 6), rbox(0.12, 0.08, 0.02, '#ffb13c', { x: 0.52, y: 0.14, z: 0.29 }, 0.008)])],
  // CLIENTES: papagaio-do-mar chamando a fila no megafone
  clientes: () => [...critter({ coat: '#2a3350', belly: '#fbf7ee', foot: '#ff8a3c', hr: 0.26,
    head: [...[-1, 1].map(s => ball(0.14, '#fbf7ee', { sz: 0.55, x: s * 0.095, y: 0.96, z: 0.185 }, 8, 6)), ...kEyes(1.02, 0.265, 0.1, 0.045),
      cone(0.11, 0.25, '#ff7a3c', { sx: 0.7, rx: Math.PI / 2, y: 0.9, z: 0.36 }, 7), torus(0.066, 0.018, '#ffd23f', { sx: 0.7, y: 0.9, z: 0.33 }, 4, 10)] }),
    cone(0.19, 0.38, '#e4475f', { rz: -Math.PI / 2 - 0.5, x: 0.45, y: 0.79, z: 0.2 }, 10), torus(0.17, 0.03, '#fff6e6', { ry: Math.PI / 2, rz: 0.5, x: 0.61, y: 0.88, z: 0.2 }, 4, 12),
    cyl(0.035, 0.035, 0.15, '#2b3146', { x: 0.36, y: 0.64, z: 0.2 }, 6),
    ...[0, 1].map(i => torus(0.09 + i * 0.07, 0.016, '#ffd23f', { rz: -0.3, ry: Math.PI / 2, x: 0.74 + i * 0.08, y: 0.95 + i * 0.05, z: 0.2 }, 3, 8))],
  // PREÇO: raposa de cartola com a moeda gigante
  preco: () => [...critter({ coat: '#e8782c', belly: '#fff3df', foot: '#7a3a1c', br: 0.25,
    head: [...[-1, 1].map(s => ball(0.11, '#fff3df', { sy: 0.8, sz: 0.6, x: s * 0.13, y: 0.89, z: 0.2 }, 7, 5)), cone(0.09, 0.2, '#fff3df', { rx: Math.PI / 2, y: 0.89, z: 0.31 }, 7), ball(0.042, INK, { y: 0.9, z: 0.41 }, 6, 5),
      ...kEyes(1.03, 0.245, 0.11), ...[-1, 1].flatMap(s => [cone(0.11, 0.24, '#e8782c', { sz: 0.55, rz: -s * 0.3, x: s * 0.2, y: 1.22 }, 5), cone(0.06, 0.14, '#3a2418', { sz: 0.4, rz: -s * 0.3, x: s * 0.2, y: 1.21, z: 0.055 }, 4)]),
      cyl(0.19, 0.19, 0.025, '#2b2f4a', { y: 1.21 }, 12), cyl(0.12, 0.13, 0.2, '#2b2f4a', { y: 1.32 }, 12), cyl(0.133, 0.133, 0.045, '#ffcb3d', { y: 1.25 }, 12)],
    tail: [ball(0.13, '#e8782c', { sz: 1.9, rx: 0.6, x: -0.24, y: 0.32, z: -0.26 }, 8, 6), ball(0.09, '#fff3df', { x: -0.27, y: 0.48, z: -0.45 }, 7, 5)] }),
    ...coinDisc(0.25, 0.47, 0.5, 0.2)],
  // CAIXA: coruja-das-neves de viseira com a registradora
  caixa: () => [...critter({ coat: '#eef2fa', belly: '#ffffff', arm: '#cdd6e8', foot: '#e8a53c', br: 0.28, hr: 0.29,
    head: [...[-1, 1].flatMap(s => [ball(0.105, '#ffd23f', { sz: 0.45, x: s * 0.11, y: 1.0, z: 0.245 }, 9, 6), ball(0.05, INK, { sz: 0.5, x: s * 0.11, y: 1.0, z: 0.29 }, 6, 5), ball(0.018, '#ffffff', { x: s * 0.11 + 0.018, y: 1.02, z: 0.318 }, 4, 3),
      cone(0.06, 0.14, '#cdd6e8', { rz: -s * 0.55, x: s * 0.2, y: 1.21 }, 4)]), cone(0.045, 0.11, '#e8a53c', { rx: Math.PI * 0.75, y: 0.9, z: 0.29 }, 5),
      dome(0.295, '#2fb56f', { sy: 0.3, y: 1.11 }, 12, 2), rbox(0.36, 0.03, 0.19, '#2fb56f', { rx: 0.25, y: 1.12, z: 0.29 }, 0.012)] }),
    ...[[-0.12, 0.62], [0.1, 0.56], [0.0, 0.48], [-0.08, 0.38], [0.13, 0.4]].map(([x, y]) => box(0.035, 0.022, 0.02, '#8a93ab', { x, y, z: 0.29 })),
    rbox(0.38, 0.2, 0.28, '#3f9fb0', { x: 0.52, y: 0.1, z: 0.1 }, 0.04), rbox(0.3, 0.14, 0.1, '#2d7686', { x: 0.52, y: 0.27, z: 0.01 }, 0.025), box(0.2, 0.075, 0.015, '#b9f5d0', { x: 0.52, y: 0.28, z: 0.065 }),
    ...[-1, 0, 1].flatMap(i => [0, 1].map(k => box(0.055, 0.03, 0.05, k ? '#fff6e6' : '#ffcb3d', { x: 0.52 + i * 0.09, y: 0.215, z: 0.13 + k * 0.07 })))],
  // 2º CHEF: morsa de toque alta com a colher de pau
  chef2: () => [...critter({ coat: '#9a6b62', belly: '#b9867a', foot: '#7d504a', br: 0.31,
    head: [...[-1, 1].flatMap(s => [ball(0.12, '#d9ab9b', { sz: 0.8, x: s * 0.09, y: 0.875, z: 0.215 }, 8, 6), cone(0.032, 0.2, '#fff6dc', { rx: Math.PI, x: s * 0.07, y: 0.73, z: 0.285 }, 5)]),
      ball(0.052, INK, { sy: 0.72, y: 0.945, z: 0.305 }, 6, 5), ...kEyes(1.055, 0.245, 0.105),
      cyl(0.17, 0.18, 0.2, '#ffffff', { y: 1.27 }, 12), ...[-1, 0, 1].map(i => ball(0.115, '#ffffff', { x: i * 0.11, y: 1.4 + (i ? 0 : 0.04) }, 8, 6))],
    body: [rbox(0.34, 0.3, 0.05, '#1f8f98', { y: 0.36, z: 0.285 }, 0.02)] }),
    cyl(0.025, 0.025, 0.62, '#c98a4e', { rz: -0.35, x: 0.47, y: 0.6, z: 0.14 }, 5), ball(0.1, '#c98a4e', { sy: 1.35, sz: 0.4, x: 0.6, y: 0.93, z: 0.14 }, 8, 6)],
  // PESCADOR: lontra de chapéu com vara e peixe fisgado
  pescador: () => [...otterKeeper(T.otter.vestFisher, [cyl(0.3, 0.32, 0.03, T.otter.hat, { y: 1.14, z: -0.02 }, 12), cyl(0.15, 0.2, 0.17, T.otter.hat, { y: 1.23, z: -0.02 }, 10), cyl(0.203, 0.208, 0.045, T.otter.vestFisher, { y: 1.18, z: -0.02 }, 10)]),
    cyl(0.018, 0.03, 1.15, '#c98a4e', { rz: -0.55, x: 0.58, y: 0.86, z: 0.12 }, 5), cyl(0.006, 0.006, 0.6, '#ffffff', { x: 0.87, y: 1.05, z: 0.12 }, 3),
    ball(0.09, '#3f8ea8', { sy: 1.5, sz: 0.45, x: 0.87, y: 0.66, z: 0.12 }, 7, 5), fishTail('#3f8ea8', 0.87, 0.49, 0.12, Math.PI)],
  // CARREGADOR: lontra de boné com o caixote de peixe
  carregador: () => [...otterKeeper(T.otter.vestCarrier, beret(T.otter.vestCarrier, 1.13)),
    rbox(0.42, 0.24, 0.3, '#c98a4e', { x: 0.52, y: 0.13, z: 0.1 }, 0.03), ...[-1, 1].map(s => box(0.44, 0.035, 0.02, '#8a5626', { x: 0.52, y: 0.13 + s * 0.06, z: 0.26 })),
    ...[-1, 0, 1].map(i => fishTail(i ? '#3f8ea8' : '#e9682a', 0.52 + i * 0.12, 0.33, 0.1, -i * 0.35))],
  // ATENDENTE: raposa de avental com a bandeja de comida pronta
  atendente: () => [...critter({ coat: '#e8894a', belly: '#fff3e2', foot: '#8a4a2a', hr: 0.26, br: 0.25,
    head: [...muzzle('#fff3e2', 0.9, 0.2, 0.1), ...kEyes(1.045, 0.23, 0.1),
      ...[-1, 1].flatMap(s => [cone(0.11, 0.22, '#e8894a', { x: s * 0.17, y: 1.22, z: -0.02, rz: -s * 0.25 }, 7), cone(0.055, 0.13, '#3a2418', { x: s * 0.17, y: 1.22, z: 0.04, rz: -s * 0.25 }, 6)])],
    body: [rbox(0.34, 0.3, 0.06, '#2f9c8c', { y: 0.34, z: 0.25 }, 0.03)],
    tail: [ball(0.15, '#e8894a', { sy: 0.9, sz: 1.9, y: 0.3, z: -0.4 }, 8, 6), ball(0.09, '#fff3e2', { y: 0.33, z: -0.66 }, 7, 5)] }),
    cyl(0.25, 0.22, 0.04, '#c9d6e6', { x: 0.5, y: 0.56, z: 0.14 }, 14), ...[-1, 0, 1].map(i => fishTail('#e9682a', 0.5 + i * 0.1, 0.66, 0.14, -i * 0.3))],
  // LENHADOR: castor de colete xadrez com machado e tora
  lenhador: () => [...critter({ coat: '#8a5a34', belly: '#d9ab7c', foot: '#4a2f1c', br: 0.28,
    head: [...muzzle('#d9ab7c', 0.9, 0.22, 0.12), ...[-1, 1].map(s => box(0.045, 0.085, 0.03, '#fffdf2', { x: s * 0.025, y: 0.815, z: 0.29 })), ...kEyes(1.06, 0.245, 0.11), ...roundEars('#6d4527', '#d9ab7c', 1.19, 0.19), ...beret('#c8402c', 1.15)],
    body: [...[-1, 1].map(s => rbox(0.15, 0.34, 0.05, '#c8402c', { x: s * 0.15, y: 0.45, z: 0.26 }, 0.02)), ...[-1, 1].map(s => box(0.16, 0.025, 0.06, '#7a2418', { x: s * 0.15, y: 0.47, z: 0.262 }))],
    tail: [ball(0.19, '#5a3a22', { sy: 0.28, sz: 1.5, x: -0.14, y: 0.11, z: -0.38 }, 8, 6)] }),
    cyl(0.028, 0.028, 0.75, '#c98a4e', { rz: -0.25, x: 0.47, y: 0.47, z: 0.16 }, 5), rbox(0.21, 0.16, 0.05, '#c9d6e6', { rz: -0.25, x: 0.62, y: 0.78, z: 0.16 }, 0.015),
    cyl(0.11, 0.11, 0.4, '#8a5a34', { rz: Math.PI / 2, x: -0.5, y: 0.11, z: 0.12 }, 9), cyl(0.085, 0.085, 0.42, '#e8c58c', { rz: Math.PI / 2, x: -0.5, y: 0.11, z: 0.12 }, 9)],
  // ESTEIRA: toupeira engenheira de capacete com engrenagem
  esteira: () => [...critter({ coat: '#5f5563', belly: '#9a8d9c', foot: '#f2a0a8', arm: '#5f5563', br: 0.29,
    head: [ball(0.11, '#d8c3cc', { sz: 0.9, y: 0.9, z: 0.23 }, 8, 6), ball(0.065, '#f2808e', { y: 0.93, z: 0.33 }, 7, 5), ...kEyes(1.04, 0.255, 0.085, 0.036),
      dome(0.285, '#ffcb3d', { sy: 0.75, y: 1.08 }, 12, 4), cyl(0.33, 0.33, 0.028, '#ffcb3d', { y: 1.085 }, 14), rbox(0.06, 0.05, 0.34, '#f29b1f', { y: 1.29 }, 0.015)] }),
    cyl(0.21, 0.21, 0.09, '#aab6ca', { rx: Math.PI / 2, x: 0.5, y: 0.3, z: 0.1 }, 12), cyl(0.075, 0.075, 0.11, '#4a536a', { rx: Math.PI / 2, x: 0.5, y: 0.3, z: 0.1 }, 8),
    ...[0, 1, 2, 3, 4, 5, 6, 7].map(i => { const a = i * Math.PI / 4; return box(0.085, 0.085, 0.09, '#aab6ca', { rz: a, x: 0.5 + Math.cos(a) * 0.23, y: 0.3 + Math.sin(a) * 0.23, z: 0.1 }); })],
  // SERVIR: pinguim garçom de gravata com a bandeja no alto
  servir: () => [...critter({ coat: '#24395c', belly: '#fff3df', foot: '#f27c4a',
    head: [...[-1, 1].map(s => ball(0.14, '#fff3df', { sz: 0.55, x: s * 0.085, y: 0.955, z: 0.2 }, 8, 6)), ...kEyes(0.99, 0.275, 0.095), ball(0.075, '#ff8a5b', { sy: 0.55, sz: 1.15, y: 0.89, z: 0.295 }, 7, 5),
      ball(0.1, '#2b2f4a', { sx: 1.3, sy: 0.35, y: 1.2, z: 0.02 }, 8, 4)],
    body: [...[-1, 1].map(s => cone(0.065, 0.13, '#e4475f', { sz: 0.5, rz: s * Math.PI / 2, x: s * 0.07, y: 0.69, z: 0.28 }, 4)), ball(0.032, '#e4475f', { y: 0.69, z: 0.29 }, 5, 4)] }),
    cyl(0.028, 0.028, 0.3, '#24395c', { rz: -0.5, x: 0.4, y: 0.68, z: 0.08 }, 5), cyl(0.25, 0.22, 0.035, '#c9d6e6', { x: 0.5, y: 0.84, z: 0.1 }, 14),
    dome(0.15, '#ff9440', { sy: 0.65, x: 0.5, y: 0.855, z: 0.1 }, 9, 3), ball(0.035, '#fff6e6', { x: 0.5, y: 0.96, z: 0.1 }, 5, 4)],
  // NOVA FILA: rena porteira com a bandeira
  fila: () => [...critter({ coat: '#a9764a', belly: '#ecd6b4', foot: '#4a3424', br: 0.27, hr: 0.25,
    head: [...muzzle('#ecd6b4', 0.89, 0.21, 0.115), ...kEyes(1.04, 0.22, 0.1), ...[-1, 1].flatMap(s => [
      ball(0.07, '#a9764a', { sx: 1.5, sy: 0.6, rz: s * 0.4, x: s * 0.27, y: 1.08 }, 6, 4),
      capsule(0.028, 0.26, '#f0dcb4', { rz: -s * 0.45, x: s * 0.17, y: 1.33 }, 2, 5), capsule(0.022, 0.13, '#f0dcb4', { rz: s * 0.6, x: s * 0.16, y: 1.39 }, 2, 5), capsule(0.022, 0.13, '#f0dcb4', { rz: -s * 1.1, x: s * 0.29, y: 1.41 }, 2, 5)])],
    body: [torus(0.22, 0.05, '#2f9c5c', { rx: Math.PI / 2, y: 0.7 }, 4, 12)] }),
    cyl(0.022, 0.022, 1.3, '#c98a4e', { x: 0.49, y: 0.65, z: 0.1 }, 5), ball(0.045, '#ffcb3d', { x: 0.49, y: 1.33, z: 0.1 }, 6, 5),
    rbox(0.4, 0.27, 0.025, '#e4475f', { x: 0.7, y: 1.14, z: 0.1 }, 0.01), box(0.17, 0.05, 0.035, '#fff6e6', { x: 0.7, y: 1.14, z: 0.1 }), box(0.05, 0.17, 0.035, '#fff6e6', { x: 0.7, y: 1.14, z: 0.1 })],
};
function otterKeeper(vest, hat) {
  const O = T.otter;
  return critter({ coat: O.fur, belly: O.face, foot: O.tail, br: 0.24, hr: 0.25,
    head: [...muzzle(O.face, 0.91, 0.2, 0.115), ...kEyes(1.045, 0.225, 0.1), ...roundEars(O.tail, O.face, 1.14, 0.21, 0.075), ...hat],
    body: [bake(new THREE.CylinderGeometry(0.252, 0.262, 0.27, 12, 1, true, 0.6, Math.PI * 2 - 1.2), vest, { y: 0.46 })],
    tail: [cyl(0.055, 0.12, 0.5, O.tail, { rx: 1.25, y: 0.16, z: -0.32 }, 7)] });
}

/** material dos bichos do campo: rig próprio por bicho (uAt = onde está, uSt.x = hora da comemoração, uSt.y = bloqueado) */
function keeperMaterial(uAt, uSt) {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78 });
  mat.onBeforeCompile = sh => {
    sh.uniforms.uAt = uAt; sh.uniforms.uSt = uSt;
    rigShader(sh, `attribute float npc;\nuniform vec3 uAt[${FIELD_MAX}];\nuniform vec2 uSt[${FIELD_MAX}];\nvarying float vLock;`, `
int who = int(npc + .5);
vec2 st = uSt[who];
vLock = st.y;
float walk = 0., swing = 0., carry = 0., seed = npc * 2.4;
#define uCheer st.x`);
    sh.vertexShader = sh.vertexShader.replace('#include <project_vertex>', 'transformed += uAt[who];\n#include <project_vertex>');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vLock;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(.3, .55, .15)) * .75 + .12), vLock * .88);');
  };
  mat.customProgramCacheKey = () => 'keeper';
  return mat;
}

const TILE_PAL = {
  gray: { fill: '#1d3158', hi: '#37598c', edge: '#eaf7ff', num: '#ffd85a', line: '#0b1830' },
  locked: { fill: '#6d7a92', hi: '#8793a9', edge: '#c9d1de', num: '#eef2f8', line: '#323c50' },
  max: { fill: '#b27d0c', hi: '#e8b534', edge: '#fff3b0', num: '#ffffff', line: '#5a3a00' },
};
// Campo de melhorias: cada tipo de texto tem UM tamanho de letra em todos os totens. Texto comprido não encolhe:
// as letras ficam mais estreitas (no mesmo tanto em todos os totens daquele tipo) e requisito e tapete usam duas linhas.
const fieldFont = px => `900 ${px}px Arial Black, Arial, sans-serif`;
/** aperto horizontal (<= 1) para a mais larga de `strs`, no tamanho `px`, caber em `w` */
function squeeze(g, px, w, strs) {
  g.font = fieldFont(px);
  return Math.min(1, w / Math.max(1, ...strs.map(t => g.measureText(t).width)));
}

/** placa do bicho (metade de cima da célula: nome e nível) e do totem (metade de baixo: preço, requisito ou MÁX) */
function paintSign(g, x, y, label, o, nameSx) {
  const pal = TILE_PAL[o.style];
  g.save(); g.translate(x, y); g.clearRect(0, 0, 256, 256);
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  const plate = (py, h, px, w) => {
    g.fillStyle = pal.edge; g.beginPath(); g.roundRect(px, py, w, h, 30); g.fill();
    const gr = g.createLinearGradient(0, py, 0, py + h); gr.addColorStop(0, pal.hi); gr.addColorStop(1, pal.fill);
    g.fillStyle = gr; g.beginPath(); g.roundRect(px + 7, py + 7, w - 14, h - 14, 24); g.fill();
  };
  // sx = aperto comum daquele tipo de texto; o limite pela largura `w` é só trava contra estouro
  const text = (str, cx, cy, px, fill, line, sx = 1, w = 226) => {
    g.font = fieldFont(px); g.lineWidth = line; g.strokeStyle = pal.line; g.fillStyle = fill;
    g.save(); g.translate(cx, cy); g.scale(Math.min(sx, w / g.measureText(str).width), 1);
    g.strokeText(str, 0, 0); g.fillText(str, 0, 0); g.restore();
  };
  plate(4, 120, 2, 252);
  text(label, 128, 45, 40, '#ffffff', 9, nameSx, 232);
  text(o.sub, 128, 94, 34, '#cfe6ff', 7);
  plate(134, 116, 2, 252);
  if (o.coin || o.style === 'max') {   // preço e MÁX: mesma letra
    const sx = squeeze(g, 64, 170, ['888k']);
    if (o.coin) {
      const w = g.measureText(o.text).width * sx, x0 = 128 - (w + 62) / 2;
      coinShape(g, x0 + 26, 192, 27);
      g.textAlign = 'left'; text(o.text, x0 + 62, 195, 64, pal.num, 11, sx, 170);
    } else text(o.text, 128, 195, 64, pal.num, 11, sx);
  } else {   // requisito em duas linhas: "CLIENTES / Nv2", "10 / NÍVEIS", "JÁ TEM / ESTEIRA"
    const cut = o.text.lastIndexOf(' ');
    text(o.text.slice(0, cut), 128, 173, 38, pal.num, 8);
    text(o.text.slice(cut + 1), 128, 216, 38, pal.num, 8);
  }
  g.restore();
}

/** a frase do tapete em duas linhas o mais parelhas possível */
function twoLines(str) {
  const w = str.split(' ');
  let lines = [str], best = Infinity;
  for (let i = 1; i < w.length; i++) {
    const two = [w.slice(0, i).join(' '), w.slice(i).join(' ')], len = Math.max(two[0].length, two[1].length);
    if (len < best) { best = len; lines = two; }
  }
  return lines;
}

/** tapete no chão diante do totem: ícone grande e, em até duas linhas, o que a melhoria faz */
function paintMat(g, x, y, it, sx) {
  g.save(); g.translate(x, y);
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  g.fillStyle = '#ffffff'; g.beginPath(); g.roundRect(4, 4, 248, 248, 40); g.fill();
  g.fillStyle = '#182a4f'; g.beginPath(); g.roundRect(12, 12, 232, 232, 32); g.fill();
  disc(g, 128, 74, 56, '#d9f1ff', null);
  const bell = (c, x, y, r) => { c.fillStyle = '#ffc93a'; c.beginPath(); c.arc(x, y + r * 0.35, r * 0.85, Math.PI, 0); c.fill(); c.fillRect(x - r, y + r * 0.3, r * 2, r * 0.24); disc(c, x, y - r * 0.6, r * 0.18, '#14264a', null); c.fillStyle = '#14264a'; c.fillRect(x - r, y + r * 0.6, r * 2, r * 0.14); };
  const own = { pesca: rawIcon, pescador: rodIcon, lenhador: logIcon, servir: cookedIcon, atendente: bell };   // sem repetir desenho entre parecidos
  (own[it.id] ?? ICONS[it.icon])(g, 128, 74, 42);
  const lines = twoLines(it.does);
  g.font = fieldFont(36);
  g.fillStyle = '#ffffff';
  g.translate(128, 0); g.scale(sx, 1);
  lines.forEach((t, i) => g.fillText(t, 0, (lines.length > 1 ? 167 : 188) + i * 46));
  g.restore();
}
function logIcon(g, cx, cy, s) {   // toras empilhadas
  for (const [dx, dy] of [[-0.5, 0.36], [0.5, 0.36], [0, -0.4]]) {
    disc(g, cx + s * dx, cy + s * dy, s * 0.48, '#a8713f');
    disc(g, cx + s * dx, cy + s * dy, s * 0.28, '#e8bd7c', '#8a5a2c', s * 0.07);
  }
}

/** Fila dos mestres junto à cerca: items = [{ id, label, x, z }] (x,z = onde parar para pagar). Atrás ficam o bicho,
 *  com o nome sobre a cabeça, ao lado o totem que enche com o que já foi pago e, no chão à frente, o que a melhoria faz.
 *  { group, set(i, {style,sub,text,coin,frac}), pop(i, scale, y), lock(i, b), cheer(i), near(i), mouth(i), tick() } — 5 draw calls. */
export function makeUpgradeField(items) {
  const group = new THREE.Group(), n = items.length;
  const at = Array.from({ length: FIELD_MAX }, () => new THREE.Vector3()), st = Array.from({ length: FIELD_MAX }, () => new THREE.Vector2(-99, 0));
  const BACK = 1.35, SC = 1.3, KX = -0.34, TX = 0.78, TZ = 0.2;   // bicho e totem em relação ao ponto de pagar
  const geos = items.map((it, i) => {
    const g = merge((KEEPERS[it.id] ?? KEEPERS.servir)().map(p => (p.attributes.rig ? p : limb(p, 0)[0])));
    g.setAttribute('npc', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(i), 1));
    return g;
  });
  const geo = merge(geos);
  geo.scale(SC, SC, SC);
  const rig = geo.attributes.rig;
  for (let i = 0; i < rig.count; i++) rig.setXYZW(i, rig.getX(i), rig.getY(i) * SC, rig.getZ(i) * SC, rig.getW(i) * SC);
  const center = new THREE.Vector3();
  items.forEach((it, i) => { at[i].set(it.x + KX, 0, it.z - BACK); center.add(at[i]); });
  center.divideScalar(n);
  geo.boundingSphere = new THREE.Sphere(center, Math.max(...items.map((_, i) => at[i].distanceTo(center))) + 2);
  const keepers = new THREE.Mesh(geo, keeperMaterial({ value: at }, { value: st }));
  keepers.receiveShadow = true;
  group.add(keepers);
  items.forEach(it => { const a = new THREE.Object3D(); a.position.set(it.x + KX, 0, it.z - BACK); group.add(a); contact(a, 1.25); });

  // totens (instanciados): corpo e, na frente dele, a coluna que sobe
  const post = merge([
    cyl(0.4, 0.46, 0.16, '#8a97b4', { y: 0.08 }, 10),
    box(0.52, 1.46, 0.18, '#16233f', { y: 0.89 }),
    box(0.08, 1.46, 0.12, '#ffcb3d', { x: -0.27, y: 0.89, z: 0.08 }),
    box(0.08, 1.46, 0.12, '#ffcb3d', { x: 0.27, y: 0.89, z: 0.08 }),
    box(0.64, 0.1, 0.26, '#ffcb3d', { y: 1.66 }),
  ]);
  const posts = new THREE.InstancedMesh(post, vstd(0.6), n);
  const fills = new THREE.InstancedMesh(new THREE.BoxGeometry(0.4, 1.4, 0.08).translate(0, 0.7, 0), new THREE.MeshBasicMaterial({ toneMapped: false }), n);
  // placas (instanciadas, um atlas só): 0..n-1 = nome sobre a cabeça; n..2n-1 = preço no alto do totem
  const cv = canvas(1024), g2 = cv.getContext('2d'), tex = canvasTex(cv);
  const plane = new THREE.PlaneGeometry(1, 0.5).rotateX(-THREE.MathUtils.degToRad(config.camera.pitchDeg));
  const cell = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    const u = (i % 4) * 0.25, v = 1 - (Math.floor(i / 4) + 1) * 0.25;
    cell.set([u, v + 0.125], i * 2);
    cell.set([u, v], (n + i) * 2);
  }
  plane.setAttribute('cell', new THREE.InstancedBufferAttribute(cell, 2));
  const sm = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false });
  sm.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 cell;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = vMapUv * vec2(.25, .125) + cell;');
  };
  sm.customProgramCacheKey = () => 'signs';
  const signs = new THREE.InstancedMesh(plane, sm, n * 2);
  signs.renderOrder = 2;

  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), color = new THREE.Color();
  // tapetes no chão (atlas próprio, pintado uma vez só)
  const mcv = canvas(1024), mg = mcv.getContext('2d');
  const matSx = squeeze(mg, 36, 214, items.flatMap(it => twoLines(it.does)));
  items.forEach((it, i) => paintMat(mg, (i % 4) * 256, Math.floor(i / 4) * 256, it, matSx));
  const nameSx = squeeze(g2, 40, 232, items.map(it => it.label));
  const matPlane = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  matPlane.setAttribute('cell', new THREE.InstancedBufferAttribute(new Float32Array(items.flatMap((_, i) => [(i % 4) * 0.25, 1 - (Math.floor(i / 4) + 1) * 0.25])), 2));
  const mm = new THREE.MeshBasicMaterial({ map: canvasTex(mcv), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, toneMapped: false });
  mm.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 cell;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = vMapUv * .25 + cell;');
  };
  mm.customProgramCacheKey = () => 'mats';
  const mats = new THREE.InstancedMesh(matPlane, mm, n);
  items.forEach((it, i) => { mats.setMatrixAt(i, m.compose(p.set(it.x, 0.024, it.z + 0.3), q, s.set(2.36, 1, 2.3))); mats.setColorAt(i, color.set('#ffffff')); });
  mats.computeBoundingSphere();
  group.add(mats);
  const frac = new Array(n).fill(0), scale = new Array(n).fill(1), lift = new Array(n).fill(0);
  const put = (mesh, i, x, y, z, sx, sy = sx, sz = sx) => { mesh.setMatrixAt(i, m.compose(p.set(x, y, z), q, s.set(sx, sy, sz))); mesh.instanceMatrix.needsUpdate = true; };
  const place = i => {
    const it = items[i], k = scale[i], y = lift[i], z = it.z - BACK;
    at[i].y = y * 1.6;
    put(posts, i, it.x + TX, 0, z + TZ, k);
    put(fills, i, it.x + TX, 0.19 * k, z + TZ + 0.12, k, k * Math.max(0.001, frac[i]), k);
    put(signs, i, it.x + KX, 2.75 + y, z, 2.15 * k);
    put(signs, n + i, it.x + TX, 1.86 + y, z + TZ + 0.1, 1.2 * k);
  };
  items.forEach((_, i) => { place(i); posts.setColorAt(i, color.set('#ffffff')); fills.setColorAt(i, color); });
  for (const o of [posts, fills, signs]) { o.computeBoundingSphere(); group.add(o); }
  posts.receiveShadow = true;
  const keys = [];
  let dirty = false, sent = -1;
  // a fila é comprida e as esferas de corte dela são enormes: fora da tela some inteira (poupa 5 desenhos na cozinha)
  const row = new THREE.Box3().setFromPoints(items.flatMap(it => [new THREE.Vector3(it.x - 1.6, 0, it.z - BACK - 1), new THREE.Vector3(it.x + 1.6, 3.6, it.z + 1.5)])).expandByScalar(1.5);
  const frustum = new THREE.Frustum(), view = new THREE.Matrix4();
  return {
    group,
    set(i, o) {
      if (o.frac !== frac[i]) { frac[i] = o.frac; place(i); }
      const k = `${o.style}|${o.sub}|${o.text}`;
      if (keys[i] === k) return;
      keys[i] = k; dirty = true;
      fills.setColorAt(i, color.set(o.style === 'max' ? '#ffcb3d' : '#5feba0')); fills.instanceColor.needsUpdate = true;
      paintSign(g2, (i % 4) * 256, Math.floor(i / 4) * 256, items[i].label, o, nameSx);
    },
    pop(i, k, y) { scale[i] = k; lift[i] = y; place(i); },
    lock(i, b) {
      if ((st[i].y === 1) === b) return;
      st[i].y = b ? 1 : 0;
      posts.setColorAt(i, color.set(b ? '#8b93a3' : '#ffffff')); posts.instanceColor.needsUpdate = true;
      mats.setColorAt(i, color.set(b ? '#a9aeb8' : '#ffffff')); mats.instanceColor.needsUpdate = true;
    },
    cheer(i) { st[i].x = tickClock(); },
    /** com o jogador perto, o mestre acena de tempos em tempos */
    near(i) { if (!st[i].y && tickClock() - st[i].x > 2.2) st[i].x = CLOCK.value; },
    /** por onde as notas entram no totem */
    mouth(i) { return new THREE.Vector3(items[i].x + TX, 1.3, items[i].z - BACK + TZ + 0.2); },
    tick(camera) {
      group.visible = frustum.setFromProjectionMatrix(view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)).intersectsBox(row);
      const now = tickClock();
      if (dirty && now - sent > 0.06) { dirty = false; sent = now; tex.needsUpdate = true; }   // atlas grande: no máx. ~16 envios/s
    },
  };
}
