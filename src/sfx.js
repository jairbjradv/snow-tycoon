// Efeitos sonoros por destino. Cada destino tem a própria escala e o próprio instrumento;
// cada toque varia um pouco em afinação, volume e timbre para não enjoar.
import { hz } from './synth.js';

const rnd = (a, b) => a + Math.random() * (b - a);
const PENTA = [0, 2, 4, 7, 9];
export const TEMAS = {
  geleira: { tom: 74, escala: PENTA },                  // ré
  brasil: { tom: 67, escala: PENTA },                   // sol
  japao: { tom: 62, escala: [0, 2, 3, 7, 8] },          // hirajoshi em ré
  italia: { tom: 72, escala: PENTA },                   // dó
  mexico: { tom: 62, escala: [0, 4, 7, 9, 11] },        // ré
  aurora: { tom: 65, escala: [0, 2, 4, 6, 9] },         // fá lídio
  termas: { tom: 72, escala: PENTA },                   // dó
};

export function criarEfeitos(S, out, id) {
  const aqui = TEMAS[id] ? id : 'geleira', tema = TEMAS[aqui];
  const agora = (d = 0) => S.ac.currentTime + 0.005 + d;
  const grau = n => tema.tom + 12 * Math.floor(n / tema.escala.length) + tema.escala[n % tema.escala.length];
  const vol = v => v * rnd(0.85, 1.1), desafina = () => rnd(-18, 18);
  let ultimo = 0;
  const sorteia = n => (ultimo = (ultimo + 1 + Math.floor(Math.random() * (n - 1))) % n);   // nunca repete a variação

  // instrumento de cada destino, para tudo que é "nota"
  const VOZ = {
    geleira: (t, m, v, d = 0.5) => S.sino(out, t, m, { vol: v, razao: 4, indice: 0.8, dur: d, detune: desafina() }),
    brasil: (t, m, v, d = 0.5) => { S.pinca(out, t, m, { vol: v * 1.5, detune: desafina(), corta: d }); S.tom(out, t, hz(m), 0.08, { vol: v * 0.3, detune: desafina() }); },
    japao: (t, m, v, d = 0.7) => S.pinca(out, t, m, { tipo: 'koto', vol: v * 1.4, detune: desafina(), corta: d }),
    italia: (t, m, v, d = 0.4) => S.pinca(out, t, m, { tipo: 'bandolim', vol: v * 1.4, detune: desafina(), corta: d }),
    mexico: (t, m, v, d = 0.35) => S.lamina(out, t, m, { vol: v * 1.1, dur: d, detune: desafina() }),
    aurora: (t, m, v, d = 0.8) => S.sino(out, t, m + 12, { vol: v * 0.8, razao: 3.01, indice: 1, dur: d, detune: desafina() }),
    termas: (t, m, v, d = 0.6) => S.lamina(out, t, m, { vol: v * 1.1, parcial: 5.9, dur: d, detune: desafina() }),
  }[aqui];
  const arpejo = (graus, passo, v, d, inicio = 0) => graus.forEach((g, i) => VOZ(agora(inicio + i * passo), grau(g), vol(v), i === graus.length - 1 ? d * 2 : d));

  const vento = (dur, f, para, v) => S.chiado(out, agora(), dur, { f, para, q: 0.8, vol: v, atk: dur * 0.4 });
  const estalos = (n, ate, f, v) => { for (let i = 0; i < n; i++) S.chiado(out, agora(rnd(0.02, ate)), rnd(0.012, 0.035), { type: 'highpass', f: f * rnd(0.7, 1.4), vol: vol(v), atk: 0.001 }); };
  const bolhas = (n, ate, v) => { for (let i = 0; i < n; i++) { const f = rnd(350, 900); S.tom(out, agora(rnd(0, ate)), f, 0.07, { vol: vol(v), para: f * 1.9 }); } };

  // assar / preparar
  const PREPARO = {
    geleira: () => { S.chiado(out, agora(), 0.55, { f: 6000 * rnd(0.85, 1.1), para: 3500, q: 0.6, vol: vol(0.07) }); estalos(3, 0.4, 4000, 0.05); },
    brasil: () => { S.chiado(out, agora(), 0.6, { f: 5200 * rnd(0.9, 1.15), q: 0.5, vol: vol(0.06), atk: 0.05 }); bolhas(5, 0.45, 0.045); },
    japao: () => { for (let i = 0; i < 3; i++) { const t = agora(i * 0.13 + rnd(0, 0.015)); S.toco(out, t, 900 * rnd(0.9, 1.1), vol(0.11)); S.chiado(out, t, 0.04, { type: 'highpass', f: 5000, vol: 0.06, atk: 0.002 }); } },
    italia: () => { S.chiado(out, agora(), 0.7, { type: 'lowpass', f: 300, para: 1400, vol: vol(0.16), atk: 0.2 }); estalos(7, 0.65, 2500, 0.08); },
    mexico: () => { S.chiado(out, agora(), 0.6, { f: 4200 * rnd(0.9, 1.1), para: 6500, q: 0.8, vol: vol(0.08), atk: 0.03 }); S.toco(out, agora(0.05), 2100, 0.04); S.toco(out, agora(0.17), 1900, 0.035); },
    aurora: () => { estalos(5, 0.5, 3000, 0.06); S.chiado(out, agora(), 0.6, { f: 7500, q: 3, vol: vol(0.035), atk: 0.2 }); },
    termas: () => { S.chiado(out, agora(), 0.7, { type: 'highpass', f: 3000, para: 6000, vol: vol(0.055), atk: 0.12 }); bolhas(4, 0.5, 0.04); },
  }[aqui];

  // comida pronta
  const PRONTO = {
    geleira: () => { S.sino(out, agora(), 91, { vol: 0.14, razao: 4, indice: 0.6, dur: 0.6 }); S.sino(out, agora(0.07), 98, { vol: 0.07, razao: 4, indice: 0.4, dur: 0.4 }); },
    brasil: () => { S.agogo(out, agora(), false, vol(0.12)); S.agogo(out, agora(0.11), true, vol(0.12)); },
    japao: () => S.sino(out, agora(), 86 + (sorteia(2) ? 0 : 5), { vol: vol(0.13), razao: 2.76, indice: 0.7, dur: 1.4 }),
    italia: () => { for (const d of [0, 0.09]) S.sino(out, agora(d), 93, { vol: vol(0.11), razao: 1.41, indice: 0.8, dur: 0.5 }); },
    mexico: () => { S.lamina(out, agora(), 81, { vol: vol(0.2), dur: 0.3 }); S.lamina(out, agora(0.09), 86, { vol: vol(0.2), dur: 0.5 }); },
    aurora: () => [0, 6, 11].forEach((s, i) => S.sino(out, agora(i * 0.05), 89 + s, { vol: 0.055, razao: 3.01, indice: 0.7, dur: 1.2 })),
    termas: () => S.sino(out, agora(), 79 + (sorteia(2) ? 0 : 2), { vol: vol(0.13), razao: 2.4, indice: 0.5, dur: 1.3 }),
  }[aqui];

  // rajada (o "vento" de cada lugar)
  const RAJADA = {
    geleira: () => { vento(1.8, 500, 1400, 0.2); arpejo([7, 6, 5], 0.16, 0.09, 0.4, 0.3); },
    brasil: () => { S.chiado(out, agora(), 2, { type: 'highpass', f: 2500, vol: 0.09, atk: 0.6 }); bolhas(14, 1.6, 0.03); S.tom(out, agora(0.5), 60, 1.3, { vol: 0.18, para: 38, atk: 0.2 }); },
    japao: () => { vento(1.8, 700, 1600, 0.13); for (let i = 0; i < 6; i++) S.sino(out, agora(0.2 + i * 0.16), grau(10 + sorteia(5)), { vol: 0.045, razao: 2.76, indice: 0.5, dur: 0.9 }); },
    italia: () => { vento(2, 350, 1100, 0.22); S.chiado(out, agora(0.7), 1.2, { type: 'lowpass', f: 1600, para: 300, vol: 0.14, atk: 0.4 }); arpejo([5, 7], 0.2, 0.09, 0.3, 0.3); },
    mexico: () => { vento(1.8, 900, 2200, 0.16); for (let i = 0; i < 10; i++) S.chocalho(out, agora(0.1 + i * 0.11), 0.06 * (i % 2 ? 0.6 : 1), 0.08); },
    aurora: () => { vento(2.2, 1800, 4200, 0.07); arpejo([5, 7, 8, 10, 12], 0.18, 0.06, 0.9, 0.2); },
    termas: () => { S.chiado(out, agora(), 1.8, { type: 'highpass', f: 2000, para: 5000, vol: 0.11, atk: 0.7 }); bolhas(8, 1.4, 0.05); },
  }[aqui];

  // chegada no destino: assinatura curta de cada lugar
  const CHEGADA = {
    geleira: () => arpejo([0, 2, 3, 5, 4, 7], 0.13, 0.16, 0.6),
    brasil: () => { [0, 0.16, 0.24, 0.4, 0.56, 0.64].forEach(d => S.tamborim(out, agora(d), 0.09)); S.surdo(out, agora(0.32), 0.35); S.surdo(out, agora(0.96), 0.4); arpejo([2, 3, 5, 4, 7], 0.16, 0.14, 0.5, 0.2); },
    japao: () => { S.taiko(out, agora(), 0.4); S.taiko(out, agora(0.45), 0.3); arpejo([0, 1, 2, 3, 4, 5], 0.09, 0.14, 0.8, 0.5); S.sino(out, agora(1.1), 86, { vol: 0.11, razao: 2.76, indice: 0.8, dur: 2.2 }); },
    italia: () => { for (let i = 0; i < 6; i++) S.pinca(out, agora(i * 0.07), grau(5), { tipo: 'bandolim', vol: 0.2, corta: 0.07 }); arpejo([5, 7, 8, 10], 0.14, 0.14, 0.4, 0.45); S.pandeiro(out, agora(0.9), 0.12); },
    mexico: () => {
      for (const [alto, baixo, a, d] of [[74, 69, 0, 0.1], [78, 74, 0.12, 0.1], [81, 78, 0.24, 0.1], [86, 81, 0.36, 0.55]]) { S.metal(out, agora(a), alto, d, { vol: 0.07 }); S.metal(out, agora(a), baixo, d, { vol: 0.045 }); }
      for (let i = 0; i < 6; i++) S.chocalho(out, agora(0.36 + i * 0.09), 0.07, 0.07);
    },
    aurora: () => { S.colchao(out, agora(), [53, 57, 59, 64], 1.2, { vol: 0.05, atk: 0.6, rel: 1 }); arpejo([0, 2, 3, 5, 7, 8], 0.19, 0.11, 1, 0.3); },
    termas: () => { bolhas(8, 0.7, 0.07); arpejo([0, 2, 4, 3, 5], 0.17, 0.16, 0.7, 0.35); },
  }[aqui];

  return {
    tema: aqui,
    // pescar / colher / pegar: a nota sobe com a pilha nas costas
    fish: n => VOZ(agora(), grau(Math.min(n ?? 0, 12)), vol(0.17), 0.22),
    cookedTake: n => VOZ(agora(), grau(Math.min(n ?? 0, 12) + 2), vol(0.17), 0.25),
    splash: () => {
      const f = rnd(420, 640);
      S.tom(out, agora(), f, 0.11, { vol: vol(0.12), para: f * 0.35 });
      S.chiado(out, agora(0.02), rnd(0.12, 0.2), { f: rnd(1200, 2200), para: 600, q: 1.1, vol: vol(0.09) });
    },
    pick: () => { for (let i = 0; i < 3; i++) S.chiado(out, agora(i * rnd(0.025, 0.045)), 0.06, { f: rnd(2600, 5200), q: 1.6, vol: vol(0.2) }); },
    chop: () => {
      const f = [230, 265, 300][sorteia(3)];
      S.toco(out, agora(), f * 2.2, vol(0.12)); S.tom(out, agora(), f, 0.09, { vol: vol(0.2), para: f * 0.55 });
      S.chiado(out, agora(), 0.07, { f: rnd(1500, 2600), q: 0.9, vol: vol(0.11), atk: 0.001 });
    },
    wood: () => { S.toco(out, agora(), rnd(420, 560), vol(0.1)); estalos(3, 0.2, 2500, 0.05); },
    drop: macio => { const f = rnd(215, 265); S.tom(out, agora(), f, 0.09, { vol: vol(macio ? 0.09 : 0.2), para: f * 0.55 }); S.chiado(out, agora(), 0.05, { type: 'lowpass', f: 900, vol: macio ? 0.04 : 0.1, atk: 0.001 }); },
    tray: macio => { S.toco(out, agora(), rnd(620, 760), vol(macio ? 0.07 : 0.16)); if (!macio) VOZ(agora(0.02), grau(sorteia(3)) - 12, 0.08, 0.2); },
    cook: () => PREPARO(),
    ding: () => PRONTO(),
    // moeda: tilintar de metal + nota da escala subindo no combo
    coin: n => {
      S.sino(out, agora(), [95, 97, 100][sorteia(3)], { vol: vol(0.055), razao: 1.41, indice: 1.6, dur: 0.14 });
      VOZ(agora(0.045), grau(Math.min(n ?? 0, 12) + 3), vol(0.15), 0.3);
    },
    pop: () => { const f = rnd(450, 620); S.tom(out, agora(), f, 0.06, { vol: vol(0.08), para: f * 1.8 }); },
    buy: () => { S.sino(out, agora(), 100, { vol: 0.06, razao: 1.41, indice: 1.6, dur: 0.2 }); arpejo([0, 2, 3, 5, 7], 0.065, 0.14, 0.3, 0.04); },
    level: () => { arpejo([0, 1, 2, 3, 5, 6, 7, 10], 0.075, 0.14, 0.35); S.colchao(out, agora(0.45), [grau(0), grau(2), grau(3)], 0.7, { vol: 0.04, atk: 0.05, rel: 0.6, corte: 2600 }); },
    vip: () => { arpejo([3, 5, 6, 8], 0.11, 0.15, 0.25); arpejo([8, 10], 0.07, 0.08, 0.4, 0.45); },
    expand: () => {
      S.chiado(out, agora(), 1.1, { type: 'lowpass', f: 220, para: 50, vol: 0.5 }); S.tom(out, agora(), 70, 0.9, { type: 'sawtooth', vol: 0.18, para: 32 });
      for (let i = 0; i < 7; i++) S.toco(out, agora(0.1 + i * 0.1 + rnd(0, 0.05)), rnd(500, 900), 0.11);
    },
    gust: () => RAJADA(),
    event: () => arpejo([0, 3, 5, 8], 0.09, 0.14, 0.45),
    rare: () => arpejo([5, 7, 6, 8, 10], 0.09, 0.12, 0.3),
    buzz: () => { VOZ(agora(), grau(1) - 12, 0.14, 0.2); VOZ(agora(0.15), grau(0) - 12, 0.14, 0.35); S.tom(out, agora(), 105, 0.24, { type: 'triangle', vol: 0.09, para: 82 }); },
    arrive: () => CHEGADA(),
  };
}
