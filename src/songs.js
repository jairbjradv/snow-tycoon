// Músicas originais, uma por destino, tocadas passo a passo pelo synth.js.
// Melodia: um texto por compasso, um símbolo por passo: nota ("F#5"), "-" segura a anterior, "." pausa.
// Cada música é um laço de seções; a cada volta o arranjo muda um pouco para não cansar.
import { hz } from './synth.js';

const SEMI = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
export const nota = s => 12 * (Number(s.at(-1)) + 1) + SEMI[s[0]] + (s[1] === '#' ? 1 : 0);

/** compasso em texto -> lista por passo: [midi, duração em passos] ou null */
export function ler(texto) {
  const t = texto.trim().split(/\s+/), out = t.map(() => null);
  t.forEach((s, i) => {
    if (s === '.' || s === '-') return;
    let n = 1; while (t[i + n] === '-') n++;
    out[i] = [nota(s), n];
  });
  return out;
}
const sec = (acordes, melodia) => ({ acordes: acordes.split(' '), melodia: melodia.map(ler) });
/** terça abaixo dentro da escala (segunda voz dos metais) */
function terca(m, escala) {
  let passos = 0;
  while (passos < 2) { m--; if (escala.includes(m % 12)) passos++; }
  return m;
}
const um = (v, lista) => lista.includes(v);

