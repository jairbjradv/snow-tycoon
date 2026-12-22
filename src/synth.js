// Instrumentos 100% por código (WebAudio), sem arquivos. Serve para AudioContext e OfflineAudioContext.
// Toda voz recebe a saída (`out`) e o instante (`t`, no relógio do contexto).
export const hz = m => 440 * 2 ** ((m - 69) / 12);

export function criarSynth(ac) {
  const ruido = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
  const r = ruido.getChannelData(0);
  for (let i = 0; i < r.length; i++) r[i] = Math.random() * 2 - 1;
  const cordas = new Map();

  const ganho = (out, v = 1) => { const g = ac.createGain(); g.gain.value = v; g.connect(out); return g; };
  const osc = (type, f, t, fim, out, detune = 0) => {
    const o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); o.detune.value = detune;
    o.connect(out); o.start(t); o.stop(fim); return o;
  };
  const filtro = (type, f, q, out) => { const n = ac.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; n.connect(out); return n; };
  // ataque curto e queda exponencial (percutidos)
  const batida = (out, t, vol, atk, dur) => {
    const g = ganho(out, 0); g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + atk); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    return g;
  };
  // ataque, sustentação e soltura (sopros e fole)
  const sustentado = (out, t, vol, atk, dur, rel) => {
    const g = ganho(out, 0), fim = t + Math.max(dur, atk + 0.02);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + atk);
    g.gain.setValueAtTime(vol, fim); g.gain.linearRampToValueAtTime(0.0001, fim + rel);
    return g;
  };

  function tom(out, t, f, dur, { type = 'sine', vol = 0.2, para = 0, atk = 0.006, detune = 0 } = {}) {
    const o = osc(type, f, t, t + dur + 0.03, batida(out, t, vol, atk, dur), detune);
    if (para) o.frequency.exponentialRampToValueAtTime(para, t + dur);
  }
  function chiado(out, t, dur, { type = 'bandpass', f = 2000, para = 0, q = 1, vol = 0.2, atk = 0.006 } = {}) {
    const s = ac.createBufferSource(), fl = filtro(type, f, q, batida(out, t, vol, atk, dur));
    s.buffer = ruido; s.loop = true; fl.frequency.setValueAtTime(f, t);
    if (para) fl.frequency.exponentialRampToValueAtTime(para, t + dur);
    s.connect(fl); s.start(t, Math.random() * 0.9); s.stop(t + dur + 0.03);
  }

  // ---- cordas dedilhadas (Karplus-Strong), geradas uma vez por nota e guardadas ----
  const TIPOS = {
    violao: { t60: 1.4, brilho: 0.45, pos: 0.18, dur: 1.1 },
    koto: { t60: 2.0, brilho: 0.85, pos: 0.09, dur: 1.6 },
    bandolim: { t60: 0.7, brilho: 0.8, pos: 0.12, dur: 0.55 },
    vihuela: { t60: 0.6, brilho: 0.6, pos: 0.2, dur: 0.45 },
    baixo: { t60: 1.3, brilho: 0.25, pos: 0.3, dur: 0.9 },
  };
  function corda(tipo, midi) {
    const chave = tipo + midi;
    if (cordas.has(chave)) return cordas.get(chave);
    const P = TIPOS[tipo], sr = ac.sampleRate, f = hz(midi), N = Math.max(2, Math.floor(sr / f - 0.5));
    const b = ac.createBuffer(1, Math.ceil(sr * P.dur), sr), y = b.getChannelData(0);
    const exc = new Float32Array(N); let lp = 0;
    for (let i = 0; i < N; i++) { lp += P.brilho * (Math.random() * 2 - 1 - lp); exc[i] = lp; }
    const p = Math.max(1, Math.round(N * P.pos));
    let media = 0;
    for (let i = 0; i < N; i++) { y[i] = exc[i] - exc[(i + N - p) % N]; media += y[i] / N; }
    let pico = 0;
    for (let i = 0; i < N; i++) { y[i] -= media; pico = Math.max(pico, Math.abs(y[i])); }
    for (let i = 0; i < N; i++) y[i] /= pico || 1;
    const perda = 10 ** (-3 / (f * P.t60));
    y[N] = perda * y[0];
    for (let i = N + 1; i < y.length; i++) y[i] = perda * 0.5 * (y[i - N] + y[i - N - 1]);
    const queda = Math.floor(sr * 0.05);
    for (let i = 0; i < queda; i++) y[y.length - 1 - i] *= i / queda;
    const item = { b, rate: f * (N + 0.5) / sr };   // afina pelo período inteiro da linha de atraso
    cordas.set(chave, item);
    return item;
  }
  function pinca(out, t, midi, { tipo = 'violao', vol = 0.3, detune = 0, corta = 0 } = {}) {
    const { b, rate } = corda(tipo, midi), s = ac.createBufferSource(), g = ganho(out, vol);
    s.buffer = b; s.playbackRate.value = rate; s.detune.value = detune; s.connect(g); s.start(t);
    if (corta) { g.gain.setValueAtTime(vol, t + corta); g.gain.linearRampToValueAtTime(0, t + corta + 0.03); s.stop(t + corta + 0.05); }
  }

  // sino por FM: razão inteira = caixinha de música; fracionária = metal ou vidro
  function sino(out, t, midi, { vol = 0.2, razao = 3.5, indice = 1.2, dur = 1, detune = 0 } = {}) {
    const f = hz(midi), g = batida(out, t, vol, 0.004, dur), fim = t + dur + 0.05;
    const c = osc('sine', f, t, fim, g, detune), mg = ac.createGain();
    mg.gain.setValueAtTime(f * indice, t); mg.gain.exponentialRampToValueAtTime(f * 0.02, t + dur * 0.6); mg.connect(c.frequency);
    osc('sine', f * razao, t, fim, mg, detune);
  }
  // lâminas: marimba (parcial 4x) e kalimba (parcial 5,9x)
  function lamina(out, t, midi, { vol = 0.25, parcial = 4, dur = 0.5, detune = 0 } = {}) {
    const f = hz(midi);
    tom(out, t, f, dur, { vol, atk: 0.004, detune });
    if (f * parcial < 12000) tom(out, t, f * parcial, dur * 0.18, { vol: vol * 0.22, atk: 0.002, detune });
  }
  // flauta / shakuhachi: seno com sopro e vibrato atrasado; `desliza` = semitons abaixo no ataque
  function flauta(out, t, midi, dur, { vol = 0.2, sopro = 0.12, vib = 5, fundo = 7, desliza = 0, atk = 0.04 } = {}) {
    const f = hz(midi), rel = 0.12, fim = t + Math.max(dur, atk + 0.02) + rel + 0.05, g = sustentado(out, t, vol, atk, dur, rel);
    const o1 = osc('sine', f, t, fim, g), o2 = osc('triangle', f * 2, t, fim, ganho(g, 0.18));
    if (desliza) for (const [o, m] of [[o1, 1], [o2, 2]]) { o.frequency.setValueAtTime(f * m * 2 ** (-desliza / 12), t); o.frequency.exponentialRampToValueAtTime(f * m, t + 0.14); }
    if (dur > 0.3) {
      const lg = ac.createGain(); lg.gain.setValueAtTime(0, t + 0.18); lg.gain.linearRampToValueAtTime(fundo, t + Math.min(dur, 0.6));
      osc('sine', vib, t, fim, lg); lg.connect(o1.detune); lg.connect(o2.detune);
    }
    if (sopro) chiado(out, t, Math.min(dur, 0.5) + rel, { f: f * 2, q: 1.5, vol: vol * sopro, atk: 0.03 });
  }
  // metais: serra com filtro que abre no ataque
  function metal(out, t, midi, dur, { vol = 0.1, detune = 0 } = {}) {
    const f = hz(midi), rel = 0.07, fim = t + Math.max(dur, 0.06) + rel + 0.05;
    const lp = filtro('lowpass', 700, 1.2, sustentado(out, t, vol, 0.035, dur, rel));
    lp.frequency.setValueAtTime(700, t); lp.frequency.linearRampToValueAtTime(3200, t + 0.05); lp.frequency.linearRampToValueAtTime(1900, t + Math.max(0.1, dur));
    const o = osc('sawtooth', f, t, fim, lp, detune);
    o.frequency.setValueAtTime(f * 0.97, t); o.frequency.linearRampToValueAtTime(f, t + 0.04);
  }
  // acordeão: duas palhetas levemente desafinadas. A onda já vem "filtrada" (harmônicos altos fracos):
  // um filtro por nota pesava dez vezes mais
  const harm = Float32Array.from({ length: 14 }, (_, n) => (n ? (n % 2 ? 1.5 : 1) / n / (1 + (n / 7) ** 2) : 0));
  const palheta = ac.createPeriodicWave(new Float32Array(harm.length), harm);
  function fole(out, t, midi, dur, { vol = 0.06, atk = 0.03 } = {}) {
    const f = hz(midi), rel = 0.06, fim = t + Math.max(dur, atk + 0.02) + rel + 0.05, g = sustentado(out, t, vol, atk, dur, rel);
    for (const d of [-7, 7]) { const o = ac.createOscillator(); o.setPeriodicWave(palheta); o.frequency.value = f; o.detune.value = d; o.connect(g); o.start(t); o.stop(fim); }
  }
  // colchão de acorde, entra e sai devagar
  function colchao(out, t, midis, dur, { vol = 0.04, atk = 0.8, rel = 1.2, corte = 1400 } = {}) {
    const lp = filtro('lowpass', corte, 0.4, sustentado(out, t, vol, atk, dur, rel)), fim = t + Math.max(dur, atk + 0.02) + rel + 0.05;
    for (const m of midis) { osc('triangle', hz(m), t, fim, lp, -6); osc('triangle', hz(m), t, fim, lp, 6); }
  }

  // ---- percussão ----
  const surdo = (out, t, vol = 0.5, curto = false) => tom(out, t, curto ? 95 : 82, curto ? 0.1 : 0.34, { vol, para: curto ? 70 : 52, atk: 0.004 });
  const taiko = (out, t, vol = 0.45) => { tom(out, t, 120, 0.55, { vol, para: 48, atk: 0.003 }); chiado(out, t, 0.12, { type: 'lowpass', f: 700, vol: vol * 0.5, atk: 0.002 }); };
  const chocalho = (out, t, vol = 0.06, dur = 0.05) => chiado(out, t, dur, { type: 'highpass', f: 6500, q: 0.7, vol, atk: 0.008 });
  const pandeiro = (out, t, vol = 0.1) => { chiado(out, t, 0.11, { type: 'bandpass', f: 8500, q: 1.4, vol, atk: 0.003 }); tom(out, t, 5300, 0.08, { type: 'square', vol: vol * 0.08 }); };
  const tamborim = (out, t, vol = 0.1) => { chiado(out, t, 0.05, { f: 3200, q: 2, vol, atk: 0.002 }); tom(out, t, 850, 0.04, { vol: vol * 0.6, para: 700 }); };
  const agogo = (out, t, agudo, vol = 0.07) => { const f = agudo ? 1180 : 790; for (const [m, v] of [[1, 1], [2.76, 0.35]]) tom(out, t, f * m, 0.16, { vol: vol * v, atk: 0.002 }); };
  const toco = (out, t, f = 1500, vol = 0.15) => { tom(out, t, f, 0.06, { vol, atk: 0.001, para: f * 0.92 }); tom(out, t, f * 2.4, 0.02, { vol: vol * 0.4, atk: 0.001 }); };

  return { ac, tom, chiado, pinca, sino, lamina, flauta, metal, fole, colchao, surdo, taiko, chocalho, pandeiro, tamborim, agogo, toco, corda };
}
