// Página sons.html: ouvir a música e os efeitos de cada destino. Não lê nem grava o save.
import { criarSynth } from './src/synth.js';
import { criarMusica } from './src/songs.js';
import { criarEfeitos } from './src/sfx.js';

const DESTINOS = { geleira: 'Geleira', brasil: 'Brasil', japao: 'Japão', italia: 'Itália', mexico: 'México', aurora: 'Aurora', termas: 'Águas Mornas' };
const EFEITOS = { arrive: 'Chegada (viagem)', splash: 'Pescar', fish: 'Pegar', pick: 'Colher', chop: 'Cortar lenha', wood: 'Pôr lenha', drop: 'Soltar', cook: 'Assar / preparar', ding: 'Pronto', cookedTake: 'Pegar comida', tray: 'Na bandeja', pop: 'Venda', vip: 'Venda VIP', coin: 'Moeda (toque várias vezes)', buy: 'Comprar', level: 'Subir de nível', expand: 'Expandir', gust: 'Rajada', event: 'Evento', rare: 'Cliente raro', buzz: 'Falta / perdeu' };

let ac, synth, master, saidaMusica, saidaEfeitos, musica, efeitos, destino = 'geleira', tocando = false, moedas = 0, ultima = 0;
function ligar() {
  if (!ac) {
    ac = new (window.AudioContext || window.webkitAudioContext)();
    master = ac.createGain(); master.gain.value = 0.6; master.connect(ac.destination);
    saidaEfeitos = ac.createGain(); saidaEfeitos.connect(master);
    synth = criarSynth(ac);
    efeitos = criarEfeitos(synth, saidaEfeitos, destino);
    setInterval(() => { if (tocando && ac.state === 'running') { musica.alinhar(ac.currentTime + 0.08); musica.agendar(ac.currentTime + 1.2); } }, 200);
  }
  if (ac.state !== 'running') ac.resume();
}
// cada música ganha uma saída nova: a antiga é desligada para as notas já agendadas não soarem junto
function tocar(liga) {
  saidaMusica?.disconnect();
  tocando = liga;
  if (liga) {
    saidaMusica = ac.createGain(); saidaMusica.gain.value = 0.33; saidaMusica.connect(master);
    musica = criarMusica(synth, saidaMusica, destino);
  }
  const b = document.getElementById('musica');
  b.textContent = liga ? '■ Parar música' : '▶ Tocar música';
  b.setAttribute('aria-pressed', liga);
}
const botao = (pai, texto, fn) => { const b = document.createElement('button'); b.textContent = texto; b.addEventListener('click', () => { ligar(); fn(b); }); document.getElementById(pai).append(b); return b; };

for (const [id, nome] of Object.entries(DESTINOS)) {
  const b = botao('destinos', nome, () => {
    destino = id; efeitos = criarEfeitos(synth, saidaEfeitos, id);
    for (const x of document.querySelectorAll('#destinos button')) x.setAttribute('aria-pressed', x === b);
    if (tocando) tocar(true);
  });
  b.setAttribute('aria-pressed', id === destino);
}
document.getElementById('musica').addEventListener('click', () => { ligar(); tocar(!tocando); });
for (const [n, nome] of Object.entries(EFEITOS)) botao('efeitos', nome, () => {
  if (n === 'coin') { moedas = ac.currentTime - ultima < 0.8 ? Math.min(moedas + 1, 12) : 0; ultima = ac.currentTime; }
  efeitos[n](n === 'coin' ? moedas : n === 'tray' || n === 'drop' ? false : 3);
});
document.addEventListener('visibilitychange', () => { if (!ac) return; if (document.hidden) ac.suspend(); else ac.resume(); });