export const MUSICAS = {
  // ---- Vila da Geleira: "Passo de gelo" (o tema original do jogo), caixinha de música + trenó ----
  geleira: {
    passo: 0.3, porCompasso: 8, eco: 0.22, ganho: 1,
    forma: ['A', 'B', 'A'],
    acordes: { D: [50, [62, 66, 69]], Bm: [47, [62, 66, 71]], G: [43, [62, 67, 71]], A: [45, [61, 64, 69]], Em: [40, [59, 64, 67]], 'F#m': [42, [61, 66, 69]] },
    secoes: {
      A: sec('D Bm G A D G Bm A Bm G A D', [
        'D5 . F#5 A5 . F#5 E5 .', 'B4 D5 E5 . F#5 . D5 .', 'G5 . F#5 E5 . D5 B4 .', 'E5 F#5 E5 . A4 - . .',
        'D5 . F#5 A5 . B5 A5 .', 'G5 F#5 E5 . F#5 . D5 .', 'B4 . D5 E5 F#5 . E5 D5', 'E5 . C#5 . D5 - . .',
        'B5 . A5 . F#5 . A5 .', 'G5 - . F#5 E5 - . .', 'A5 . G5 . E5 . G5 .', 'F#5 - . E5 D5 - . .']),
      B: sec('Em A F#m Bm G D Em A', [
        'G5 - . E5 . B4 E5 .', 'C#5 . E5 . A5 - - .', 'F#5 - . C#5 . A4 C#5 .', 'D5 . F#5 . B5 - - .',
        'B5 . A5 G5 - . D5 .', 'F#5 . . A5 - . F#5 D5', 'E5 . G5 . B5 . A5 G5', 'E5 - - . C#5 - . .']),
    },
    toca(S, o) {
      const { k, t, out, raiz, notas, m, dur, secao, volta, i } = o;
      if (m) {
        S.sino(out, t, m, { vol: 0.2, razao: 4, indice: 0.7, dur: 0.9 });
        if (volta % 2 && secao === 'A') S.sino(out, t, m + 12, { vol: 0.05, razao: 4, indice: 0.4, dur: 0.4 });
      }
      if (k === 0 || k === 4) S.tom(out, t, hz(raiz + (k ? 7 : 0)), 0.5, { vol: 0.3 });
      if (k === 0) S.colchao(out, t, notas, dur * 7, { vol: 0.016, atk: 0.5, rel: 0.6 });
      if (um(k, [2, 6])) S.lamina(out, t, notas[1] + 12, { vol: 0.05, dur: 0.2 });
      if (secao === 'B' && k % 2 === 0) S.pinca(out, t, notas[(k / 2) % 3] + 12, { vol: 0.07 });
      if (k % 2 && !(volta % 2 === 0 && i < 4)) S.chocalho(out, t, k % 4 === 3 ? 0.035 : 0.018, 0.07);   // guizos do trenó
    },
  },

  // ---- Brasil: bossa/samba leve em sol, violão, surdo, ganzá, tamborim, agogô e flauta ----
  brasil: {
    passo: 60 / 94 / 4, porCompasso: 16, eco: 0.12, ganho: 0.72,
    forma: ['A', 'A', 'B', 'A'],
    acordes: {
      G: [43, [59, 62, 66, 69]], E7: [40, [56, 62, 66, 71]], Am: [45, [55, 60, 64, 71]], D9: [38, [54, 60, 64, 69]],
      Bm: [47, [57, 62, 66, 69]], C: [48, [59, 64, 67, 71]], Cm6: [48, [57, 63, 67, 72]],
    },
    secoes: {
      A: sec('G E7 Am D9 Bm E7 Am D9', [
        'B4 - . D5 - - A5 - F#5 - - - . . . .', 'G#5 - . F#5 - - D5 - B4 - - - . . . .',
        '. . C5 - E5 - . G5 - - B5 - A5 - - .', 'E5 - - - . . F#5 - A5 - - - . . . .',
        'D5 - . F#5 - - B5 - A5 - - - F#5 - . .', 'G#5 - - - . . E5 - D5 - - - . . . .',
        '. . E5 - G5 - . C5 - - B4 - C5 - - .', 'A4 - - - - - . . . . D5 - E5 - F#5 .']),
      B: sec('C Cm6 Bm E7 Am D9 G D9', [
        'G5 - - - - - E5 - G5 - - B5 - - . .', 'A5 - - - - - G5 - D#5 - - - - - . .',
        'F#5 - - - - - D5 - F#5 - - A5 - - . .', 'G#5 - - - F#5 - - - E5 - - - . . . .',
        'C5 - E5 - A5 - - - G5 - E5 - . . . .', 'F#5 - A5 - C6 - - - B5 - A5 - . . . .',
        'B5 - - - - - - - . . F#5 - A5 - - .', 'E5 - - - . . . . . . . . . . . .']),
    },
    toca(S, o) {
      const { k, t, out, raiz, notas, m, dur, n, secao, volta, parte } = o;
      // flauta na 1ª volta; na 2ª, o primeiro A descansa e o violão agudo faz o último
      if (m && !(volta % 2 && parte === 0)) {
        if (volta % 2 && parte === 3) S.pinca(out, t, m, { vol: 0.24 });
        else S.flauta(out, t, m, dur * n * 0.92, { vol: 0.13, sopro: 0.1 });
      }
      if (k % 4 === 0) S.pinca(out, t, k % 8 ? raiz + 7 : raiz, { tipo: 'baixo', vol: 0.34 });
      if (um(k, [0, 3, 6, 10, 13])) notas.forEach((x, j) => S.pinca(out, t + j * 0.006, x, { vol: k === 0 ? 0.09 : 0.075, corta: k === 6 || k === 13 ? 0.45 : 0.2 }));
      if (um(k, [4, 12])) S.surdo(out, t, 0.3);
      else if (um(k, [0, 8])) S.surdo(out, t, 0.11, true);
      S.chocalho(out, t, k % 4 === 3 ? 0.045 : k % 4 ? 0.016 : 0.026);
      if (secao === 'B' && um(k, [0, 3, 6, 8, 11, 14])) S.agogo(out, t, um(k, [3, 6, 11]), 0.028);
      if (parte === 3 && um(k, [2, 3, 5, 7, 10, 12, 15])) S.tamborim(out, t, 0.04);
    },
  },

  // ---- Japão: escala hirajoshi (A) e yo (B), koto, shakuhachi, taiko e bloco de madeira ----
  japao: {
    passo: 60 / 76 / 2, porCompasso: 8, eco: 0.3, ganho: 0.9,
    forma: ['A', 'B', 'A'],
    acordes: { D: [38, [62, 69, 74]], A: [45, [57, 64, 69]], G: [43, [62, 67, 74]] },
    secoes: {
      A: sec('D D D A D D A D', [
        'D5 . E5 F5 . A5 . .', 'A#5 A5 F5 . E5 - . .', 'D5 . A4 . A#4 . A4 .', 'F4 . E4 . D4 - . .',
        'D5 . F5 A5 . A#5 . D6', 'A#5 . A5 . F5 - . .', 'E5 F5 E5 . A#4 . D5 .', 'D5 - - - . . . .']),
      B: sec('D A G A D G A D', [
        'A4 - - - B4 - D5 -', 'E5 - - - - - . .', 'G5 - - E5 D5 - B4 -', 'A4 - - - - - . .',
        'D5 - E5 - G5 - A5 -', 'B5 - - - A5 - G5 -', 'E5 - - D5 E5 - - -', 'D5 - - - - - . .']),
    },
    toca(S, o) {
      const { k, t, out, raiz, notas, m, dur, n, secao, parte, volta, i } = o;
      if (m && secao === 'A') {
        S.pinca(out, t, m, { tipo: 'koto', vol: 0.36 });
        if (parte === 2 && n > 1) S.flauta(out, t, m - 12, dur * n, { vol: 0.09, sopro: 0.35, atk: 0.12, desliza: 1 });
      }
      if (m && secao === 'B') S.flauta(out, t, volta % 2 ? m - 12 : m, dur * n * 0.95, { vol: 0.13, sopro: 0.3, atk: 0.09, fundo: 16, vib: 4.5, desliza: n > 2 ? 2 : 0.5 });
      if (secao === 'B' && k % 2 === 0) S.pinca(out, t, [raiz + 12, notas[0], notas[1], notas[0]][k / 2], { tipo: 'koto', vol: 0.12 });
      else if (secao === 'A' && um(k, [0, 4])) S.pinca(out, t, k ? raiz + 19 : raiz + 12, { tipo: 'koto', vol: 0.15 });
      if (k === 0) S.colchao(out, t, [raiz + 12, raiz + 19], dur * 7, { vol: 0.02, atk: 1, rel: 0.8, corte: 900 });
      if (k === 0 && i % 2 === 0) S.taiko(out, t, 0.2);
      if (k === 6 && i % 4 === 3) { S.taiko(out, t, 0.11); S.taiko(out, t + dur, 0.15); }
      if (k === 4 && i % 2) S.toco(out, t, 1250, 0.07);
      if (k === 0 && i === 0) S.sino(out, t, 86, { vol: 0.07, razao: 2.76, indice: 0.9, dur: 3.5 });
    },
  },

  // ---- Itália: 6/8 de praça, bandolim com trêmulo, acordeão e pandeiro ----
  italia: {
    passo: 60 / 100 / 3, porCompasso: 6, eco: 0.14, ganho: 1.1,
    forma: ['A', 'B', 'A', 'C'],
    acordes: {
      Am: [45, [57, 60, 64]], Dm: [38, [57, 62, 65]], E7: [40, [56, 62, 64]], C: [48, [55, 60, 64]],
      G7: [43, [55, 59, 65]], F: [41, [57, 60, 65]],
    },
    secoes: {
      A: sec('Am Am Dm E7 Am Dm E7 Am', [
        'A4 . C5 E5 - D5', 'C5 B4 C5 A4 - .', 'D5 . F5 A5 - G5', 'G#5 - F5 E5 - .',
        'E5 . A5 C6 - B5', 'A5 G5 F5 D5 - F5', 'E5 D5 B4 G#4 B4 D5', 'A4 - - . . .']),
      B: sec('C G7 G7 C F C E7 Am', [
        'E5 - G5 C6 - .', 'B5 A5 G5 D5 - .', 'F5 . G5 B5 - A5', 'G5 - - E5 - .',
        'A5 - F5 C5 F5 A5', 'G5 - E5 C5 E5 G5', 'F5 E5 D5 B4 - G#4', 'A4 - - E5 - .']),
      C: sec('Am Dm G7 C F Dm E7 Am', [
        'C5 - - E5 - -', 'D5 - - F5 - -', 'B4 - - D5 - -', 'E5 - - - - .',
        'C5 - - A4 - -', 'F5 - - D5 - -', 'E5 - - G#4 - -', 'A4 - - - - .']),
    },
    toca(S, o) {
      const { k, t, out, raiz, notas, m, dur, n, secao, volta } = o;
      if (m && secao === 'C') S.fole(out, t, m, dur * n * 0.95, { vol: 0.07, atk: 0.08 });
      else if (m) {
        const golpes = n > 1 ? n * 2 : 1;   // nota longa = trêmulo
        for (let g = 0; g < golpes; g++) S.pinca(out, t + g * dur / 2, m, { tipo: 'bandolim', vol: g ? 0.15 : 0.26, corta: n > 1 ? dur * 0.6 : 0 });
        if (volta % 2 && secao === 'B') S.fole(out, t, m - 12, dur * n * 0.9, { vol: 0.035 });
      }
      if (um(k, [0, 3])) S.pinca(out, t, k ? raiz + 7 : raiz, { tipo: 'baixo', vol: 0.38 });
      if (um(k, [1, 2, 4, 5])) for (const x of notas) S.fole(out, t, x, dur * 0.5, { vol: 0.016, atk: 0.012 });
      if (secao !== 'C') {
        if (um(k, [0, 3])) S.pandeiro(out, t, k ? 0.045 : 0.07);
        else if (um(k, [2, 5])) S.pandeiro(out, t, 0.028);
      }
    },
  },

  // ---- México: son com sesquiáltera (6/8 e 3/4 alternados), guitarrón, vihuela, trompetes em terças e marimba ----
  mexico: {
    passo: 60 / 98 / 3, porCompasso: 6, eco: 0.14, ganho: 1,
    forma: ['A', 'A', 'B', 'A'],
    escala: [2, 4, 6, 7, 9, 11, 1],
    acordes: { D: [38, [62, 66, 69]], G: [43, [62, 67, 71]], A7: [45, [61, 64, 67]], Bm: [47, [62, 66, 71]], Em: [40, [59, 64, 67]] },
    secoes: {
      A: sec('D G A7 D Bm Em A7 D', [
        'F#5 - F#5 A5 - .', 'B5 - G5 D5 - .', 'C#5 D5 E5 G5 - E5', 'F#5 - - D5 - .',
        'D5 - F#5 B5 - A5', 'G5 - E5 B4 - E5', 'A5 G5 E5 C#5 - E5', 'D5 - - . . .']),
      B: sec('G D A7 D G D A7 D', [
        'B4 D5 G5 B5 G5 D5', 'A4 D5 F#5 A5 - F#5', 'E5 G5 E5 C#5 - A4', 'D5 F#5 A5 D6 - .',
        'G5 B5 D6 B5 - G5', 'F#5 A5 F#5 D5 - A4', 'C#5 E5 G5 A5 G5 E5', 'D5 - - D5 - .']),
    },
    toca(S, o) {
      const { k, t, out, raiz, notas, m, dur, n, secao, parte, volta, i } = o;
      if (m && secao === 'B') S.lamina(out, t, m, { vol: 0.24, dur: n > 1 ? 0.6 : 0.34 });
      if (m && secao === 'A') {
        if (volta % 2 && parte === 0) S.lamina(out, t, m, { vol: 0.2, dur: 0.5 });
        else {
          S.metal(out, t, m, dur * n * 0.85, { vol: 0.055, detune: -4 });
          S.metal(out, t, terca(m, this.escala), dur * n * 0.85, { vol: 0.038, detune: 5 });
        }
      }
      const tres = i % 2 === 1;   // compasso em 3/4
      const grave = tres ? [2, 4] : [0, 3], rasgueio = tres ? [0, 1, 3, 5] : [1, 2, 4, 5];
      if (grave.includes(k)) S.pinca(out, t, k === grave[0] ? raiz : raiz + 7, { tipo: 'baixo', vol: 0.4 });
      if (rasgueio.includes(k)) {
        const forte = k === rasgueio[0];
        notas.forEach((x, j) => S.pinca(out, t + j * 0.008, x, { tipo: 'vihuela', vol: forte ? 0.085 : 0.05, corta: forte ? 0.22 : 0.12 }));
      }
      if (secao === 'B' && um(k, [0, 2, 4])) S.chocalho(out, t, 0.035, 0.07);
    },
  },

  // ---- Vila da Aurora: lídio em fá, sinos de vidro e colchões longos, sem percussão ----
  aurora: {
    passo: 60 / 66 / 2, porCompasso: 8, eco: 0.45, ganho: 1.1,
    forma: ['A', 'B'],
    acordes: { F: [41, [57, 59, 64, 69]], G: [41, [55, 59, 62, 67]], Em: [40, [55, 59, 62, 66]], Am: [45, [55, 60, 64, 71]] },
    secoes: {
      A: sec('F F G G F F Em Am', [
        'E5 - - - B5 - - -', '. . A5 - - - . .', 'D5 - - - B5 - - -', '. . . . G5 - A5 -',
        'C6 - - - B5 - - -', '. . E5 - - - . .', 'G5 - - - - - D5 -', 'E5 - - - - - - -']),
      B: sec('Am Am G G Em Em F F', [
        'A5 - - - E5 - - -', '. . . . B5 - - -', 'D6 - - - - - C6 -', 'B5 - - - . . . .',
        'G5 - - - A5 - - -', '. . B5 - - - E6 -', 'D6 - - - - - - -', '. . . . . . . .']),
    },
    toca(S, o) {
      const { k, t, out, raiz, notas, m, dur, n, volta, i } = o;
      if (m) {
        if (volta % 2) S.flauta(out, t, m - 12, dur * n, { vol: 0.11, sopro: 0.06, atk: 0.25, fundo: 10, vib: 4 });
        else S.sino(out, t, m, { vol: 0.11, razao: 3.01, indice: 0.8, dur: 1.2 + dur * n });
      }
      if (k === 0 && i % 2 === 0) {
        S.colchao(out, t, notas, dur * 15, { vol: 0.02, atk: 2, rel: 2.5, corte: 1600 });
        S.tom(out, t, hz(raiz), dur * 16, { vol: 0.16, atk: 1.5 });
      }
      if (k % 2 === 1 && (k + i) % 3 === 0) S.sino(out, t, notas[(k + i) % notas.length] + 24, { vol: 0.022, razao: 2, indice: 0.5, dur: 0.9 });
    },
  },

  // ---- Águas Mornas: kalimba e marimba com balanço, escovinha e gotas ----
  termas: {
    passo: 60 / 80 / 2, porCompasso: 8, eco: 0.3, ganho: 1.18, balanco: 0.16,
    forma: ['A', 'B', 'A'],
    acordes: { C: [36, [60, 64, 67, 71]], Am: [45, [60, 64, 67, 69]], F: [41, [60, 64, 65, 69]], G: [43, [59, 62, 64, 67]] },
    secoes: {
      A: sec('C Am F G C Am F C', [
        'E5 . G5 . C6 - A5 .', 'G5 . E5 . C5 - . .', 'A5 . C6 . E5 - G5 .', 'D5 - - . . . . .',
        'E5 G5 . A5 . C6 . .', 'D6 . C6 . A5 - . .', 'G5 . A5 . E5 . D5 .', 'C5 - - - . . . .']),
      B: sec('F G Am C F G C C', [
        'A5 - . G5 . E5 . .', 'G5 - . D5 . . . .', 'C6 - . A5 . G5 . .', 'E5 - - . . . . .',
        'A5 . G5 . A5 . C6 .', 'D6 - - . A5 . . .', 'G5 . E5 . D5 . E5 .', 'C5 - - - . . . .']),
    },
    toca(S, o) {
      const { k, t, out, raiz, notas, m, dur, n, secao, volta, parte, i } = o;
      if (m) {
        if (volta % 2 && secao === 'B') S.flauta(out, t, m, dur * n, { vol: 0.12, sopro: 0.08, atk: 0.08 });
        else S.lamina(out, t, m, { vol: 0.2, parcial: 5.9, dur: 0.7 + n * 0.15 });
      }
      if (um(k, [0, 5])) S.tom(out, t, hz(raiz + (k ? 7 : 0) + 12), 0.6, { vol: k ? 0.17 : 0.27, atk: 0.02 });
      if (um(k, [2, 3, 6, 7])) S.lamina(out, t, notas[[2, 3, 6, 7].indexOf(k)], { vol: 0.06, dur: 0.35 });
      if (k === 0) S.colchao(out, t, notas.slice(0, 3), dur * 7, { vol: 0.016, atk: 0.9, rel: 0.9, corte: 1100 });
      if (um(k, [2, 6])) S.chiado(out, t, 0.18, { f: 4200, q: 0.6, vol: 0.03, atk: 0.05 });   // escovinha
      if (parte !== 1 && i % 2 && k === (i * 3) % 8) S.tom(out, t + dur * 0.4, 700 + (i % 3) * 180, 0.09, { vol: 0.04, para: 1700 });   // gota
    },
  },
};

