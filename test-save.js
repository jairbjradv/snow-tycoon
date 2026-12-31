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
  album: [], avatar: null, atendentes: [null, null, null, null], dourado: 90, eventWait: 60, missoes: 4, village: 1, stars: 5, cofre: 900, apelido: 'Teste', tempo: 4000, pais: 'aurora', giro: 0,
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
  const e = stored(), iguais = ['money', 'totalEarned', 'level', 'nv', 'extra', 'falta', 'chests', 'kitchen', 'missoes', 'village', 'stars', 'cofre', 'apelido', 'pais', 'selos', 'compras', 'pago', 'destinos', 'reputation', 'wood', 'album', 'atendentes', 'dourado'];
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
  check('save antigo (ladrilhos): níveis e devolução', d.money === 400 && d.nv.forno >= 1 && d.nv.caixa === 2 && d.nv.clientes === 3 && d.nv.carga >= 1 && d.level >= 2 && d.pais === 'geleira', d);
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
  P2.restore({ nv: Object.fromEntries(j.g.config.upgrades.map(u => [u.id, up.maxLv(u) * (u.peso ?? 1)])) });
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

  // 18. estrelas dos níveis (nv na escala antiga, como o save): 1 a cada 8 níveis acima de 48, ou a cada 10 acima de 60 na
  // altura (o que der mais), +2 com tudo comprado. G85 = 69 níveis e altura 82
  const G85 = { carga: 8, velocidade: 8, pesca: 10, forno: 10, clientes: 10, preco: 10, caixa: 2, chef2: 1, pescador: 10, carregador: 6, lenhador: 2, esteira: 2, servir: 2, fila: 1 };
  const TUDO = { ...G85, carga: 10, velocidade: 10, caixa: 10, carregador: 10, lenhador: 10, fila: 2 };
  const dest = nv => ({ pais: 'geleira', giro: 0, village: 0, money: 355900, totalEarned: 900000, level: 6, nv });
  const dele = extra => base({ pais: 'brasil', village: 1, stars: 16, compras: ['brasil'], nv: { preco: 7, clientes: 5 }, falta: {}, destinos: { geleira: dest(G85) }, ...extra });
  const avisos = jj => { const lista = []; jj.g.state.on('tip', e => { if (e.text.startsWith('⭐ +')) lista.push(e.text); }); return lista; };
  const hud = jj => jj.w.document.getElementById('hud').textContent;
  const ir = async (jj, key) => { const q = loaded(jj.f); (await jj.mod('save')).goTo(key); await q; return jogo(jj.f); };

  put(dele()); j = await abrir(); let S = await j.mod('village'), tips = avisos(j);
  passos(j, 8); d = j.s.snapshot();
  check('save antigo dele: 2 estrelas retroativas, sem mexer nas de viagem', S.totalStars() === 18 && d.stars === 16 && Math.abs(S.saleBonus() - S.priceBonus(18)) < 1e-9, { total: S.totalStars(), viagem: d.stars, preco: S.saleBonus() });
  check('retroativas: um aviso só', tips.length === 1 && tips[0].startsWith('⭐ +2 estrelas') && d.avisadas === 2, { tips, avisadas: d.avisadas });
  check('total no HUD', hud(j).includes('⭐ 18'), hud(j).slice(0, 300));
  check('no destino mais adiante não há contagem da próxima', !hud(j).includes('Próxima estrela'), hud(j).slice(0, 300));
  const L2 = await j.mod('log');
  check('total no relatório copiado', L2.text().includes('Estrelas: 18 (viagem 16 + níveis 2)'), L2.text().slice(0, 700));
  (await j.mod('panels')).open('viagem');
  check('total e próxima estrela no passaporte', /Estrelas do Norte: 18/.test(hud(j)) && hud(j).includes('faltam 3 níveis'), hud(j).slice(0, 700));
  j.s.save(); j = await recarregar(j); S = await j.mod('village'); tips = avisos(j); passos(j, 8);
  check('recarregar: não avisa nem paga de novo', tips.length === 0 && S.totalStars() === 18, { tips, total: S.totalStars() });

  j = await ir(j, 'geleira'); S = await j.mod('village'); tips = avisos(j); passos(j, 8);
  check('voltar pelo passaporte: mesmo total', S.totalStars() === 18 && j.s.snapshot().stars === 16 && tips.length === 0, { total: S.totalStars(), tips });
  check('destino antigo mostra o que falta', hud(j).includes('Próxima estrela') && hud(j).includes('faltam 3 níveis'), hud(j).slice(0, 300));
  const U2 = await j.mod('upgrades'), antesVel = S.speedBonus();
  for (let i = 0; i < 3; i++) U2.raise(j.g.state, 'caixa');
  passos(j, 2); d = j.s.snapshot();
  check('72º nível: ganha a 3ª na hora, com aviso', S.totalStars() === 19 && S.speedBonus() > antesVel && tips.length === 1 && tips[0].startsWith('⭐ +1 estrela!') && d.stars === 16, { total: S.totalStars(), tips });
  check('HUD acompanha', hud(j).includes('⭐ 19') && hud(j).includes('faltam 8 níveis'), hud(j).slice(0, 300));
  j = await ir(j, 'brasil'); j = await ir(j, 'geleira'); j = await ir(j, 'brasil'); S = await j.mod('village'); tips = avisos(j); passos(j, 8);
  check('ida e volta várias vezes: nada dobra', S.totalStars() === 19 && j.s.snapshot().stars === 16 && tips.length === 0, { total: S.totalStars(), tips });
  p = loaded(j.f); (await j.mod('save')).resetGame(); await p; j = await jogo(j.f); S = await j.mod('village');
  check('reiniciar zera as estrelas dos níveis', S.totalStars() === 0 && !stored()?.avisadas, { total: S.totalStars() });

  // contagem pura
  const conta = (id, nv) => S.levelStars(id, nv);
  // só melhorias de 10 (50 níveis = altura 50), depois as de 5
  const niv = (k, m = 0) => ({ pesca: Math.min(10, k), forno: Math.min(10, Math.max(0, k - 10)), clientes: Math.min(10, Math.max(0, k - 20)), preco: Math.min(10, Math.max(0, k - 30)), pescador: Math.min(10, Math.max(0, k - 40)), carga: 2 * Math.min(5, m), velocidade: 2 * Math.max(0, m - 5) });
  check('1ª estrela só aos 56 níveis (regra nova)', conta('geleira', niv(46)).stars === 0 && conta('geleira', niv(50, 5)).stars === 0 && conta('geleira', niv(50, 5)).left === 1 && conta('geleira', niv(50, 6)).stars === 1, [conta('geleira', niv(50, 5)), conta('geleira', niv(50, 6))]);
  const meio = { pesca: 10, forno: 10, carga: 10, velocidade: 10, caixa: 10, carregador: 10, lenhador: 10 };   // 45 níveis, altura 70
  check('quem já tinha estrela pela regra antiga não perde', conta('geleira', meio).stars === 1, conta('geleira', meio));
  const sem1 = { ...TUDO, caixa: 8 }, japao = { ...TUDO }; delete japao.lenhador;
  check('100% na Geleira vale 6, com ou sem atendente', conta('geleira', TUDO).stars === 6 && conta('geleira', TUDO).left === 0 && conta('geleira', { ...TUDO, atendente: 2 }).stars === 6, [conta('geleira', TUDO), conta('geleira', { ...TUDO, atendente: 2 })]);
  check('falta 1 para 100%', conta('geleira', sem1).stars === 4 && conta('geleira', sem1).left === 1 && conta('geleira', sem1).full, conta('geleira', sem1));
  check('nível ímpar arredonda a favor: 9 antigo é 5 de 5', conta('geleira', { ...TUDO, caixa: 9 }).stars === 6, conta('geleira', { ...TUDO, caixa: 9 }));
  check('100% no Japão (sem lenhador)', conta('japao', japao).stars === 5 && conta('japao', TUDO).stars === 5 && conta('geleira', japao).stars === 3, [conta('japao', japao), conta('geleira', japao)]);

  put(base({ pais: 'japao', village: 2, compras: ['brasil', 'japao'], destinos: { geleira: dest(TUDO) } })); j = await abrir(); S = await j.mod('village');
  check('jogando no Japão, o 100% da Geleira continua contando o lenhador', S.totalStars() === 5 + 6, { total: S.totalStars() });
  await fechar(j);

  // viajar: o destino deixado passa a contar; as estrelas de viagem seguem a conta de sempre
  put(base({ pais: 'geleira', village: 0, stars: 0, compras: ['brasil'], destinos: {}, falta: {}, totalEarned: 900000, nv: niv(50, 8) })); j = await abrir(); S = await j.mod('village');
  const viagem = S.nextStars(j.g.state);
  check('destino mais adiante não dá estrelas de nível', S.totalStars() === 0 && !hud(j).includes('Próxima estrela'), { total: S.totalStars() });
  (await j.mod('panels')).open('viagem');
  check('passaporte mostra o total depois de viajar', hud(j).includes(`total ${viagem + 1}`) && hud(j).includes('+1 pelos níveis'), hud(j).slice(-500));
  p = loaded(j.f); (await j.mod('save')).moveVillage(); await p; j = await jogo(j.f); S = await j.mod('village'); tips = avisos(j); passos(j, 8);
  check('depois de viajar: viagem + 1 dos níveis, avisado', j.s.snapshot().pais === 'brasil' && j.s.snapshot().stars === viagem && S.totalStars() === viagem + 1 && tips.length === 1, { viagem, total: S.totalStars(), tips });
  await fechar(j);

  // 19. SERVIR pede 22 níveis (ou a altura 28 de antes): sem isso fica trancado sem perder o que foi pago
  const n19 = { carga: 4, velocidade: 4, pesca: 3, preco: 3, forno: 2, clientes: 3, atendente: 1 };   // 16 níveis, altura 20
  const falta = { servir: [3000, 5000] };
  put(base({ nv: n19, falta })); j = await abrir();
  let U3 = await j.mod('upgrades');
  const pago = d => (d.falta.servir ? d.falta.servir[1] - d.falta.servir[0] : 0);
  d = j.s.snapshot();
  check('sem SERVIR: trancado, pagamento e moedas guardados', U3.niveis() === 16 && U3.altura() === 20 && U3.lock(U3.def('servir'))?.short === '22 NÍVEIS' && pago(d) === 2000 && d.money === 5000 && !d.nv.servir, { lock: U3.lock(U3.def('servir')), falta: d.falta, money: d.money });
  j.s.save(); j = await recarregar(j); U3 = await j.mod('upgrades'); d = j.s.snapshot();
  check('sem SERVIR: igual ao recarregar', pago(d) === 2000 && d.money === 5000 && d.nv.atendente === 1, { falta: d.falta, money: d.money });
  for (let i = 0; i < 6; i++) U3.raise(j.g.state, ['pesca', 'preco', 'clientes'][i % 3]);
  check('22 níveis (altura 26): o SERVIR abre com o que já estava pago', U3.niveis() === 22 && U3.altura() === 26 && !U3.lock(U3.def('servir')) && pago(j.s.snapshot()) === 2000, { n: U3.niveis(), falta: j.s.snapshot().falta });
  await fechar(j);
  // abriu pela regra antiga (28 níveis) com muitas melhorias de 5: não volta a trancar
  put(base({ nv: { carga: 10, velocidade: 10, caixa: 8 }, falta: {} })); j = await abrir(); U3 = await j.mod('upgrades');
  check('altura 28 com 14 níveis: SERVIR continua aberto', U3.niveis() === 14 && U3.altura() === 28 && !U3.lock(U3.def('servir')), { n: U3.niveis(), a: U3.altura() });
  await fechar(j);
  for (const nivel of [1, 2]) {
    put(base({ nv: { ...n19, servir: nivel }, falta: {} })); j = await abrir(); U3 = await j.mod('upgrades');
    d = j.s.snapshot();
    check(`SERVIR ${nivel} já comprado: continua com ele`, d.nv.servir === nivel && j.g.state.unlocked.serve && U3.lock(U3.def('atendente'))?.short === 'JÁ TEM ESTEIRA' && d.money === 5000, d.nv);
    await fechar(j);
  }
  put({ v: 1, money: 100, pads: ['carry', 'speed', 'serve'], tutorialDone: true }); j = await abrir(); d = j.morto ? {} : j.s.snapshot();
  check('save antigo (ladrilhos) com esteira de servir: continua com ela', d.nv?.servir === 1 && d.money === 100 && d.nv.carga % 2 === 0, d.nv);
  await fechar(j);

  // 20. peixe dourado: só o jogador pega, paga 20 s de renda e não entra na renda que o destino junta fechado
  const semDourado = base(); delete semDourado.dourado;
  put(semDourado); j = await abrir();
  check('save sem o campo do dourado: conta do zero', j.s.snapshot().dourado === j.g.config.golden.every, j.s.snapshot().dourado);
  await fechar(j);
  put(base({ dourado: 6, chests: [0, 0, 0, 0] })); j = await abrir();
  const Gd = (await j.mod('golden')).golden, R3 = await j.mod('retention'), cfg = j.g.config, pos = j.g.player.group.position;
  pos.set(0, 0, 6); passos(j, 8);
  check('dourado aparece no buraco e espera o jogador', Gd.phase === 'water' && j.s.snapshot().dourado === 0, { fase: Gd.phase });
  passos(j, 20);
  check('um por vez, e ninguém mais pega', Gd.phase === 'water');
  pos.set(cfg.tank.zone.x, 0, cfg.tank.zone.z); passos(j, 0.2);
  check('encostar no buraco pega o dourado', Gd.phase === 'held', Gd.phase);
  j.s.save(); check('dourado na mão volta a aparecer depois de recarregar', stored().dourado === 0);
  let vendas = 0, ganho = 0; j.g.state.on('sale', () => vendas++); j.g.state.on('goldenSold', e => { ganho = e.amount; });
  const antes$ = j.g.state.money, taxa = R3.rate(), premio$ = R3.prize(cfg.golden.seconds);
  pos.set(cfg.crowds[0].tray.x, 0, cfg.crowds[0].tray.z);
  j.g.systems.find(s => s.init && s.update && s.restore && s.snapshot && s.golden).update(1 / 30, j.g);
  check('entregar na barraca paga o prêmio de 20 s', Gd.phase === 'none' && ganho === premio$ && j.g.state.money === antes$ + ganho && ganho > 0, { ganho, premio$, money: j.g.state.money - antes$ });
  check('o prêmio não é venda nem muda a renda guardada', vendas === 0 && R3.rate() === taxa, { vendas, antes: taxa, depois: R3.rate() });
  check('o próximo vem 3 min depois', j.s.snapshot().dourado === cfg.golden.every, j.s.snapshot().dourado);
  await fechar(j);

  // ---- 21. melhorias de 5 níveis: efeito do nível k = o antigo 2k; preço = os dois antigos somados ----
  put(base({ nv: {}, falta: {}, village: 0 })); j = await abrir();
  let U5 = await j.mod('upgrades'), P5 = await j.mod('pads');
  const METADE = ['carga', 'velocidade', 'caixa', 'carregador', 'lenhador'];
  check('cinco melhorias com 5 níveis, as outras como antes', METADE.every(i => U5.maxLv(U5.def(i)) === 5) && ['preco', 'clientes', 'pesca', 'forno', 'pescador'].every(i => U5.maxLv(U5.def(i)) === 10) && U5.def('chef2').costs.length === 1, METADE.map(i => U5.maxLv(U5.def(i))));
  const cfg5 = j.g.config, nice = v => { const q = 10 ** Math.max(0, Math.floor(Math.log10(v)) - 1); return Math.round(v / q) * q; };
  const antigoPreco = (d, L, n) => nice(d.base * cfg5.upgradeGrowth ** L * U5.pace(n));   // vila 0
  const somas = METADE.flatMap(i => [0, 1, 2, 3, 4].map(k => [U5.cost(U5.def(i), k, 30), antigoPreco(U5.def(i), 2 * k, 30) + antigoPreco(U5.def(i), 2 * k + 1, 31)]));
  check('preço = soma dos dois antigos', somas.every(([x, y]) => x === y), somas.filter(([x, y]) => x !== y).slice(0, 4));
  const efeito = () => [j.g.state.carryCap, +j.g.state.speedMul.toFixed(2), j.g.state.registerLv, cfg5.helpers.carrier.count, cfg5.helpers.carrier.cap, cfg5.wood.helper.cap];
  P5.restore({ nv: { carga: 6, velocidade: 6, caixa: 6, carregador: 6, lenhador: 6 } });
  check('nível 3 de 5 = nível 6 antigo', JSON.stringify(efeito()) === JSON.stringify([24, 1.39, 3, 2, 8, 9]) && cfg5.fishTakeInterval === 0.092 && U5.def('caixa').intervals[2] === 4.2, efeito());

  // ímpares arredondam a favor, e o número gravado fica estável
  const impares = [1, 3, 5, 7, 9].map(n => { P5.restore({ nv: Object.fromEntries(METADE.map(i => [i, n])) }); return [n, U5.lv('carga'), U5.lv('caixa'), j.s.snapshot().nv.lenhador]; });
  check('ímpar n vira ceil(n/2)', impares.every(([n, a, b, s]) => a === Math.ceil(n / 2) && b === a && s === 2 * a), impares);
  await fechar(j);

  // pagamento pela metade: vai para o nível seguinte; se arredondou até o máximo, volta para o bolso uma vez
  put(base({ money: 1000, nv: { carga: 4, velocidade: 7, caixa: 9 }, falta: { carga: [700, 1000], velocidade: [400, 900], caixa: [100, 800] } }));
  j = await abrir(); j.s.save(); d = stored();
  const meio2 = (s, i) => (s.falta[i] ? s.falta[i][1] - s.falta[i][0] : 0);
  check('pago pela metade: mantido; no máximo vira moedas', meio2(d, 'carga') === 300 && meio2(d, 'velocidade') === 500 && !d.falta.caixa && d.money === 1700 && d.nv.caixa === 10 && d.nv.velocidade === 8, { money: d.money, falta: d.falta, nv: d.nv });
  j = await recarregar(j); j.s.save(); j = await recarregar(j); j.s.save(); d = stored();
  check('reabrir duas vezes: nada muda', meio2(d, 'carga') === 300 && meio2(d, 'velocidade') === 500 && d.money === 1700 && d.nv.velocidade === 8 && d.nv.caixa === 10, { money: d.money, falta: d.falta, nv: d.nv });
  await fechar(j);

  // ---- 22. save parecido com o dele: Aurora 18 (atual); Geleira 107, Brasil 108, Japão 98, Itália 96, México 67; 83 estrelas ----
  const CHEIO = { carga: 10, velocidade: 10, pesca: 10, forno: 10, clientes: 10, preco: 10, caixa: 10, chef2: 1, pescador: 10, carregador: 10, lenhador: 10, esteira: 2, servir: 2, fila: 2 };
  const GEL = { ...CHEIO }, BRA = { ...CHEIO, atendente: 1 }, JAP = { ...CHEIO, atendente: 1 }; delete JAP.lenhador;
  const ITA = { ...CHEIO, carga: 7, velocidade: 7, caixa: 7, lenhador: 7, preco: 9, clientes: 9 };   // 109 - 2 - 4x3 - 2 = 93...
  Object.assign(ITA, { preco: 10, clientes: 10, atendente: 1 });   // 96
  const MEX = { carga: 5, velocidade: 5, pesca: 7, forno: 7, clientes: 7, preco: 7, caixa: 3, chef2: 1, pescador: 7, carregador: 5, lenhador: 5, esteira: 2, servir: 2, fila: 2, atendente: 2 };   // 67
  const AUR = { carga: 3, velocidade: 1, pesca: 3, preco: 3, forno: 3, clientes: 3, chef2: 1, fila: 1 };   // 18
  const soma = o => Object.values(o).reduce((a, v) => a + v, 0);
  check('totais antigos reconstruídos', [GEL, BRA, JAP, ITA, MEX, AUR].map(soma).join() === '107,108,98,96,67,18', [GEL, BRA, JAP, ITA, MEX, AUR].map(soma));
  const guardado = (pais, village, nv, extra = {}) => ({ pais, giro: 0, village, money: 1000 * (village + 1), totalEarned: 5e6, level: 6, nv, chests: [0, 0, 0, 0], rate: 0, pending: 0, ajuda: false, left: Date.now(), ...extra });
  const DELE = base({ pais: 'aurora', village: 5, stars: 63, avisadas: 20, money: 12345, nv: AUR, falta: { carga: [500, 900], preco: [100, 400] }, chests: [0, 0, 0, 0],
    compras: ['brasil', 'japao', 'italia', 'mexico'], selos: ['geleira', 'brasil', 'japao', 'italia', 'mexico', 'aurora'],
    destinos: { geleira: guardado('geleira', 0, GEL), brasil: guardado('brasil', 1, BRA), japao: guardado('japao', 2, JAP), italia: guardado('italia', 3, ITA, { falta: { velocidade: [200, 700], caixa: [50, 650] } }), mexico: guardado('mexico', 4, MEX) } });
  const original = JSON.stringify(DELE);
  put(original); j = await abrir(); S = await j.mod('village'); let U6 = await j.mod('upgrades');
  const estrelas = S.totalStars();
  check('estrelas: as 83 continuam (viagem 63 intacta)', estrelas >= 83 && S.village.stars === 63 && S.village.bonus >= 20, { estrelas, viagem: S.village.stars, niveis: S.village.bonus });
  check('cópia do save original guardada à parte', localStorage.getItem(KEY + '.antes5') === original);
  check('destino atual: níveis arredondados a favor', U6.lv('carga') === 2 && U6.lv('velocidade') === 1 && U6.lv('pesca') === 3, U6.levels);
  j.s.save(); d = stored();
  check('outros destinos ficam intactos no save', JSON.stringify(d.destinos) === JSON.stringify(DELE.destinos) && d.money === 12345 && d.falta.carga[1] - d.falta.carga[0] === 400 && d.falta.preco[1] - d.falta.preco[0] === 300, { money: d.money, falta: d.falta });
  const foto = x => JSON.stringify([x.money, x.nv, x.falta, x.stars, x.destinos, x.compras]), f1 = foto(d);
  j = await recarregar(j); j.s.save(); j = await recarregar(j); j.s.save(); S = await j.mod('village');
  check('reabrir duas vezes: save e estrelas iguais, cópia não é regravada', foto(stored()) === f1 && S.totalStars() === estrelas && localStorage.getItem(KEY + '.antes5') === original, { a: f1, b: foto(stored()) });

  // ---- 23. a versão ANTIGA (código publicado antes, em /_antes/) grava por cima do save novo ----
  const temAntes = (await fetch('/_antes/index.html')).ok;
  if (temAntes) {
    await fechar(j);
    const k0 = await abrir('_antes/'); k0.g.state.addMoney(10); const gravou = k0.s.save(); const velho = stored(); k0.s.clearSave(); k0.f.remove(); frames.delete(k0.f);
    localStorage.setItem(KEY, JSON.stringify(velho));
    check('versão antiga lê os mesmos níveis e grava', gravou && velho.money === 12355 && velho.nv.carga === 4 && velho.nv.velocidade === 2 && velho.nv.pesca === 3 && velho.destinos.geleira.nv.carga === 10, { money: velho.money, nv: velho.nv });
    j = await abrir(); j.s.save(); d = stored(); S = await j.mod('village');
    check('depois dela, a nova não converte de novo nem perde', foto({ ...d, money: d.money - 10 }) === f1 && S.totalStars() === estrelas, { money: d.money, nv: d.nv });
  } else console.warn('test-save: caso da versão antiga pulado (copie o código publicado antes para /_antes/ para rodá-lo)');

  // visitar cada destino antigo: níveis, nada trancado, pago preservado
  for (const [key, niveis] of [['geleira', null], ['italia', null], ['mexico', null], ['japao', null], ['brasil', null]]) {
    j = await ir(j, key); U6 = await j.mod('upgrades'); d = j.s.snapshot();
    const antes = DELE.destinos[key].nv, V6 = await j.mod('village');
    const errados = Object.entries(antes).filter(([i, v]) => U6.def(i) && U6.lv(i) !== Math.ceil(v / V6.peso(i)));
    check(`${key}: cada nível = ceil do antigo, nenhum nível ou estrela a menos`, !errados.length && U6.altura() >= soma(antes) && V6.totalStars() >= estrelas && j.g.config.upgrades.every(u => !U6.lv(u.id) || d.nv[u.id] >= antes[u.id]), { errados, a: U6.altura(), total: V6.totalStars() });
    if (key === 'italia') check('pago pela metade num destino guardado: mantido (caixa) e (velocidade)', d.falta.velocidade?.[1] - d.falta.velocidade?.[0] === 500 && d.falta.caixa?.[1] - d.falta.caixa?.[0] === 600 && d.money === 4000, { falta: d.falta, money: d.money });
  }
  check('dinheiro de cada destino preservado', stored().destinos.geleira.money === 1000 && stored().destinos.aurora.money === 12355, stored().destinos.aurora.money);
  await fechar(j);

  // ---- 24. direito de viajar: 48 níveis ou a altura 60 ----
  const caso = async nv => { put(base({ pais: 'geleira', village: 0, stars: 0, destinos: {}, falta: {}, nv })); j = await abrir(); const V7 = await j.mod('village'), r = [j.g.state.niveis, j.g.state.buys, V7.canMove(j.g.state)]; await fechar(j); return r; };
  const c47 = await caso(niv(47, 0)), c48 = await caso(niv(48, 0)), c60 = await caso({ carga: 10, velocidade: 10, caixa: 10, carregador: 10, lenhador: 10, pesca: 10 }), c59 = await caso({ carga: 10, velocidade: 10, caixa: 10, carregador: 10, lenhador: 10, pesca: 9 });
  check('viagem: 48 níveis, ou altura 60 de quem já podia', !c47[2] && c48[2] && c60[0] === 35 && c60[2] && !c59[2], { c47, c48, c60, c59 });

  const frente = { pais: 'brasil', giro: 0, village: 1, money: 0, totalEarned: 1, level: 1, nv: { carga: 10, velocidade: 10, caixa: 10, carregador: 10, lenhador: 10, pesca: 10 } };
  put(base({ pais: 'geleira', village: 0, falta: {}, destinos: { brasil: frente } })); j = await abrir();
  check('destino guardado mais adiante que já liberava a viagem continua liberando', (await j.mod('village')).canMove(j.g.state));
  await fechar(j);

  // ---- 25. textos: totem e cartão com x/5, registro com o nível novo ----
  put(base({ nv: { carga: 6 }, falta: {} })); j = await abrir(); U5 = await j.mod('upgrades');
  U5.raise(j.g.state, 'velocidade');
  j.g.state.emit('padBought', { id: 'carga', lv: 4, max: false, label: 'MOCHILA', pos: j.g.config.padSlots[5], unlock: [] });
  const L5 = await j.mod('log'), texto = L5.text();
  check('relatório mostra o nível novo e guarda na escala antiga', texto.includes('MOCHILA Nv4') && !texto.includes('MOCHILA Nv8') && j.s.snapshot().reg.e.some(e => e[0] === 'carga:8') && texto.includes('Níveis comprados: 4 (viajar: 48)'), texto.slice(0, 900));
  j.g.player.group.position.set(j.g.config.padSlots[5].x, 0, j.g.config.padSlots[5].z + 1.2); passos(j, 0.2);
  check('cartão da melhoria com x/5', /MOCHILA · Nv 3→4/.test(j.w.document.getElementById('melhoria').textContent), j.w.document.getElementById('melhoria').textContent);
  await fechar(j);

  // ---- 26. as de 5 níveis não encarecem as outras; preço que caiu abaixo do já pago devolve a sobra ----
  put(base({ money: 1000, village: 0, pais: 'geleira', destinos: {}, nv: { carga: 8, velocidade: 10, caixa: 10, carregador: 10, lenhador: 10, preco: 2, forno: 2 }, falta: { preco: [100, 5000], forno: [900, 1000], carga: [500, 900] } }));
  j = await abrir(); let U8 = await j.mod('upgrades'); j.s.save(); d = stored();
  const pago8 = (s, i) => (s.falta[i] ? s.falta[i][1] - s.falta[i][0] : 0);
  const tudo8 = s => s.money + Object.keys(s.falta).reduce((a, i) => a + pago8(s, i), 0);   // bolso + pago pela metade
  const preco8 = U8.cost(U8.def('preco'));
  check('preço caiu abaixo do pago: sobra volta em moedas, falta 1, nível igual', preco8 < 4901 && d.falta.preco[0] === 1 && d.falta.preco[1] === preco8 && d.money === 1000 + 4900 - (preco8 - 1) && tudo8(d) === 6400 && d.nv.preco === 2, { preco8, money: d.money, falta: d.falta });
  check('pagos abaixo do preço ficam iguais', pago8(d, 'forno') === 100 && pago8(d, 'carga') === 400, d.falta);
  const nice8 = v => { const q = 10 ** Math.max(0, Math.floor(Math.log10(v)) - 1); return Math.round(v / q) * q; };
  const velho8 = (id, L, n) => nice8(U8.def(id).base * j.g.config.upgradeGrowth ** L * U8.pace(n));
  check('preço das cinco não mudou; o das outras ignora as cinco', U8.cost(U8.def('carga')) === velho8('carga', 8, U8.altura()) + velho8('carga', 9, U8.altura() + 1) && preco8 === velho8('preco', 2, j.g.config.paceFactor * 4), { carga: U8.cost(U8.def('carga')), altura: U8.altura(), preco8 });
  const foto8 = s => JSON.stringify([s.money, s.nv, s.falta, s.stars]), f8 = foto8(d);
  j = await recarregar(j); j.s.save(); j = await recarregar(j); j.s.save();
  check('reabrir duas vezes: a sobra não é devolvida de novo', foto8(stored()) === f8, { f8, agora: foto8(stored()) });
  U8 = await j.mod('upgrades'); U8.raise(j.g.state, 'carga'); const semCinco = U8.cost(U8.def('preco')); U8.raise(j.g.state, 'forno');
  check('comprar uma das cinco não encarece; comprar outra encarece', semCinco === preco8 && U8.cost(U8.def('preco')) > preco8, { preco8, semCinco, depois: U8.cost(U8.def('preco')) });
  await fechar(j);
  if (temAntes) {
    put(d);
    const k8 = await abrir('_antes/'); k8.s.save(); const v8 = stored(); k8.s.clearSave(); k8.f.remove(); frames.delete(k8.f);
    put(v8); j = await abrir(); j.s.save();
    check('versão antiga grava por cima: nada se perde nem duplica', tudo8(v8) === 6400 && tudo8(stored()) === 6400 && foto8(stored()) === f8, { v8: tudo8(v8), agora: tudo8(stored()), f8, b: foto8(stored()) });
    await fechar(j);
  }
}

try { await rodar(); } catch (e) { check('teste terminou', false, String(e.stack || e)); }
for (const f of frames) { f.contentWindow.__save?.clearSave(); f.remove(); }
mine().forEach(k => localStorage.removeItem(k));
for (const [k, v] of Object.entries(kept)) localStorage.setItem(k, v);
delete window.__savesDoTeste;
window.__saveTest = { ok: casos.every(c => c[1]), falhas: casos.filter(c => !c[1]), casos };
console.log(window.__saveTest.ok ? `test-save: ${casos.length} casos, todos passaram` : `test-save: ${window.__saveTest.falhas.length} de ${casos.length} FALHARAM`, window.__saveTest.falhas);
