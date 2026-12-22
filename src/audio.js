import { config } from './config.js';

// Sons 100% procedurais (WebAudio) + vibração. O AudioContext só nasce no 1º toque/clique/tecla.
// Mudo e música persistem em localStorage[config.audio.muteKey]. Debug: window.__audioDebug.
const A = config.audio, F = config.feel;
let ac = null, master = null, musicBus = null, noiseBuf = null;
let muted = false, musicOn = A.musicDefault, musicT = 0,comboN = 0, comboAt = -9, comboVib = 0, tNow = 0;
const lastAt = {};
let btnMute = null, btnMusic = null;
const dbg = window.__audioDebug = { counts: {}, vib: 0, lastVib: null, get ctxState() { return ac ? ac.state : 'none'; }, get muted() { return muted; }, get musicOn() { return musicOn; }, get masterGain() { return master ? master.gain.value : null; } };

try { const s = JSON.parse(localStorage.getItem(A.muteKey) || '{}'); if (typeof s.muted === 'boolean') muted = s.muted; if (typeof s.music === 'boolean') musicOn = s.music; } catch (e) { /* sem pref salva */ }
const persist = () => { try { localStorage.setItem(A.muteKey, JSON.stringify({ muted, music: musicOn })); } catch (e) { /* storage cheio/bloqueado */ } };

export const isMuted = () => muted;
export function setMuted(v) { muted = !!v; applyGain(); persist(); drawButtons(); }
export function setMusic(v) { musicOn = !!v; applyGain(); persist(); drawButtons(); }

function applyGain() {
  if (!master) return;
  master.gain.setTargetAtTime(muted ? 0 : A.master, ac.currentTime, 0.02);
  musicBus.gain.setTargetAtTime(musicOn ? A.music * 0.35 : 0, ac.currentTime, 0.02);
}

function ensure() {
  if (!ac) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ac = new AC();
    master = ac.createGain(); master.connect(ac.destination);
    musicBus = ac.createGain(); musicBus.gain.value = A.music * 0.35; musicBus.connect(master);
    noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    applyGain();
  }
  if (ac.state !== 'running' && !document.hidden) ac.resume();   // inclui o 'interrupted' do iOS
  return ac;
}

// ---- primitivas ----
function tone(f, d, { type = 'sine', vol = 0.25, to = 0, at = 0, bus = master } = {}) {
  if (!ac) return;
  const t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + d);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
  o.connect(g); g.connect(bus); o.start(t); o.stop(t + d + 0.03);
}
function noise(d, { freq = 2000, to = 0, q = 1, type = 'bandpass', vol = 0.2, at = 0 } = {}) {
  if (!ac) return;
  const t = ac.currentTime + at, s = ac.createBufferSource(), fl = ac.createBiquadFilter(), g = ac.createGain();
  s.buffer = noiseBuf; fl.type = type; fl.Q.value = q; fl.frequency.setValueAtTime(freq, t);
  if (to) fl.frequency.exponentialRampToValueAtTime(to, t + d);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
  s.connect(fl); fl.connect(g); g.connect(master); s.start(t, Math.random() * 0.5); s.stop(t + d + 0.03);
}
const N = s => 2 ** (s / 12);          // semitons
const C5 = 523.25;

