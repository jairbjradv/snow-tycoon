// Teste de save e economia (dev): import('/test-save.js') no console da página, só em localhost.
// Abre o jogo em quadros (iframes) com saves preparados e confere o resultado. O save da página é guardado e devolvido.
// Resultado: window.__saveTest = { ok, falhas: [...], casos: [[nome, passou, detalhe]] }.
if (!['localhost', '127.0.0.1'].includes(location.hostname)) throw new Error('test-save.js só roda em localhost');
const KEY = 'snowTycoon.save.v1', MUTE = 'snowTycoon.muted';
const mine = () => Object.keys(localStorage).filter(k => k.startsWith('snowTycoon.'));
window.__save?.clearSave();   // esta página para de gravar
const kept = window.__savesDoTeste ??= Object.fromEntries(mine().map(k => [k, localStorage.getItem(k)]));
const casos = [], frames = new Set();
const check = (nome, ok, detalhe = '') => casos.push([nome, !!ok, ok ? '' : typeof detalhe === 'string' ? detalhe : JSON.stringify(detalhe)]);
const stored = () => JSON.parse(localStorage.getItem(KEY) || 'null');
const put = d => { mine().forEach(k => localStorage.removeItem(k)); if (d != null) localStorage.setItem(KEY, typeof d === 'string' ? d : JSON.stringify(d)); };
const loaded = f => new Promise(ok => f.addEventListener('load', ok, { once: true }));

async function abrir(query = '') {
  const f = document.createElement('iframe');
  f.style.cssText = 'position:fixed;left:0;top:0;width:390px;height:844px;z-index:99;border:0';
  const p = loaded(f);
  f.src = '/' + query; document.body.appendChild(f); frames.add(f);
  await p;
  return jogo(f);
}
async function jogo(f) {
  const w = f.contentWindow;
  await new Promise(ok => { const s = w.document.createElement('script'); s.type = 'module'; s.src = '/test-ponte.js'; s.onload = s.onerror = ok; w.document.head.append(s); });
  if (!w.__game || !w.__save) return { f, w, morto: true };
  const mod = n => w.__importar(new URL(`src/${n}.js`, w.location.href).href);
  w.__game.paused = true;
  return { f, w, g: w.__game, s: w.__save, mod };
}
async function recarregar(j) { const p = loaded(j.f); j.w.location.reload(); await p; return jogo(j.f); }
/** fecha sem gravar */
async function fechar(j) {
  if (!j.morto) { const raw = localStorage.getItem(KEY); j.s.clearSave(); if (raw) localStorage.setItem(KEY, raw); (await j.mod('world')).renderer.forceContextLoss(); }
  j.f.remove(); frames.delete(j.f);
}
const passos = (j, secs, nomes) => {
  for (let t = 0; t < secs; t += 1 / 30) (nomes ?? j.g.systems).forEach(s => s.update?.(1 / 30, j.g));
};
const riqueza = d => d.money + d.chests.reduce((a, b) => a + b, 0);

const HORA = 3600e3;
/** save completo do formato atual, no meio do jogo, com um destino guardado */
const base = (extra = {}) => ({
  v: 1, t: Date.now(), money: 5000, totalEarned: 60000, level: 3, nv: { carga: 4, velocidade: 3, pesca: 3, preco: 3, forno: 1, clientes: 2 }, extra: 1,
  falta: { carga: [700, 1000] }, chests: [120, 80, 0, 0], kitchen: { raw: 6, cooked: 4, trays: [5, 6, 0, 0], tank: 20, pantry: {} }, player: { x: 0, z: 0 },
  muted: false, tutorialDone: true, reputation: 4, wood: [5, 5], tips: ['pace'],
  volta: { goals: [{ type: 'cook', need: 30, have: 12 }], done: { cook: 2 }, rate: 10, pending: 77, day: '2026-01-05', streak: 3 },
  album: [], avatar: null, atendentes: [null, null, null, null], eventWait: 60, missoes: 4, village: 1, stars: 5, cofre: 900, apelido: 'Teste', tempo: 4000, pais: 'aurora', giro: 0,
  selos: ['geleira', 'aurora'], compras: [], pago: {}, marcos: {}, gasto: 0,
  destinos: { geleira: { pais: 'geleira', giro: 0, village: 0, money: 3000, totalEarned: 90000, level: 4, nv: { carga: 10, preco: 10 }, chests: [10, 0, 0, 0], rate: 20, pending: 0, ajuda: false, left: Date.now() } },
  ...extra,
});

