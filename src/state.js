import { config } from './config.js';

const listeners = {};

/** valor curto para pads e HUD: 950, "1,2k", "13k". `round` = Math.ceil para o que falta pagar (nunca mostra a menos) */
export function fmt(n, round = Math.floor) {
  n = round(n);
  if (n < 1000) return String(n);
  const [div, unit] = n < 1e6 ? [1e3, 'k'] : [1e6, 'M'];
  return `${String(round(n / (div / 10)) / 10).replace('.', ',')}${unit}`;
}

export const state = {
  money: 0,
  carryCap: config.carryCap,
  speedMul: 1,
  chefCount: 1,
  registerLv: 0,      // nível da caixa registradora (0 = sem caixa)
  unlocked: {},       // o que já existe (upgrades.js)
  buys: 0,            // altura: níveis na escala antiga (um de 5 conta 2); mede o ritmo
  niveis: 0,          // total de níveis comprados (o que o jogador vê)
  band: 0,            // faixa de demanda
  regenMul: 1,        // multiplica a recarga do tanque
  level: 1,           // nível do restaurante (level.js)
  levelMul: 1,        // multiplicador de preço por nível
  totalEarned: 0,     // dinheiro ganho (só entradas; gastar em pads não reduz)
  reputation: config.patience.repStart,   // 1..5 estrelas (customers.js)
  tips: {},           // toasts de 1ª vez já mostrados
  nick: '',           // apelido no ranking
  played: 0,          // s jogados (os rivais do ranking crescem com isto, não com o relógio)
  tip(id) { if (this.tips[id]) return; this.tips[id] = true; this.emit('tip', { text: config.tips[id] }); },
  on(evt, fn) { (listeners[evt] ||= []).push(fn); },
  emit(evt, data) { (listeners[evt] || []).forEach(fn => fn(data)); },
  addMoney(n) { this.money += n; if (n > 0) this.totalEarned += n; this.emit('moneyChanged', this.money); },
};