// ---- sons nomeados (cada um contabiliza em __audioDebug.counts) ----
const SND = {
  fish: n => tone(440 * N(Math.min(n, 20) * 0.9), 0.07, { type: 'triangle', vol: 0.22 }),            // pega peixe: pitch sobe com a pilha
  cookedTake: n => tone(660 * N(Math.min(n, 20) * 0.9), 0.08, { type: 'triangle', vol: 0.22 }),
  drop: soft => tone(240, 0.09, { vol: soft ? 0.12 : 0.26, to: 130 }),                                // soltar peixe (cru na mesa)
  tray: soft => { tone(320, 0.08, { type: 'triangle', vol: soft ? 0.1 : 0.24, to: 180 }); },
  sizzle: () => noise(0.55, { freq: 6000, to: 3500, q: 0.6, vol: 0.07 }),
  ding: () => { tone(1568, 0.4, { vol: 0.22 }); tone(2093, 0.3, { vol: 0.1, at: 0.05 }); },
  coin: n => { const f = 880 * N(Math.min(n, A.comboMax) * 2); tone(f, 0.09, { type: 'square', vol: 0.1 }); tone(f * 1.5, 0.16, { type: 'sine', vol: 0.18, at: 0.06 }); },
  pop: () => tone(520, 0.06, { vol: 0.08, to: 900 }),
  buy: () => [0, 4, 7, 12, 16].forEach((s, i) => tone(C5 * N(s), 0.28, { type: 'triangle', vol: 0.2, at: i * 0.06 })),
  vip: () => [[392, 0], [523, 0.11], [659, 0.22], [784, 0.33]].forEach(([f, a], i) => { tone(f, i === 3 ? 0.5 : 0.14, { type: 'square', vol: 0.12, at: a }); tone(f * 2, i === 3 ? 0.5 : 0.14, { vol: 0.1, at: a }); }),
  level: () => [0, 4, 7, 12, 16, 19, 24].forEach((s, i) => tone(C5 * N(s), 0.22, { type: 'triangle', vol: 0.2, at: i * 0.07 })),
  expand: () => {
    noise(1.1, { type: 'lowpass', freq: 220, to: 50, vol: 0.7 }); tone(70, 0.9, { type: 'sawtooth', vol: 0.3, to: 32 });
    for (let i = 0; i < 7; i++) noise(0.09, { type: 'highpass', freq: 3500 + Math.random() * 3000, vol: 0.14, at: 0.1 + i * 0.09 + Math.random() * 0.05 });
  },
  gust: () => { noise(1.6, { type: 'bandpass', freq: 500, to: 1400, q: 0.8, vol: 0.22 }); [7, 4, 0].forEach((s, i) => tone(C5 * N(s), 0.3, { vol: 0.12, at: 0.2 + i * 0.14 })); },
  event: () => [0, 7, 12, 19].forEach((s, i) => tone(C5 * N(s), 0.35, { type: 'triangle', vol: 0.18, at: i * 0.09 })),
  rare: () => [12, 16, 14, 19, 24].forEach((s, i) => tone(C5 * N(s), 0.2, { vol: 0.14, at: i * 0.08 })),
  buzz: () => { tone(110, 0.22, { type: 'square', vol: 0.09 }); tone(117, 0.22, { type: 'sawtooth', vol: 0.06 }); },
};
function play(name, arg) {
  dbg.counts[name] = (dbg.counts[name] || 0) + 1;
  if (!ac || muted) return;
  if (tNow - (lastAt[name] ?? -9) < A.minGap) return;
  lastAt[name] = tNow;
  SND[name](arg);
}

export function vibrate(p) {
  if (!F.vibrate || muted || !navigator.vibrate) return;
  if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;   // o navegador bloqueia antes do 1º toque
  dbg.vib++; dbg.lastVib = p;
  navigator.vibrate(p);
}

// ---- música: tema próprio "Passo de gelo", 12 compassos em ré maior, caixinha de música + baixo gingado ----
// cada compasso = 8 colcheias (nota MIDI; 0 = pausa) e a fundamental do baixo
const SONG = [
  [[74, 0, 78, 81, 0, 78, 76, 0], 50], [[71, 74, 76, 0, 78, 0, 74, 0], 47], [[79, 0, 78, 76, 0, 74, 71, 0], 43], [[76, 78, 76, 0, 69, 0, 0, 0], 45],
  [[74, 0, 78, 81, 0, 83, 81, 0], 50], [[79, 78, 76, 0, 78, 0, 74, 0], 43], [[71, 0, 74, 76, 78, 0, 76, 74], 47], [[76, 0, 73, 0, 74, 0, 0, 0], 45],
  [[83, 0, 81, 0, 78, 0, 81, 0], 47], [[79, 0, 0, 78, 76, 0, 0, 0], 43], [[81, 0, 79, 0, 76, 0, 79, 0], 45], [[78, 0, 0, 76, 74, 0, 0, 0], 50],
];
const hz = midi => 440 * N(midi - 69);
let step = 0;
function musicTick() {
  if (!ac || muted || !musicOn || ac.state !== 'running') return;
  const eighth = 30 / A.tempo, now = ac.currentTime;
  if (musicT < now) musicT = now + 0.08;   // primeira vez ou depois de pausa
  while (musicT < now + A.lookahead) {
    const [notes, root] = SONG[Math.floor(step / 8) % SONG.length], k = step % 8, at = musicT - now;
    if (notes[k]) {
      tone(hz(notes[k]), 0.55, { type: 'triangle', vol: 0.34, at, bus: musicBus });
      tone(hz(notes[k] + 12), 0.22, { vol: 0.09, at, bus: musicBus });
    }
    if (k === 0 || k === 4) tone(hz(root + (k ? 7 : 0)), 0.5, { vol: 0.55, at, bus: musicBus });
    if (k === 2 || k === 6) tone(hz(root + 16), 0.16, { vol: 0.14, at, bus: musicBus });
    if (k === 0) dbg.counts.music = (dbg.counts.music || 0) + 1;
    step++; musicT += eighth;
  }
}

