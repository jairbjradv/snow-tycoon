import { config } from './config.js';
import { village, preview } from './village.js';
import { criarSynth } from './synth.js';
import { criarMusica } from './songs.js';
import { criarEfeitos } from './sfx.js';

// Som 100% gerado por código (WebAudio) + vibração, com música e efeitos próprios de cada destino:
// synth.js = instrumentos, songs.js = músicas, sfx.js = efeitos. O AudioContext só nasce no 1º toque ou tecla.
// Trocar de destino recarrega a página, então o destino é fixo aqui; a música e os efeitos trocam junto.
// Mudo e música persistem em localStorage[config.audio.muteKey]. Debug: window.__audioDebug.
const A = config.audio, F = config.feel;
const INTERVALO = { cook: 0.25, drop: 0.07, tray: 0.07, pick: 0.09 };   // s: sons que ajudantes disparam em rajada
let ac = null, synth = null, master = null, musicBus = null, sfxBus = null, musica = null, efeitos = null;
let muted = false, musicOn = A.musicDefault, ouvido = null, comboN = 0, comboAt = -9, comboVib = 0, tNow = 0;
const lastAt = {};
let btnMute = null, btnMusic = null;
const dbg = window.__audioDebug = { counts: {}, vib: 0, lastVib: null, get ctxState() { return ac ? ac.state : 'none'; }, get muted() { return muted; }, get musicOn() { return musicOn; }, get masterGain() { return master ? master.gain.value : null; }, get destino() { return musica?.id ?? null; } };

try { const s = JSON.parse(localStorage.getItem(A.muteKey) || '{}'); if (typeof s.muted === 'boolean') muted = s.muted; if (typeof s.music === 'boolean') musicOn = s.music; if (typeof s.destino === 'string') ouvido = s.destino; } catch (e) { /* sem pref salva */ }
const persist = () => { try { localStorage.setItem(A.muteKey, JSON.stringify({ muted, music: musicOn, destino: ouvido ?? undefined })); } catch (e) { /* storage cheio/bloqueado */ } };

export const isMuted = () => muted;
export function setMuted(v) { muted = !!v; applyGain(); persist(); drawButtons(); }
export function setMusic(v) { musicOn = !!v; applyGain(); persist(); drawButtons(); }

const volMusica = () => (musicOn ? A.music * 0.65 : 0);
function applyGain() {
  if (!master) return;
  master.gain.setTargetAtTime(muted ? 0 : A.master, ac.currentTime, 0.02);
  musicBus.gain.setTargetAtTime(volMusica(), ac.currentTime, 0.02);
}

// música: agenda as notas um pouco à frente (lookahead), sem depender do quadro do jogo
function tocarMusica() {
  if (!musicOn || muted || document.hidden || ac.state !== 'running') return;
  musica.alinhar(ac.currentTime + 0.08);   // depois de uma pausa continua de onde parou
  musica.agendar(ac.currentTime + A.lookahead);
  dbg.counts.music = musica.passo;
}

function ensure() {
  if (!ac) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ac = new AC();
    master = ac.createGain(); master.gain.value = muted ? 0 : A.master; master.connect(ac.destination);
    musicBus = ac.createGain(); musicBus.gain.value = volMusica(); musicBus.connect(master);
    sfxBus = ac.createGain(); sfxBus.connect(master);
    synth = criarSynth(ac);
    musica = criarMusica(synth, musicBus, village.id);
    efeitos = criarEfeitos(synth, sfxBus, village.id);
    setInterval(tocarMusica, 200);
    // chegou de viagem (ou abriu uma prévia): a assinatura do destino toca antes da música
    if (!muted && (preview || (ouvido && ouvido !== village.id))) { dbg.counts.arrive = 1; efeitos.arrive(); musica.alinhar(ac.currentTime + 2.2); }
    if (!preview) { ouvido = village.id; persist(); }
  }
  if (ac.state !== 'running' && !document.hidden) ac.resume()?.catch(() => {});   // inclui o 'interrupted' do iOS
  return ac;
}

