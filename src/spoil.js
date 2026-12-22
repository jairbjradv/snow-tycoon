import { config } from './config.js';
import { kitchen } from './stations.js';

// Cozido acumulado acima de config.spoil.limit por `delay` s começa a estragar (1 a cada `interval` s).
// fx.js desenha a fumaça (evento 'fishSpoiled'); hud.js mostra o aviso enquanto `spoil.warn`.
export const spoil = { warn: false, t: 0 };

export function update(dt, { state }) {
  const S = config.spoil;
  spoil.warn = Object.keys(state.unlocked).length >= S.minPads && kitchen.cooked > S.limit;
  if (!spoil.warn) { spoil.t = 0; return; }
  state.tip('spoil');
  spoil.t += dt;
  if (spoil.t >= S.delay + S.interval) {
    spoil.t -= S.interval;
    kitchen.cooked--;
    state.emit('fishSpoiled', { left: kitchen.cooked });
  }
}
