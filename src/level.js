import { config } from './config.js';

// Nível do restaurante: sobe quando state.totalEarned (dinheiro ganho) passa de config.levels[n-1].
// Efeitos: state.levelMul (+config.levelPriceBonus por nível sobre o preço), pedidos maiores (customers.js),
// decoração (world.js escuta 'levelUp'), toast/HUD (hud.js) e confete (fx.js).
export function update(dt, { state }) {
  const L = config.levels;
  let lv = 1;
  while (lv < L.length && state.totalEarned >= L[lv]) lv++;
  if (lv <= state.level) return;
  state.level = lv;
  state.levelMul = 1 + config.levelPriceBonus * (lv - 1);
  state.emit('levelUp', { level: lv });
}
