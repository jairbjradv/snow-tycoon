import { config } from './config.js';
import { renderer, setDprCap } from './world.js';

// Qualidade adaptativa: se o quadro médio fica lento, baixa o pixel ratio; se sobra folga por um tempo, sobe de volta.
// Se baixar não melhora nada (ex.: iPhone em Modo Pouca Energia trava em 30 fps), desfaz e para de baixar.
// Com ?fps na URL mostra um marcador para medir no aparelho.
const Q = config.quality;
let level = 0, sum = 0, n = 0, fastT = 0, before = 0, locked = false, dropped = false, rose = false, settled = false, warm = Q.warmup;
let box = null;

const top = () => Math.min(window.devicePixelRatio || 1, config.maxPixelRatio);
const levels = () => Q.dpr.filter(v => v < top()).concat(top()).sort((a, b) => b - a);
function apply(i) { level = i; setDprCap(levels()[i]); }

export function init() {
  if (!new URLSearchParams(location.search).has('fps')) return;
  box = document.createElement('div');
  box.id = 'fps';
  box.textContent = 'medindo…';
  box.style.cssText = 'position:fixed;left:50%;transform:translateX(-50%);top:env(safe-area-inset-top);padding:0 6px;border-radius:0 0 6px 6px;background:rgba(0,0,0,.65);color:#7dffa0;font:700 9px/11px ui-monospace,monospace;white-space:nowrap;pointer-events:none;z-index:20;';
  document.body.appendChild(box);
}

/** dt real do quadro (s), sem o teto de config.maxDt */
export function frame(dt) {
  if (dt > 0.25) return;   // voltou de pausa: não conta
  if (warm > 0) { warm -= dt; return; }
  sum += dt; n++;
  if (sum < Q.window) return;
  const ms = 1000 * sum / n, fps = n / sum, len = sum;
  sum = 0; n = 0;
  if (box) box.textContent = `${fps.toFixed(0)} fps · ${ms.toFixed(1)} ms · ${renderer.getPixelRatio().toFixed(2)}x · ${renderer.info.render.calls} dc · ${(renderer.info.render.triangles / 1000).toFixed(0)}k tri`;
  if (dropped) {   // confere se a última redução ajudou
    dropped = false;
    if (ms > before * 0.92) { locked = true; apply(level - 1); return; }
  }
  if (ms > Q.slowMs) {
    fastT = 0;
    if (!locked && level < levels().length - 1) { before = ms; dropped = true; settled = rose; apply(level + 1); }
  } else if (ms < Q.fastMs && level > 0 && !settled) {
    fastT += len;
    if (fastT >= Q.upAfter) { fastT = 0; rose = true; apply(level - 1); }   // se depois precisar baixar de novo, fica embaixo (não oscila)
  } else fastT = 0;
}
