import * as THREE from 'three';
import { config } from './config.js';
import { makeZzz } from './models.js';

// Cochilo: ajudante sem trabalho há config.nap.delay s senta e dorme com "zz"; com trabalho, levanta na hora.
// Cada ajudante guarda um napper() e chama rest() todo passo; todos os "zz" são um desenho só.
const MAX = 12;   // 2 carregadores, lenhador, pescador, colhedora e 4 atendentes
export const napper = () => ({ still: 0, sit: 0 });
/** idle = sem trabalho e parado no posto. Devolve quanto está sentado (0 = de pé, 1 = dormindo) */
export function rest(n, idle, dt) {
  n.still = idle ? n.still + dt : 0;
  n.sit = Math.min(1, Math.max(0, n.sit + (n.still >= config.nap.delay ? dt / 0.6 : -dt / 0.25)));
  return n.sit;
}
/** senta o corpo de um ajudante (chamar depois de pôr body.position.y do passo) */
export function pose(body, k, x, z) {
  body.rotation.order = 'YXZ';
  body.rotation.x = -0.22 * k;   // recosta
  body.position.y -= 0.2 * k;
  body.scale.y = 1 - k * (0.1 - 0.025 * Math.sin(time * 2.2 + x));   // respira
  if (k > 0.9) zzz(x, 1.9, z);
}

const spots = [];
/** um "zz" sobre (x, y, z) neste quadro */
export function zzz(x, y, z) { if (spots.length < MAX) spots.push({ x, y, z }); }

let mesh, time = 0;
const m = new THREE.Matrix4(), p = new THREE.Vector3(), s = new THREE.Vector3();

export function init(ctx) {
  mesh = makeZzz(MAX);
  ctx.scene.add(mesh);
}

export function update(dt, { camera }) {
  time += dt;
  spots.forEach((o, i) => {
    const t = (time * 0.6 + i * 0.37) % 1;   // sobe e cresce devagar
    s.setScalar(0.85 + t * 0.3);
    mesh.setMatrixAt(i, m.compose(p.set(o.x + 0.3 + t * 0.15, o.y + t * 0.3, o.z), camera.quaternion, s));
  });
  mesh.count = spots.length;
  mesh.visible = spots.length > 0;
  mesh.instanceMatrix.needsUpdate = true;
  spots.length = 0;
}