async function rodar() {
  let j, k, d;

  // 1. ida e volta: nada muda ao recarregar
  put(base()); j = await abrir();
  check('save atual abre', !j.morto && j.g.loaded);
  j.s.save(); d = stored(); j = await recarregar(j); j.s.save();
  const e = stored(), iguais = ['money', 'totalEarned', 'level', 'nv', 'extra', 'falta', 'chests', 'kitchen', 'missoes', 'village', 'stars', 'cofre', 'apelido', 'pais', 'selos', 'compras', 'pago', 'destinos', 'reputation', 'wood', 'album', 'atendentes'];
  check('recarregar não muda nada', iguais.every(c => JSON.stringify(d[c]) === JSON.stringify(e[c])), iguais.filter(c => JSON.stringify(d[c]) !== JSON.stringify(e[c])));
  check('valores do save preservados', e.money === 5000 && riqueza(e) === 5200 && e.nv.carga === 4 && e.falta.carga?.[1] - e.falta.carga?.[0] === 300 && e.volta.pending === 77, e);

  // 2. moedas em voo não somem do save (recolher à mão e pela caixa)
  const St = await j.mod('stations'), Mo = await j.mod('money');
  j.g.player.group.position.set(Mo.chests[0].x, 0, Mo.chests[0].z);
  let menor = Infinity, maior = 0;
  for (let i = 0; i < 90; i++) { passos(j, 1 / 40, [St, Mo]); const r = riqueza(j.s.snapshot()); menor = Math.min(menor, r); maior = Math.max(maior, r); }
  check('recolher à mão: moedas em voo continuam no save', menor === 5200 && maior === 5200, { menor, maior, esperado: 5200 });
  check('recolher à mão: total certo no fim', j.g.state.money === 5120, j.g.state.money);
  Mo.chests[1].value = 80; Mo.chests[1].n = 4; j.g.player.group.position.set(0, 0, 8); j.g.state.registerLv = 10; menor = Infinity; maior = 0;
  for (let i = 0; i < 600; i++) { passos(j, 1 / 40, [St, Mo]); const r = riqueza(j.s.snapshot()); menor = Math.min(menor, r); maior = Math.max(maior, r); }
  check('caixa registradora: nada some nem dobra', menor === 5200 && maior === 5200 && j.g.state.money === 5200, { menor, maior, final: j.g.state.money });
  await fechar(j);

  // 3. viajar e voltar: nada se perde nem dobra
  put(base()); j = await abrir();
  let p = loaded(j.f); (await j.mod('save')).goTo('geleira'); await p; j = await jogo(j.f);
  check('voltar a um destino: progresso dele', j.g.state.money === 3000 && j.s.snapshot().nv.carga === 10 && j.s.snapshot().stars === 5, j.s.snapshot());
  p = loaded(j.f); (await j.mod('save')).goTo('aurora'); await p; j = await jogo(j.f); d = j.s.snapshot();
  check('ida e volta: o primeiro destino intacto', riqueza(d) === 5200 && d.nv.carga === 4 && d.destinos.geleira.money === 3000, d);
  await fechar(j);

  // 4. duas abas: a antiga não apaga o progresso da nova
  put(base()); j = await abrir(); k = await abrir();
  k.g.state.addMoney(7000); k.s.save();
  j.s.save(); j.w.dispatchEvent(new j.w.Event('pagehide'));
  check('duas abas: a antiga não grava por cima', stored().money === 12000, stored().money);
  k.g.state.addMoney(1); check('duas abas: a nova continua gravando', k.s.save() && stored().money === 12001, stored().money);
  await fechar(j); await fechar(k);

  // 5. save estragado ou de versão futura: o jogo abre e o original fica guardado
  for (const [nome, raw] of [['JSON cortado', JSON.stringify(base()).slice(0, 300)], ['versão futura', JSON.stringify(base({ v: 2 }))]]) {
    put(raw); j = await abrir();
    if (!j.morto) j.s.save();
    check(`${nome}: abre e guarda o original`, !j.morto && mine().some(c => localStorage.getItem(c) === raw), mine());
    await fechar(j);
  }

  // 6. qualquer campo com tipo errado: não trava nem gera número inválido
  put(base()); j = await abrir();
  const ruins = [null, 'x', -5, 1e12, true, {}, [], [null], { a: null }, { geleira: null, brasil: 'x' }], quebrou = [];
  const invalido = (o, c = '') => (typeof o === 'number' ? (Number.isFinite(o) ? null : c) : o && typeof o === 'object' ? Object.entries(o).map(([a, b]) => invalido(b, `${c}.${a}`)).find(Boolean) : null);
  const campos = Object.keys(base()).filter(c => c !== 'v').concat('pads', 'repeat', 'padProgress', 'reg');
  for (const c of campos) for (const v of ruins) {
    const antigo = ['pads', 'repeat', 'padProgress'].includes(c), x = base({ [c]: v });
    if (antigo) delete x.nv;
    try { j.s.restore(x); const s = j.s.snapshot(), n = invalido(s); if (n) quebrou.push(`${c}=${JSON.stringify(v)} -> ${n}`); passos(j, 1 / 30); } catch (er) { quebrou.push(`${c}=${JSON.stringify(v)}: ${er.message}`); }
  }
  check('campo inválido não quebra restore()', !quebrou.length, quebrou.slice(0, 12).join(' | '));
  const quebrou2 = [];
  let n = 0;
  for (const c of ['village', 'stars', 'gasto', 'cofre', 'livre', 'pais', 'giro', 'selos', 'destinos', 'compras', 'pago', 'marcos', 'nv']) for (const v of ruins) {
    localStorage.setItem(KEY, JSON.stringify(base({ [c]: v })));
    try { const V = await j.w.__importar(`/src/village.js?teste=${n++}`); V.nextStop(); V.ahead(); V.cashAway(); V.canMove(j.g.state); Object.values(V.village.dest).forEach(r => V.waiting(r)); if (!Number.isFinite(V.saleBonus())) quebrou2.push(c + ' bônus'); } catch (er) { quebrou2.push(`${c}=${JSON.stringify(v)}: ${er.message}`); }
  }
  check('campo inválido não quebra a escolha do destino', !quebrou2.length, quebrou2.slice(0, 12).join(' | '));
  await fechar(j);

  // 7. saves antigos: ladrilhos únicos viram níveis, o pago pela metade volta
  put({ v: 1, t: Date.now(), money: 100, totalEarned: 20000, level: 2, pads: ['carry', 'speed', 'price', 'oven', 'pesca', 'caixa', 'queue1', 'pescador'], repeat: { r_price: { lv: 2, cost: 500, left: 200 } }, chests: [5, 0, 0, 0], tutorialDone: true });
  j = await abrir(); d = j.morto ? {} : j.s.snapshot();
  check('save antigo (ladrilhos): níveis e devolução', d.money === 400 && d.nv.forno >= 1 && d.nv.caixa === 1 && d.nv.clientes === 3 && d.nv.carga >= 1 && d.level >= 2 && d.pais === 'geleira', d);
  await fechar(j);
  put({ v: 1, money: 50 }); j = await abrir();
  check('save mínimo abre', !j.morto && j.g.state.money === 50);
  await fechar(j);

  // tutorial: quem fechou antes da 1ª compra continua nele; os outros não
  for (const [nome, extra, feito] of [['sem compra', { tutorialDone: false, nv: {}, falta: {} }, false], ['com compra', { tutorialDone: false }, true], ['campo ausente', { tutorialDone: undefined, nv: {}, falta: {} }, true]]) {
    put(base(extra)); j = await abrir();
    check(`tutorial ao recarregar (${nome})`, (await j.mod('tutorial')).tut.done === feito);
    await fechar(j);
  }

  // 8. relógio: ausência creditada uma vez e com teto; relógio para trás = 0; data futura não tranca o prêmio
  const ajud = { nv: { ...base().nv, carregador: 1, pescador: 1 } };
  put(base({ ...ajud, t: Date.now() - 48 * HORA })); j = await abrir();
  const V = (await j.mod('retention')).volta, teto = V.pending - 77;
  check('ausência longa: creditada com teto', teto > 0 && teto <= 10 * (j.g.config.retention.away.maxSeconds) * 2, teto);
  j.s.save(); j = await recarregar(j);
  check('ausência não credita de novo ao recarregar', Math.abs((await j.mod('retention')).volta.pending - 77 - teto) < 1, (await j.mod('retention')).volta.pending);
  await fechar(j);
  put(base({ ...ajud, t: Date.now() + 48 * HORA })); j = await abrir();
  check('relógio para trás: ganho zero', (await j.mod('retention')).volta.pending === 77);
  await fechar(j);
  put(base({ volta: { ...base().volta, day: '2099-01-01' } })); j = await abrir();
  const R = await j.mod('retention');
  check('data futura: hoje não paga, amanhã sim', !R.daily().due && R.daily(new Date(Date.now() + 24 * HORA)).due, R.volta.day);
  await fechar(j);

  // 9. metas: com tudo no máximo não aparece "compre melhorias"
  put(base()); j = await abrir();
  const up = await j.mod('upgrades'), R2 = await j.mod('retention'), P2 = await j.mod('pads');
  P2.restore({ nv: Object.fromEntries(j.g.config.upgrades.map(u => [u.id, up.maxLv(u)])) });
  let presas = 0;
  for (let i = 0; i < 200; i++) { const k0 = i % R2.volta.goals.length, g0 = R2.volta.goals[k0]; g0.have = g0.need; R2.claimGoal(k0); if (R2.volta.goals[k0].type === 'upgrade') presas++; }
  check('meta impossível não é sorteada', presas === 0, `${presas} de 200`);
  await fechar(j);

  // 10. um erro num sistema não congela o jogo
  put(base()); j = await abrir();
  let quadro = null, pedidos = 0, oculto = true;
  j.w.requestAnimationFrame = fn => { quadro = fn; return ++pedidos; }; j.w.cancelAnimationFrame = () => {};
  Object.defineProperty(j.w.document, 'hidden', { get: () => oculto, configurable: true });
  const troca = v => { oculto = v; j.w.document.dispatchEvent(new j.w.Event('visibilitychange')); };
  troca(true); troca(false);
  let depois = 0;
  j.g.systems.splice(3, 0, { update() { throw new Error('erro de teste'); } }); j.g.systems.push({ update() { depois++; } });
  j.g.paused = false; const antes = pedidos;
  try { quadro(performance.now() + 16); } catch (er) { /* esperado antes da correção */ }
  check('erro num sistema não para o jogo', pedidos > antes && depois > 0, { pedidos: pedidos - antes, depois });
  await fechar(j);

  // 11. prévia não toca no save; reiniciar apaga tudo menos o som
  put(base()); const raw = localStorage.getItem(KEY); j = await abrir('?pais=brasil');
  j.g.state.addMoney(9); j.s.save(); j.w.dispatchEvent(new j.w.Event('pagehide'));
  check('prévia não grava', localStorage.getItem(KEY) === raw);
  await fechar(j);
  put(base()); localStorage.setItem(MUTE, '1'); j = await abrir();
  const chaveSom = j.g.config.audio.muteKey; localStorage.setItem(chaveSom, '1');
  p = loaded(j.f); (await j.mod('save')).resetGame(); await p; j = await jogo(j.f);
  check('reiniciar começa do zero e mantém o som', !j.g.loaded && j.g.state.money === 0 && localStorage.getItem(chaveSom) === '1' && !stored()?.stars, mine());
  await fechar(j);

  // 12. comprar um país: cobra certo, uma vez
  put(base({ money: 1e9, livre: true, destinos: {} })); j = await abrir();
  const Vi = await j.mod('village'), id = j.g.config.villages.list.find(v => v.ticket).id, preco = Vi.look(id).ticket, m0 = j.g.state.money;
  Vi.pay(j.g.state, id); const m1 = j.g.state.money; Vi.pay(j.g.state, id);
  const premio = j.g.config.villages.marks.reduce((a, m) => a + (m.coins ? Math.round(preco * m.coins) : 0), 0);
  check('país cobrado uma vez só', Vi.isOpen(id) && m0 - m1 === preco - premio && j.g.state.money === m1, { cobrado: m0 - m1, preco, premio });
  await fechar(j);

  // 13. matérias-primas: destino novo começa sem nada; save de antes não perde estoque
  const desp = async () => ({ ...(await j.mod('crops')).pantry });
  const coz = pantry => ({ raw: 6, cooked: 4, trays: [5, 6, 0, 0], tank: 20, ...(pantry && { pantry }) });
  const br = extra => base({ pais: 'brasil', compras: ['brasil'], destinos: {}, chests: [0, 0, 0, 0], ...extra });
  put(br({ kitchen: undefined })); j = await abrir(); d = await desp();
  check('destino novo: 0 de matéria-prima', d.trigo === 0 && d.cana === 0, d);
  j.s.save(); j = await recarregar(j); d = await desp();
  check('destino novo: continua 0 ao recarregar', d.trigo === 0 && d.cana === 0, d);
  await fechar(j);
  put(br({ kitchen: coz({ trigo: 48, cana: 17 }) })); j = await abrir(); d = await desp(); j.s.save();
  check('estoque guardado é mantido', d.trigo === 48 && d.cana === 17 && stored().kitchen.pantry.cana === 17 && stored().kitchen.raw === 6, { d, k: stored().kitchen });
  await fechar(j);
  put(br({ kitchen: coz() })); j = await abrir(); d = await desp();
  check('save de antes das matérias-primas: bancada cheia', d.trigo === j.g.config.crops.max && d.cana === d.trigo, d);
  await fechar(j);

  // 14. a matéria-prima só conta na bancada: colher põe nas costas; costas cheias de peixe não impedem
  put(br({ kitchen: { raw: 0, cooked: 0, trays: [0, 0, 0, 0], tank: 20, pantry: { trigo: 80, cana: 0 } } })); j = await abrir();
  const C = j.g.config.crops, P = j.g.player;
  P.group.position.set(j.g.config.tank.zone.x, 0, j.g.config.tank.zone.z); passos(j, 6);
  P.group.position.set(C.spots[1].x, 0, C.spots[1].z); passos(j, 4);
  d = await desp();
  check('colher vai para as costas, não para a bancada', P.stack.count('cana') > 0 && P.stack.count('raw') > 0 && d.cana === 0, { costas: [P.stack.count('raw'), P.stack.count('cana')], d });
  P.group.position.set(j.g.config.rawPad.x, 0, j.g.config.rawPad.z); passos(j, 4); d = await desp();
  const K1 = (await j.mod('stations')).kitchen;
  check('entregar na bancada conta', P.stack.count('cana') === 0 && P.stack.count('raw') === 0 && d.cana + K1.cooked > 0, { d, cozidos: K1.cooked });
  await fechar(j);

  // 15. carregador e esteira buscam os itens da receita sozinhos
  for (const [nome, id] of [['carregador', 'carregador'], ['pescador', 'pescador'], ['esteira', 'esteira']]) {
    put(br({ kitchen: undefined, nv: { [id]: 1 } })); j = await abrir();
    j.g.player.group.position.set(0, 0, 6); passos(j, 40); d = await desp();
    const K2 = (await j.mod('stations')).kitchen, feitos = K2.cooked + K2.trays.reduce((a, t) => a + t.stock, 0);
    check(`${nome}: traz trigo e cana à bancada`, (d.trigo > 0 && d.cana > 0) || feitos > 0, { d, feitos, raw: K2.rawStock });
    await fechar(j);
  }

  // 16. atendentes: a escolha fica no save; save antigo entra com os da casa
  put(base({ album: ['pipoca', 'amora'], atendentes: ['amora', 'padrao', 'faisca', 7] })); j = await abrir();
  let Al = await j.mod('album');
  check('atendente escolhido é mantido; o que não foi conquistado é ignorado', Al.stallDef(0).id === 'amora' && Al.stallDef(1).id === j.g.config.attendants.looks[1].id && Al.stallDef(2).id === j.g.config.attendants.looks[2].id, Al.stalls);
  Al.cycleStall(0); const escolhido = Al.stallDef(0).id; j.s.save(); j = await recarregar(j); Al = await j.mod('album');
  check('troca de atendente sobrevive ao recarregar', Al.stallDef(0).id === escolhido, { escolhido, agora: Al.stalls });
  await fechar(j);
  const antigo = base({ album: ['pipoca'] }); delete antigo.atendentes;
  put(antigo); j = await abrir(); Al = await j.mod('album');
  check('save sem o campo: usa os conquistados e os da casa', !j.morto && Al.stallDef(0).id === 'pipoca' && Al.stallDef(1).id === j.g.config.attendants.looks[1].id, Al.stalls);
  await fechar(j);

  // 17. o atendente só busca comida com a melhoria; com a esteira de servir fica na barraca
  const parado = { raw: 0, cooked: 20, trays: [0, 0, 0, 0], tank: 0, pantry: {} };
  for (const [nome, nv, leva] of [['sem a melhoria', {}, false], ['com ATENDENTE', { atendente: 1 }, true]]) {
    put(base({ kitchen: parado, nv, chests: [0, 0, 0, 0] })); j = await abrir();
    let entregues = 0; j.g.state.on('trayDelivered', () => entregues++);
    j.g.player.group.position.set(-12, 0, 6); passos(j, 14);
    check(`${nome}: ${leva ? 'leva' : 'não leva'} comida à barraca`, leva ? entregues > 0 : entregues === 0, entregues);
    await fechar(j);
  }
  put(base({ kitchen: parado, nv: { atendente: 1 }, chests: [0, 0, 0, 0] })); j = await abrir();
  const At = await j.mod('attendants'), St2 = await j.mod('stations');
  j.g.player.group.position.set(-12, 0, 6);
  for (let n = 0; n < 200 && !At.held(); n++) passos(j, 0.1);
  j.s.save();
  check('comida na mão do atendente volta para a mesa no save', At.held() > 0 && stored().kitchen.cooked === St2.kitchen.cooked + At.held(), { mao: At.held(), salvo: stored().kitchen.cooked, mesa: St2.kitchen.cooked });
  await fechar(j);

  put(base({ nv: { atendente: 1, servir: 1 } })); j = await abrir();
  const U = await j.mod('upgrades');
  check('com esteira de servir o ATENDENTE não é vendido e o nível fica', U.lv('atendente') === 1 && !!U.lock(U.def('atendente')), U.lv('atendente'));
  await fechar(j);
}

try { await rodar(); } catch (e) { check('teste terminou', false, String(e.stack || e)); }
for (const f of frames) { f.contentWindow.__save?.clearSave(); f.remove(); }
mine().forEach(k => localStorage.removeItem(k));
for (const [k, v] of Object.entries(kept)) localStorage.setItem(k, v);
delete window.__savesDoTeste;
window.__saveTest = { ok: casos.every(c => c[1]), falhas: casos.filter(c => !c[1]), casos };
console.log(window.__saveTest.ok ? `test-save: ${casos.length} casos, todos passaram` : `test-save: ${window.__saveTest.falhas.length} de ${casos.length} FALHARAM`, window.__saveTest.falhas);