// ---- botões (DOM/SVG, ≥44px) ----
const SVG_SPK = '<svg viewBox="0 0 24 24" width="26" height="26" fill="#fff"><path d="M3 9v6h4l5 4V5L7 9H3z"/>', SVG_X = '<path d="M16 9l6 6m0-6l-6 6" stroke="#ff7a6a" stroke-width="2.4" stroke-linecap="round" fill="none"/>', SVG_WAVE = '<path d="M15.5 8.5a5 5 0 010 7M18 6a8.5 8.5 0 010 12" stroke="#fff" stroke-width="2" stroke-linecap="round" fill="none"/>';
const SVG_NOTE = '<svg viewBox="0 0 24 24" width="26" height="26"><path d="M9 18V6l10-2v12" stroke="#fff" stroke-width="2.2" fill="none" stroke-linejoin="round"/><circle cx="7" cy="18" r="3" fill="#fff"/><circle cx="17" cy="16" r="3" fill="#fff"/>';
function drawButtons() {
  if (!btnMute) return;
  btnMute.innerHTML = SVG_SPK + (muted ? SVG_X : SVG_WAVE) + '</svg>';
  btnMusic.innerHTML = SVG_NOTE + (musicOn && !muted ? '' : SVG_X.replace('M16 9l6 6m0-6l-6 6', 'M3 21L21 3')) + '</svg>';
  btnMute.setAttribute('aria-pressed', muted); btnMusic.setAttribute('aria-pressed', !musicOn);
  btnMute.style.opacity = muted ? '0.75' : '1'; btnMusic.style.opacity = musicOn && !muted ? '1' : '0.75';
}
function makeBtn(left, label, fn) {
  const b = document.createElement('button');
  b.style.cssText = `position:absolute;top:calc(env(safe-area-inset-top) + 10px);left:calc(env(safe-area-inset-left) + ${left}px);width:46px;height:46px;border-radius:50%;border:2px solid rgba(255,255,255,.7);background:rgba(20,40,60,.55);display:flex;align-items:center;justify-content:center;padding:0;pointer-events:auto;cursor:pointer;`;
  b.setAttribute('aria-label', label);
  b.addEventListener('pointerdown', e => e.stopPropagation());   // não inicia o joystick
  b.addEventListener('click', fn);
  return b;
}

export function init(ctx) {
  const st = ctx.state;
  const unlock = () => ensure();
  for (const ev of ['pointerdown', 'touchstart', 'mousedown', 'keydown']) window.addEventListener(ev, unlock, { passive: true });
  document.addEventListener('visibilitychange', () => { if (!ac) return; if (document.hidden) ac.suspend(); else if (!muted) ac.resume(); });
  window.addEventListener('pagehide', () => ac?.suspend());

  const root = document.getElementById('hud');
  btnMute = makeBtn(10, 'Som', () => setMuted(!muted));
  btnMusic = makeBtn(62, 'Música', () => setMusic(!musicOn));
  root.append(btnMute, btnMusic); drawButtons();

  st.on('fishTaken', e => play('fish', e.count));
  st.on('cookedTaken', e => play('cookedTake', e.count));
  st.on('rawDelivered', e => play('drop', e.helper || e.belt));
  st.on('trayDelivered', e => play('tray', e.belt));
  st.on('cookStart', () => play('sizzle'));
  st.on('cooked', () => play('ding'));
  st.on('moneyCollected', ({ auto }) => {
    if (auto) return play('coin', 0);   // caixa registradora: só o tilintar, sem combo nem vibração
    comboN = tNow - comboAt < A.comboWindow ? comboN + 1 : 0; comboAt = tNow;
    play('coin', comboN);
    if (comboN >= 3 && ++comboVib % F.comboVibEvery === 0) vibrate(F.vibMs.combo);
  });
  st.on('sale', e => { if (e.vip) { play('vip'); vibrate(F.vibMs.vip); } else play('pop'); });
  st.on('padBought', e => {
    play('buy'); vibrate(F.vibMs.buy);
    if (e.id === 'fila') play('expand');
  });
  st.on('levelUp', () => { play('level'); vibrate(F.vibMs.level); });
  st.on('tankEmpty', () => play('buzz'));
  st.on('woodTaken', e => play('fish', e.count));
  st.on('woodDelivered', () => play('drop'));
  st.on('cropTaken', e => play('fish', e.count));
  st.on('cropDelivered', e => play('drop', e.helper));
  st.on('customerLost', () => play('buzz'));
  st.on('missionStart', () => play('ding'));
  st.on('missionEnd', e => play(e.ok ? 'level' : 'buzz'));
  st.on('trayEmpty', () => play('buzz'));
  st.on('eventStart', e => { play(e.type === 'nevasca' ? 'gust' : 'event'); vibrate(F.vibMs.level); });
  st.on('rareArrived', () => play('rare'));
  st.on('albumNew', () => play('level'));
}

export function update(dt) {
  tNow += dt;
  musicTick();
}
