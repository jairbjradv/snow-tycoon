import { config } from './config.js';

// Vetor de movimento normalizado (|v| <= 1) no plano XZ.
// Tela: cima = -z (para longe da câmera), direita = +x.
export const input = { x: 0, z: 0, active: false };

const keys = new Set();
let joy = null; // { id, ox, oy, dx, dy }
let base, knob, blocked = false;

// painel aberto (panels.js): solta o joystick e ignora teclado
export function setBlocked(b) {
  blocked = b;
  if (b && joy) { joy = null; base.style.display = knob.style.display = 'none'; }
}

function makeEl(size, css) {
  const e = document.createElement('div');
  e.style.cssText = `position:fixed;width:${size}px;height:${size}px;margin:${-size / 2}px 0 0 ${-size / 2}px;border-radius:50%;pointer-events:none;display:none;z-index:5;${css}`;
  document.body.appendChild(e);
  return e;
}

function onDown(e) {
  if (joy && !e.isPrimary) return;   // toque principal novo = o anterior acabou, mesmo que o fim dele tenha se perdido
  joy = { id: e.pointerId, ox: e.clientX, oy: e.clientY, dx: 0, dy: 0 };
  const R = config.input.joystickRadius;
  base.style.cssText += `;left:${e.clientX}px;top:${e.clientY}px;display:block`;
  knob.style.cssText += `;left:${e.clientX}px;top:${e.clientY}px;display:block`;
  base.style.width = base.style.height = R * 2 + 'px';
  base.style.margin = `${-R}px 0 0 ${-R}px`;
}

function onMove(e) {
  if (!joy || e.pointerId !== joy.id) return;
  const R = config.input.joystickRadius;
  let dx = e.clientX - joy.ox, dy = e.clientY - joy.oy;
  const len = Math.hypot(dx, dy);
  if (len > R) { dx *= R / len; dy *= R / len; }
  joy.dx = dx; joy.dy = dy;
  knob.style.left = joy.ox + dx + 'px';
  knob.style.top = joy.oy + dy + 'px';
}

function onUp(e) {
  if (joy && e.pointerId === joy.id) release();
}
function release() {
  joy = null;
  base.style.display = knob.style.display = 'none';
}

export function init() {
  base = makeEl(110, 'background:rgba(255,255,255,.18);border:2px solid rgba(255,255,255,.55);');
  knob = makeEl(50, 'background:rgba(255,255,255,.65);box-shadow:0 2px 8px rgba(0,0,0,.25);');
  window.addEventListener('pointerdown', onDown);
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
  window.addEventListener('pointercancel', onUp);
  window.addEventListener('keydown', e => keys.add(e.code));
  window.addEventListener('keyup', e => keys.delete(e.code));
  window.addEventListener('blur', () => { keys.clear(); release(); });   // o fim do toque não chega com a página fora de foco
}

export function update() {
  let x = 0, z = 0;
  if (joy) {
    const R = config.input.joystickRadius;
    x = joy.dx / R; z = joy.dy / R;
  }
  if (keys.has('KeyA') || keys.has('ArrowLeft')) x -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) x += 1;
  if (keys.has('KeyW') || keys.has('ArrowUp')) z -= 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) z += 1;
  const len = Math.hypot(x, z);
  if (len < config.input.deadzone) { x = z = 0; }
  else if (len > 1) { x /= len; z /= len; }
  if (blocked) x = z = 0;
  input.x = x; input.z = z;
  input.active = x !== 0 || z !== 0;
}
