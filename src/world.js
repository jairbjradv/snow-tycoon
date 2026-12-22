import * as THREE from 'three';
import { config } from './config.js';
import { makeGround, makeFence, makeScenery, makeLights, makeIceWall, makeDecor, makeVillageDecor, makeContactShadows } from './models.js';
import { look } from './village.js';
import { motion } from './feel.js';

const W = config.world, C = config.camera;

export const scene = new THREE.Scene();
// céu: noite clara com cortinas de aurora (textura em tela cheia; aparece na tela de título). Cores da vila.
const skyCv = document.createElement('canvas'); skyCv.width = 256; skyCv.height = 512;
function paintSky() {
  const g = skyCv.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 512);
  [0, 0.16, 0.3, 0.42, 1].forEach((at, i) => gr.addColorStop(at, W.sky[i]));
  g.fillStyle = gr; g.fillRect(0, 0, 256, 512);
  g.globalCompositeOperation = 'lighter';
  for (const [y, amp, freq, ph, hgt, rgb] of [[120, 22, 0.031, 0.4, 85, '40,210,160'], [95, 16, 0.047, 2.1, 60, '110,90,220'], [150, 12, 0.06, 4, 45, '50,170,210']]) {
    for (let x = 0; x < 256; x += 2) {
      const yy = y + Math.sin(x * freq + ph) * amp + Math.sin(x * freq * 2.7) * amp * 0.35;
      const a = Math.min(1, (0.2 + 0.18 * Math.abs(Math.sin(x * 0.11 + ph * 3))) * W.auroraBoost);
      const c = g.createLinearGradient(0, yy - hgt, 0, yy + 8);
      c.addColorStop(0, `rgba(${rgb},0)`); c.addColorStop(0.82, `rgba(${rgb},${a})`); c.addColorStop(1, `rgba(${rgb},0)`);
      g.fillStyle = c; g.fillRect(x, yy - hgt, 2, hgt + 8);
    }
  }
  for (let i = 0; i < (W.stars ? 70 : 0); i++) { g.fillStyle = `rgba(255,255,255,${0.25 + (i % 5) * 0.12})`; g.fillRect((i * 97) % 256, (i * 53) % 110, 1.5, 1.5); }
}
const skyTex = new THREE.CanvasTexture(skyCv); skyTex.colorSpace = THREE.SRGBColorSpace;
scene.background = skyTex;
scene.fog = new THREE.Fog(0xc4e2ee, 42, 95);

export const camera = new THREE.PerspectiveCamera(C.fov, 1, 0.1, 160);
export let renderer = null;

export function addToWorld(obj) { scene.add(obj); return obj; }

const pitch = THREE.MathUtils.degToRad(C.pitchDeg);
const camOffset = new THREE.Vector3(0, Math.sin(pitch), Math.cos(pitch)).multiplyScalar(C.distance);
const camTarget = new THREE.Vector3();
const camBase = new THREE.Vector3();
let shakeT = 0, wall = null, meltT = -1, zoom = 1, zoomTarget = 1;
let wall2 = null, melt2T = -1, decor = null;   // muro oeste (pad 'expand2') e decoração por nível
let extra = null;   // enfeites próprios da vila
let lights = null;
let intro = 0;   // 0 = câmera do título, 1 = câmera do jogo
const titlePos = new THREE.Vector3(), titleLook = new THREE.Vector3(), lookAt = new THREE.Vector3();

let dprCap = config.maxPixelRatio, buyT = 0;
/** perf.js baixa/sobe a resolução conforme o tempo de quadro */
export function setDprCap(v) { if (v !== dprCap) { dprCap = v; resize(); } }

// O cenário ocupa a tela toda e o HUD flutua por cima. No retrato o enquadramento é o da área livre abaixo do HUD
// (mesma escala e mesma posição do jogador); a faixa de cima só mostra mais cenário.
function resize() {
  const portrait = window.innerWidth / window.innerHeight < 0.8;
  const onTitle = document.getElementById('hud').classList.contains('titulo');   // no título o céu ocupa a tela toda
  const top = portrait && !onTitle ? document.getElementById('hudbar')?.offsetHeight || 0 : 0;
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, dprCap));
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  // Retrato: afasta a câmera para caber mais largura
  const free = w / (h - top);
  camera.userData.fitMul = (free < 0.8 ? 1 + (0.8 - free) * 1.1 : 1) * h / (h - top);
  if (top) camera.setViewOffset(w, h, 0, -top / 2, w, h);   // atualiza a projeção
  else { camera.clearViewOffset(); camera.updateProjectionMatrix(); }
}

