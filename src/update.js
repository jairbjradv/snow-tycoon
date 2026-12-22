import { config } from './config.js';

// Nova versão publicada: a aba antiga (iPhone) fica aberta por dias. Ao voltar para ela e a cada
// config.updateCheckEvery s, compara o ?v= do index.html do servidor com o carregado. Nunca recarrega sozinho.
const version = html => html.match(/src\/main\.js\?v=(\w+)/)?.[1];

export function watchVersion(save) {
  const loaded = version(document.querySelector('script[src*="src/main.js"]')?.outerHTML ?? '');
  if (!loaded) return;
  let btn = null;
  async function check() {
    if (btn || document.hidden) return;
    let fresh;
    try {
      const r = await fetch('index.html', { cache: 'no-store' });
      if (!r.ok) return;
      fresh = version(await r.text());
    } catch (e) { return; }   // sem rede: tenta na próxima
    if (btn || !fresh || fresh === loaded) return;
    save();
    btn = document.createElement('button');
    btn.id = 'nova-versao';
    btn.textContent = 'Nova versão: toque para atualizar';
    // fora do #hud: aparece também na tela de título
    btn.style.cssText = 'position:fixed;z-index:20;left:50%;transform:translateX(-50%);bottom:calc(env(safe-area-inset-bottom) + 76px);width:max-content;max-width:70%;padding:12px 18px;border:2px solid #14264a;border-radius:24px;background:#ff8a5b;color:#14264a;font:900 15px system-ui,sans-serif;box-shadow:0 4px 0 #14264a;cursor:pointer;';
    btn.addEventListener('pointerdown', e => e.stopPropagation());   // não inicia o joystick
    btn.addEventListener('click', () => { save(); location.reload(); });
    document.body.appendChild(btn);
  }
  document.addEventListener('visibilitychange', check);
  setInterval(check, config.updateCheckEvery * 1000);
}
