// Sensação: opção de "menos tremida" (padrão = prefers-reduced-motion, lembrada no aparelho) e mola de squash/stretch.
const KEY = 'snowTycoon.calm';
const media = window.matchMedia?.('(prefers-reduced-motion: reduce)');
let saved = null;
try { saved = localStorage.getItem(KEY); } catch (e) { /* storage bloqueado */ }

export const motion = { reduce: saved != null ? saved === '1' : !!media?.matches };
export function setReduce(v) {
  motion.reduce = !!v;
  try { localStorage.setItem(KEY, v ? '1' : '0'); } catch (e) { /* storage bloqueado */ }
}

/** mola amortecida sem alocação por evento: kick(amp) reinicia, step(dt) devolve o desvio atual (0 = em repouso) */
export function spring(freq = 26, damp = 9) {
  let amp = 0, t = 0;
  const env = () => amp * Math.exp(-damp * t);
  return {
    kick(a) { if (!motion.reduce && a >= env()) { amp = a; t = 0; } },
    step(dt) {
      if (!amp) return 0;
      t += dt;
      if (env() < 0.004) { amp = 0; return 0; }
      return env() * Math.cos(freq * t);
    },
  };
}