export function init(ctx) {
  renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('game'), antialias: true });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  window.addEventListener('resize', resize);
  resize();
  paintSky(); skyTex.needsUpdate = true;
  scene.fog.color.setHex(W.fogColor);
  extra = makeVillageDecor(look().decor, config.villages.spots, look().moenda);
  if (extra) scene.add(extra.group);
  const fence = makeFence(W);
  lights = makeLights(W);
  scene.add(makeGround(W), lights, fence, makeScenery(W));
  wall = makeIceWall(W.iceWall);
  wall2 = makeIceWall(W.iceWall2);
  decor = makeDecor(W, fence.userData.pts);
  scene.add(wall.group, wall2.group, decor.group);
  scene.add(makeContactShadows());   // sombra de contato dos personagens (1 draw)
  ctx.state.on('padBought', e => {
    if (!motion.reduce) { shakeT = C.shakeTime; buyT = config.juice.buyZoomTime; }
    if (e.unlock.includes('expand')) { meltT = 0; zoomTarget = C.expandZoom; }   // muro de gelo some, câmera afasta
    if (e.unlock.includes('expand2')) { melt2T = 0; zoomTarget = C.expandZoom2; }   // muro oeste derrete, câmera afasta mais um degrau
  });
  ctx.state.on('levelUp', e => decor.setLevel(e.level));
  // restauração do save (sem animação): muros já derretidos, câmera já afastada, decoração do nível
  ctx.state.on('padRestored', e => {
    if (e.id === 'expand') { scene.remove(wall.group); meltT = -1; zoom = zoomTarget = C.expandZoom; }
    if (e.id === 'expand2') { scene.remove(wall2.group); melt2T = -1; zoom = zoomTarget = C.expandZoom2; }
  });
  ctx.state.on('levelRestored', e => decor.setLevel(e.level));
}

let snapped = false;
export function update(dt, ctx) {
  if (meltT >= 0) {
    meltT += dt / 0.9;
    wall.melt(Math.min(meltT, 1));
    if (meltT >= 1) { scene.remove(wall.group); meltT = -1; }
  }
  if (melt2T >= 0) {
    melt2T += dt / 0.9;
    wall2.melt(Math.min(melt2T, 1));
    if (melt2T >= 1) { scene.remove(wall2.group); melt2T = -1; }
  }
  decor.tick(dt);
  extra?.tick(dt);
  zoom += (zoomTarget - zoom) * (1 - Math.exp(-2 * dt));
  buyT = Math.max(0, buyT - dt);
  const punch = 1 - config.juice.buyZoom * Math.sin(Math.PI * (buyT / config.juice.buyZoomTime));
  const p = ctx.player.group.position, fit = (camera.userData.fitMul || 1) * zoom * punch;
  // fora do título, além da borda do chão aparece a cor da névoa (nunca o azul-escuro do topo do céu)
  if (intro >= 1 && scene.background === skyTex) scene.background = scene.fog.color;
  lights.userData.follow(p.x, p.z - 4);   // a câmera vê mais à frente do jogador do que atrás
  camTarget.set(p.x, 0, p.z).add(camOffset.clone().multiplyScalar(fit));
  if (!snapped) { camBase.copy(camTarget); snapped = true; }
  else camBase.lerp(camTarget, 1 - Math.exp(-C.lerp * dt));
  camera.position.copy(camBase);
  // olha para o ponto no chão logo à frente da câmera (pitch constante, mesmo com lerp)
  lookAt.set(camBase.x, 0, camBase.z - camOffset.z * fit);
  // tela de título: câmera baixa olhando o céu e os iglus; ao tocar, desce até a visão do jogo
  const TT = config.theme.title;
  if (!ctx.paused && intro < 1) intro = Math.min(1, intro + dt / TT.blend);
  if (intro < 1) {
    const k = intro * intro * (3 - 2 * intro);
    camera.position.lerpVectors(titlePos.set(0, TT.y, TT.z), camBase, k);
    lookAt.lerpVectors(titleLook.set(0, TT.lookY, TT.lookZ), lookAt.clone(), k);
  }
  camera.lookAt(lookAt);
  if (shakeT > 0) {
    shakeT = Math.max(0, shakeT - dt);
    const k = (shakeT / C.shakeTime) * C.shakeAmp;
    camera.position.x += Math.sin(shakeT * 70) * k;
    camera.position.y += Math.cos(shakeT * 83) * k;
  }
}

export function render() { renderer.render(scene, camera); }