function play(name, arg) {
  dbg.counts[name] = (dbg.counts[name] || 0) + 1;
  if (!ac || muted) return;
  if (tNow - (lastAt[name] ?? -9) < (INTERVALO[name] ?? A.minGap)) return;
  lastAt[name] = tNow;
  efeitos[name](arg);
}

export function vibrate(p) {
  if (!F.vibrate || muted || !navigator.vibrate) return;
  if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;   // o navegador bloqueia antes do 1º toque
  dbg.vib++; dbg.lastVib = p;
  navigator.vibrate(p);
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
  // no iPhone só touchend/click/keydown liberam o áudio; os outros cobrem mouse e navegadores antigos
  for (const ev of ['pointerdown', 'pointerup', 'touchend', 'mousedown', 'click', 'keydown']) window.addEventListener(ev, ensure, { passive: true, capture: true });
  const volta = () => { if (ac && !document.hidden) ac.resume()?.catch(() => {}); };
  document.addEventListener('visibilitychange', () => { if (!ac) return; if (document.hidden) ac.suspend(); else volta(); });
  window.addEventListener('pageshow', volta);
  window.addEventListener('pagehide', () => ac?.suspend());

  const root = document.getElementById('hud');
  btnMute = makeBtn(10, 'Som', () => setMuted(!muted));
  btnMusic = makeBtn(62, 'Música', () => setMusic(!musicOn));
  root.append(btnMute, btnMusic); drawButtons();

  st.on('tankPick', () => play('splash'));                       // pescar
  st.on('fishTaken', e => play('fish', e.count));
  st.on('cropPick', () => play('pick'));                         // colher
  st.on('cropTaken', e => play('fish', e.count));
  st.on('cropDelivered', e => play('drop', e.helper));
  st.on('woodTaken', () => play('chop'));                        // lenha
  st.on('woodDelivered', () => play('wood'));
  st.on('rawDelivered', e => play('drop', e.helper || e.belt));
  st.on('cookStart', () => play('cook'));                        // assar / cortar
  st.on('cooked', () => play('ding'));
  st.on('cookedTaken', e => play('cookedTake', e.count));
  st.on('trayDelivered', e => play('tray', e.belt));
  st.on('sale', e => { if (e.vip) { play('vip'); vibrate(F.vibMs.vip); } else play('pop'); });
  st.on('moneyCollected', ({ auto }) => {
    if (auto) return play('coin', 0);   // caixa registradora: só o tilintar, sem combo nem vibração
    comboN = tNow - comboAt < A.comboWindow ? comboN + 1 : 0; comboAt = tNow;
    play('coin', Math.min(comboN, A.comboMax));
    if (comboN >= 3 && ++comboVib % F.comboVibEvery === 0) vibrate(F.vibMs.combo);
  });
  st.on('padBought', e => {
    play('buy'); vibrate(F.vibMs.buy);
    if (e.id === 'fila') play('expand');
  });
  st.on('levelUp', () => { play('level'); vibrate(F.vibMs.level); });
  st.on('countryPaid', ({ id }) => { if (ac && !muted) criarEfeitos(synth, sfxBus, id).arrive(); });   // amostra do país comprado
  st.on('tankEmpty', () => play('buzz'));
  st.on('customerLost', () => play('buzz'));
  st.on('trayEmpty', () => play('buzz'));
  st.on('missionStart', () => play('ding'));
  st.on('missionEnd', e => play(e.ok ? 'level' : 'buzz'));
  st.on('eventStart', e => { play(e.type === 'nevasca' ? 'gust' : 'event'); vibrate(F.vibMs.level); });
  st.on('rareArrived', () => play('rare'));
  st.on('goldenSpawn', () => play('rare'));                       // peixe dourado
  st.on('goldenSold', () => { play('vip'); vibrate(F.vibMs.vip); });
  st.on('albumNew', () => play('level'));
}

export function update(dt) {
  tNow += dt;
}