/** sequenciador: agenda os passos até `ate` (tempo do contexto) */
export function criarMusica(S, out, id) {
  const M = MUSICAS[id] ?? MUSICAS.geleira;
  const saida = S.ac.createGain(); saida.gain.value = M.ganho; saida.connect(out);
  // eco curto e escuro: dá espaço sem custar CPU como uma reverberação por convolução
  const envio = S.ac.createGain(), atraso = S.ac.createDelay(1), retorno = S.ac.createGain(), lp = S.ac.createBiquadFilter();
  envio.gain.value = M.eco; atraso.delayTime.value = Math.min(0.9, M.passo * (M.porCompasso === 16 ? 3 : 1.5)); retorno.gain.value = 0.34; lp.type = 'lowpass'; lp.frequency.value = 2200;
  saida.connect(envio); envio.connect(atraso); atraso.connect(lp); lp.connect(retorno); retorno.connect(atraso); lp.connect(out);

  const compassos = M.forma.flatMap((nome, parte) => M.secoes[nome].melodia.map((mel, i) => ({ secao: nome, parte, mel, acorde: M.secoes[nome].acordes[i], i })));
  const total = compassos.length * M.porCompasso;
  let passo = 0, quando = 0;
  return {
    id: MUSICAS[id] ? id : 'geleira',
    total, segundos: total * M.passo,
    get passo() { return passo; },
    /** recomeça a contar a partir de `t` (1ª vez ou depois de uma pausa) */
    alinhar(t) { if (quando < t) quando = t; },
    agendar(ate) {
      while (quando < ate) {
        const p = passo % total, c = compassos[Math.floor(p / M.porCompasso)], k = p % M.porCompasso;
        const [raiz, notas] = M.acordes[c.acorde], ev = c.mel[k];
        const t = quando + (M.balanco && k % 2 ? M.passo * M.balanco : 0);
        M.toca(S, { k, t, out: saida, raiz, notas, m: ev?.[0], n: ev?.[1] ?? 0, dur: M.passo, secao: c.secao, parte: c.parte, i: c.i, volta: Math.floor(passo / total) });
        passo++; quando += M.passo;
      }
    },
  };
}
