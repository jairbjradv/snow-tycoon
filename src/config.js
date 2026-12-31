// Todos os números ajustáveis do jogo.
const dec = v => String(Math.round(v * 100) / 100).replace('.', ',');
export const config = {
  playerSpeed: 5.5,
  playerTurnRate: 14,       // suavização da rotação (1/s)
  playerBobAmp: 0.05,
  playerBobFreq: 12,
  playerWaddle: 0.13,       // gingado lateral ao andar (rad)
  playerStart: { x: -6.2, z: -7.4 },   // mais perto do tanque: a seta do tutorial já aparece na tela (retrato)

  carryCap: 10,
  stackItemHeight: 0.13,    // altura de cada peixe empilhado nas costas
  stackBackOffset: 0.46,    // distância atrás do jogador
  stackBaseY: 0.5,
  stackSway: 0.03,          // balanço lateral da pilha ao andar
  stackColumnGap: 0.31,     // distância entre colunas quando há mais de um tipo nas costas
  stackMultiBackOffset: 0.56,   // com colunas, peixes/toras apontam para trás: afasta para não furar o corpo
  // uma coluna por tipo, nesta ordem (esquerda -> direita): rótulo e cor no HUD e no selo
  stackKinds: { raw: ['CRU', '#1d7f96'], money: ['MOEDAS', '#8a5a00'], cooked: ['COZIDO', '#c2561a'], wood: ['LENHA', '#7a4a30'] },

  world: {
    sizeX: 60, sizeZ: 62,   // chão (centrado em cx, cz)
    cx: 0, cz: -6,
    snowColor: 0xb6d3f7,    // neve fria lá fora: contrasta com o deck quente
    skyColor: 0xcfe3f2,
    floorColor: 0xc98f55,   // deck de madeira mel do restaurante
    plank: true,            // piso de tábuas (só na vila inicial; village.js desliga nas outras)
    fenceColor: 0x5b6784,   // pedra da mureta
    contrast: { hemi: 0.8, sun: 1.25 },   // multiplica as luzes de qualquer vila: menos luz chapada, sombra mais marcada
    // cobertura (neve) da mureta, barracas e lenha; manchas/riscos do piso; água e borda do buraco de pesca
    capColor: '#f4fbff', patch: 'rgba(240,252,255,.5)', crack: 'rgba(232,255,255,.45)', edge: '244,251,255',
    water: ['#06203a', '#13577a'], rim: ['#8fdcea', '#f4fbff', '#d6ecfa'], stars: true, tint: true,   // tint = reflexo da aurora ao longe
    // céu (topo -> horizonte), névoa, força da aurora, manchas do chão e luzes (cada vila pode trocar)
    sky: ['#0d1638', '#1f2f66', '#4a6aa8', '#b9e6ea', '#d8f0f4'],
    fogColor: 0xc4e2ee,
    auroraBoost: 1,
    floorSpots: ['150,90,45', '255,222,170'],
    light: { sky: 0xd8f0ff, ground: 0x9fa8d0, hemi: 1.35, sun: 0xfff0dc, sunPower: 2.1 },
    // área do restaurante cercada (centro x,z e tamanho): precisa caber as filas e o campo de melhorias (ao norte)
    restaurant: { x: 0, z: -8.25, w: 36, d: 36.5 },
    fenceGate: 5,           // largura das aberturas na cerca frontal (sul)
    fenceGateXs: [11, -5.5],
    fenceGateEast: { z: -16.5, w: 5 },   // passagem na cerca leste (entrada da multidão vermelha)
    fenceGateWest: { z: -5.4, w: 5 },    // passagem na cerca oeste (entrada da multidão verde-musgo)
  },

  camera: {
    fov: 50,
    pitchDeg: 58,
    distance: 14.8,
    portraitZoom: 0.84,     // celular em pé: chega mais perto, para os bichos aparecerem maiores (1 = enquadramento largo)
    expandZoom: 1.14,       // afastamento da câmera após a expansão
    expandZoom2: 1.22,      // e após a 2ª expansão (4ª multidão)
    lerp: 4,                // velocidade do seguimento
    shakeTime: 0.3,         // shake ao comprar (curto; a câmera mais próxima amplifica)
    shakeAmp: 0.12,
  },

  input: {
    joystickRadius: 55,
    deadzone: 0.12,
  },

  // ---- Cadeia: tanque -> CRU -> chef -> COZIDO -> bandeja -> clientes ----
  fishTakeInterval: 0.15,   // s entre peixes pegos (tanque / plataforma cozido)
  deliverInterval: 0.15,    // s entre peixes descarregados (CRU / bandeja)
  fishFlyTime: 0.3,         // duração do voo de cada peixe
  cookTime: 1.4,          // s que o chef cozinha cada peixe

  // stockMax/regen: estoque do tanque (peixes) e recarga base (peixes/s); pads 'pesca' multiplicam, 'pescador' soma
  tank: { x: -12, z: -9.5, w: 5, d: 6, fishCount: 180, stockMax: 24, regen: 0.3,
          zone: { x: -8.3, z: -9.5, radius: 1.9 } },

  // ---- Matérias-primas dos países (crops.js; a receita de cada um está em villages.list[].recipe) ----
  // cada prato usa 1 peixe + 1 de cada matéria-prima; como o peixe, cada item colhido é uma unidade na bancada.
  // max = o que o jogador pode deixar de cada uma na bancada; start = destino novo; regrow = s para uma planta rebrotar
  // (encurta se preciso, para os canteiros darem sempre `supply` vezes o que o tanque dá de peixe).
  // Ajudantes: o carregador busca peixe e matérias-primas; a lontra do pescador só colhe, com a carga e o passo do
  // carregador no nível de quem a trouxe. Eles mantêm de cada item o mesmo que de peixe (rawLimit).
  crops: {
    max: 80, start: 0, regrow: 6, supply: 1.4, cols: 5, rows: 3, takeMul: 0.7,   // takeMul: colher é mais rápido que pescar
    spots: [{ x: -2.1, z: -16.4 }, { x: 2.3, z: -16.4 }], radius: 1.7,   // canteiros atrás dos fogões
    helper: { home: { x: 2.8, z: -18.9 }, drop: { x: -2.1, z: -9.3 }, loadStep: 0.12, dropStep: 0.1 },
    // tool: ferramenta na mão do pinguim (models.makeTool); water = canteiro alagado
    kinds: {
      trigo:   { name: 'trigo',   verb: 'colha', tool: 'foice',  emoji: '🌾', color: '#9a6e08' },
      cana:    { name: 'cana',    verb: 'corte', tool: 'facao',  emoji: '🎋', color: '#3f8a34' },
      arroz:   { name: 'arroz',   verb: 'colha', tool: 'foice',  emoji: '🍚', color: '#6f7a2a', water: true },
      alga:    { name: 'alga',    verb: 'puxe',  tool: 'gancho', emoji: '🌿', color: '#1f6a55', water: true },
      tomate:  { name: 'tomate',  verb: 'colha', tool: 'cesta',  emoji: '🍅', color: '#b8321f' },
      milho:   { name: 'milho',   verb: 'colha', tool: 'cesta',  emoji: '🌽', color: '#a86c00' },
      pimenta: { name: 'pimenta', verb: 'colha', tool: 'cesta',  emoji: '🌶️', color: '#8f1d2c' },
    },
  },

  // ---- Ajudantes (melhorias 'pescador' e 'carregador'; lógica em helpers.js) ----
  helpers: {
    fisher: { x: -15.1, z: -9.5, regen: 0, toss: [0.45, 2.5] },   // toss: intervalo mín/máx (s) entre os peixes que ela joga no buraco                    // borda oeste do tanque; regen soma ao do tanque (tabela da melhoria)
    // homes/drops: um ponto por carregador (afastados para não se sobreporem); count/cap/speed vêm da melhoria
    carrier: { homes: [{ x: -8.7, z: -7.9 }, { x: -7.3, z: -6.9 }], drops: [{ x: -5.7, z: -7.9 }, { x: -2.1, z: -8.2 }], count: 0, speed: 3.6, cap: 5, loadStep: 0.12, dropStep: 0.1, wobble: 0.35 },
  },

  // ---- Pedidos (peixes por cliente) e VIP ----
  // pesos de [1, 2, 3 peixes] em demand.bands; bonus = multiplicador do total por tamanho do pedido
  orders: { bonus: [1, 1.2, 1.5] },
  vip: { chance: 0.04, mult: 5, color: 0xffc800, hatColor: 0xfff0a0, scale: 1.12 },

  // ---- Tema "Bichos do gelo": cores próprias dos personagens e do cenário (malhas em models.js) ----
  theme: {
    penguin: { coat: '#24395c', belly: '#fff3df', beak: '#ff8a5b', foot: '#f27c4a', cheek: '#ff9fae', beanie: '#f4b83a', band: '#1f9c94', scarf: '#e4546f' },
    walrus: { hide: '#9a6b62', muzzle: '#d9ab9b', whisker: '#f2e3cc', tusk: '#fff6dc', apron: '#1f8f98', pocket: '#ff8a5b', cap: '#ff7759' },
    otter: { fur: '#7a5038', face: '#e9cfa8', tail: '#65402d', vestCarrier: '#ff7759', vestFisher: '#1f9c94', vestLumber: '#7a5bd0', hat: '#f4b83a' },
    customer: { penguin: '#3f4a72', penguinBelly: '#f6efe2', seal: '#9fb0c2', sealLight: '#dbe4ee', bear: '#f1e6d2', bearLight: '#fff8ea', crown: '#ffc52e' },
    // cachecol de cada fila (índice = crowds[].palette), também usado no toldo da barraca
    scarves: [
      ['#12a5c4', '#1593b4', '#27b7d2'],   // turquesa
      ['#f29b1f', '#e88c14', '#ffae35'],   // tangerina
      ['#df3f6e', '#cb3462', '#ec5580'],   // framboesa
      ['#7d55d0', '#6d47bd', '#9068df'],   // violeta
    ],
    coin: { gold: '#ffcb3d', rim: '#c8860f', shine: '#fff0a8' },
    title: { y: 7, z: 11, lookY: 2.6, lookZ: -20, blend: 0.9 },   // câmera da tela de título (mostra céu, iglus) e transição
  },

  // ---- Nível do restaurante: renda acumulada (state.totalEarned) -> nível; cada nível +% no preço e decoração ----
  levels: [0, 1000, 4500, 12000, 27000, 60000],
  levelPriceBonus: 0.15,

  // ---- Desafio 1: paciência do 1º de cada fila + reputação (1..5 estrelas) ----
  patience: {
    unlockPads: 3,          // nº de níveis comprados para os clientes passarem a ter paciência
    start: 130, perLevel: 5, perPad: 0.5, min: 60,   // s = max(min, start - perLevel*(nível-1) - perPad*(níveis-unlockPads))
    fastFrac: 0.5,          // atendido usando até esta fração da paciência = "rápido"
    repStart: 3, gainFast: 0.04, gainOk: 0.01, loss: 0.3,   // estrelas por pedido / por cliente que desiste
    priceMul: [0.8, 0.9, 1.0, 1.15, 1.3],            // preço de venda com 1..5 estrelas (interpolado)
    angryEmoji: '😡',
  },

  // ---- Desafio 2: lenha (liberada com o pad 'oven'); cada forno tem sua reserva ----
  wood: {
    max: 14, start: 10, perBatch: 0.5,              // toras por forno / gastas a cada fornada
    takeInterval: 0.12, dropInterval: 0.12,
    pile: { x: -7.0, z: -12.4, radius: 1.5 },
    zoneDz: 0.4, zoneRadius: 1.6,                   // zona de entrega diante de cada forno
    helper: { home: { x: -8.2, z: -12.8 }, speed: 3.8, cap: 6, loadStep: 0.15, dropStep: 0.12 },   // pad 'lenhador'
  },

  // ---- Desafio 3: cozido parado estraga ----
  spoil: { minPads: 3, limit: 24, delay: 12, interval: 1.2 },   // acima de `limit` por `delay` s perde 1 a cada `interval` s

  // ---- Desafio 4: missões com tempo ----
  // cada missão cumprida alonga a seguinte (alvo maior), aperta o fator e aumenta o intervalo. Prêmio em segundos de renda.
  missions: {
    unlockPads: 4, firstDelay: 30, gap: 120, gapStep: 20, gapMax: 360,
    reward: 30,                       // s de renda atual
    timeStep: 6, timeMax: 2,          // +6 s de duração por missão cumprida, até 2x
    factor: 0.75, factorStep: 0.03, factorMax: 0.95,   // meta = produção do último 1,5 min x duração x fator (sempre alcançável)
    window: 90,
    serve: { time: 60, min: 8, max: 600 },
    orders: { time: 60, min: 4, max: 300 },
    vip: { time: 90, count: 3, countMax: 6 },   // promove clientes das filas a VIP (+1 a cada 3 cumpridas)
    keep: { time: 90 },
  },

  // indicador do gargalo (gargalo.js): amostra a cada `every` s, média móvel `smooth`, aparece acima de `show`
  bottleneck: { every: 0.5, smooth: 0.12, show: 0.4, hide: 0.2 },

  // toasts mostrados só na 1ª vez que cada desafio aparece
  tips: {
    pace: 'Cada nível comprado encarece um pouco os outros: escolha bem!',
    patience: 'Clientes têm paciência! Atenda antes da barra zerar para ganhar estrelas.',
    wood: 'O forno queima lenha! Pegue toras na pilha e leve até ele.',
    spoil: 'Peixe cozido parado estraga! Leve logo às barracas.',
    mission: 'Missão! Cumpra no tempo e ganhe um prêmio.',
    vila: 'Níveis suficientes para viajar! Use o botão de baixo.',
    full: 'Barracas cheias! Os chefs descansam até esvaziar.',
  },
  tipTime: 4.5,
  rawPad:    { x: -4,  z: -9, size: 2.6, radius: 1.5 },   // bancada quadrada dos ingredientes (peixe e receita do país)
  cookedPad: { x: 0.5, z: -9, size: 2.4, radius: 1.5, displayMax: 60 },   // cozido em torre laranja
  rawLimit: 12,             // acima disto a bancada fica vermelha (os ajudantes param aqui)
  towerStep: 0.1,           // altura entre peixes na torre de cozidos

  // esteira (pad 'belt'): peixes andam sozinhos do tanque até a bancada; nos países, `crops` traz também o que vem dos canteiros
  // lift: altura da esteira acima do chão (fica mais alta que a mesa, o peixe cai nela)
  conveyor: { path: [{ x: -9.4, z: -9 }, { x: -5.4, z: -9 }], lift: 0.5, speed: 2.6, interval: 1.4, hazardInterval: 0.6, hazardSpeed: 4,
    crops: { path: [{ x: 0.1, z: -15.4 }, { x: 0.1, z: -10.3 }, { x: -2.8, z: -10.3 }], width: 0.8 } },
  // queda do fim da esteira até a bancada
  table: { fallTime: 0.35, fallArc: 0.3 },

  // esteiras de servir (pads 'serve' / 'serve2'): cozido -> bandeja de cada multidão (índice = config.crowds)
  // path[0] = ponto onde o peixe sai da plataforma COZIDO; o último ponto encosta na bandeja
  serve: {
    rate: 1.1, hazardRate: 2.2,       // peixes/s por esteira
    speed: 3.2, hazardSpeed: 5.2,     // u/s
    hopTime: 0.22, dropTime: 0.25,    // pulo da plataforma até a esteira / queda na bandeja
    belts: [
      [{ x: 2.3, z: -8.6 }, { x: 4.2, z: -8.6 }],                                                          // azul: reta
      [{ x: 0.5, z: -7.3 }, { x: 0.5, z: -3.5 }, { x: -1.45, z: -3.5 }],                                   // amarela: L
      [{ x: 2.3, z: -10.4 }, { x: 6.2, z: -10.4 }, { x: 6.2, z: -16.5 }, { x: 8.15, z: -16.5 }],           // vermelha: contorna bandeja azul
      [{ x: -0.9, z: -7.6 }, { x: -3.4, z: -7.6 }, { x: -3.4, z: -5.4 }, { x: -5.7, z: -5.4 }],            // verde-musgo: sai pelo oeste da plataforma, desce e vai à bandeja
    ],
  },

  chef: {
    speed: 6.5,
    batch: 3,               // peixes que o chef cozinha de uma vez
    turnRate: 12,
    // um ponto de trabalho por chef (lado a lado, sem sobrepor); atrás da mesa (tampo vai até z=-9.8)
    rawStands:    [{ x: -4.7, z: -10.6 }, { x: -3.0, z: -10.6 }],
    cookedStands: [{ x: -0.7, z: -11.1 }, { x: 1.4, z: -11 }],
    // uma fogueira (ou forno) por chef
    fires: [{ x: -3.8, z: -13.6 }, { x: 1.4, z: -13.6 }],
    fireStandDx: 1.8,       // o chef fica ao lado (+x) da fogueira para ela aparecer da câmera
    fireStandDz: 0.6,       // e um pouco à frente (+z)
    checkTime: 0.9,         // s do check verde ao receber peixe
  },

  // ---- Multidões (cada uma com bandeja, fila serpentina e zona de notas no chão) ----
  // queue: origem do slot 0 (3,4 abaixo do centro da barraca: de frente para o balcão, com um corpo de folga), dx/dz = sentido ao longo da coluna, sx/sz = passo entre colunas; exit: caminho de saída até fora do portão
  crowds: [
    { id: 'blue', palette: 0, active: true,
      tray: { x: 5.3, z: -9, radius: 1.5, displayMax: 12 },
      queue: { x: 5.3, z: -5.6, dx: 0, dz: 1, sx: 1, sz: 0, perCol: 10, cols: 3 },
      exit: [{ x: 7.3, z: -5.2 }, { x: 7.3, z: 6 }, { x: 10.8, z: 9 }, { x: 11, z: 14 }],
      spawn: { x: 11, z: 14 }, cash: { x: 3.3, z: -6.6 } },
    { id: 'yellow', palette: 1, active: true,
      tray: { x: -2.5, z: -3.5, radius: 1.5, displayMax: 12 },
      queue: { x: -2.5, z: -0.1, dx: 0, dz: 1, sx: -1, sz: 0, perCol: 10, cols: 3 },
      exit: [{ x: -4.3, z: -0.4 }, { x: -4.3, z: 10 }, { x: -5.5, z: 14 }],
      spawn: { x: -5.5, z: 14 }, cash: { x: -0.4, z: -1.3 } },
    { id: 'red', palette: 2, active: false,   // abre com o pad 'expand'
      tray: { x: 9.2, z: -16.5, radius: 1.5, displayMax: 12 },
      queue: { x: 9.2, z: -13.1, dx: 0, dz: 1, sx: 1, sz: 0, perCol: 10, cols: 3 },
      exit: [{ x: 11.2, z: -14.2 }, { x: 17.6, z: -15.2 }, { x: 19.8, z: -16 }],
      spawn: { x: 19.5, z: -16.5 }, cash: { x: 4.8, z: -14.5 } },   // fora da esteira de servir (x=6,2)
    { id: 'moss', palette: 3, active: false,   // abre com o pad 'expand2' (oeste, entra pela cerca oeste)
      tray: { x: -6.8, z: -5.4, radius: 1.5, displayMax: 12 },
      queue: { x: -6.8, z: -2, dx: 0, dz: 1, sx: -1, sz: 0, perCol: 10, cols: 3 },
      exit: [{ x: -8.6, z: -2.8 }, { x: -17, z: -4.6 }, { x: -19.8, z: -5.4 }],   // sai pelo oeste
      spawn: { x: -19.8, z: -5.4 }, cash: { x: -6.6, z: -7.9 } },
  ],
  rowSpacing: 1.0, colSpacing: 1.15,
  // filas vivas: jitter = desalinhamento por cliente; waveDelay = s de atraso por posição (avanço em onda);
  // os frontCount primeiros andam a headSpeed (mantém o ritmo de venda), o resto devagar (até 2x se ficar para trás)
  queue: { jitter: 0.12, waveDelay: 0.2, stepSpeed: 1.0, headSpeed: 2.2, frontCount: 2, walkSpeed: 2.2, exitSpeed: 2.2,
           stepFreq: 7.5, hop: 0.09, roll: 0.09, swayFreq: 1.6, sway: 0.03,
           fishY: 0.66, fishFwd: 0.36, fishScale: 0.75 },   // peixe nas mãos de quem sai (x config.scale.customer)
  customerSpawnInterval: 4,     // s entre chegadas no mapa todo (cada multidão espera isto x nº de multidões abertas)
  spawnJitter: 0.25,            // variação aleatória do intervalo (+-25%)
  maxQueue: 6,              // por multidão; a melhoria CLIENTES sobe até demand.queueCap
  queueStart: 4,            // clientes já na fila ao iniciar (por multidão)
  serveTime: 0.35,          // s entre atendimentos quando há peixe na bandeja
  salePrice: 14,
  bubbleCount: 5,           // balões de peixe nos primeiros N de cada fila
  emojiSlots: [1, 3, 5],    // posições da fila que reagem com a fila sem peixe
  emojis: ['😠', '😮‍💨', '🤬'],
  impatientTime: 4,         // s sem peixe até aparecerem emojis
  alertTime: 1.5,           // s sem peixe até a bandeja piscar vermelho

  // ---- Dinheiro: venda -> baú da barraca -> pilha nas costas (ou caixa registradora) -> pads ----
  moneyCap: 40,             // máx. de notas na torre do jogador
  moneyItemHeight: 0.085,
  moneyScale: 0.6,
  // baú: max = moedas em voo desenhadas; maxCoins = moedas que saem de um baú cheio; lidTime = s que a tampa fica aberta
  chest: { max: 150, collectRadius: 1.3, interval: 0.05, flyTime: 0.3, flyIn: 0.4, arc: 0.6, mouthY: 0.55, maxCoins: 12, lidTime: 0.35, spray: 5, sprayVip: 14, sprayMax: 48 },   // spray: moedas só de enfeite em cada venda
  // caixa registradora (melhoria 'caixa'; intervalos na tabela dela); autoCoins = moedas voando por baú
  register: { x: 2.9, z: -2.6, autoCoins: 4, flyTime: 0.6, arc: 1.6, stagger: 0.07,
    // atendente ao lado oeste do balcão: posição relativa à caixa, giro (rad), escala; vest = colete e boné; cheer = s comemorando
    clerk: { x: -0.9, z: 0.2, ry: 0.65, scale: 1.05, vest: '#7a4fd0', typeSpeed: 16, cheer: 0.7 } },
  payFlyTime: 0.35,         // nota voando da torre até o pad
  floatText: { delay: 0.25 },       // s sem coletar até mostrar o "+$"

  // ---- Melhorias: os mestres ficam em fila junto à cerca de cima (pads.js; efeitos em upgrades.js) ----
  padRadius: 1.15,          // distância do ponto de pagar para começar
  padDwell: 0.45,           // s parado em cima antes de começar a pagar (atravessar o campo não gasta nada)
  padInfoRadius: 1.7,       // a partir daqui aparece o cartão com a frase do efeito
  padPayRate: 40,           // $ debitados por segundo (mínimo)
  padPayTime: 3,            // s no máximo para quitar um nível caro (nunca abaixo de padPayRate)
  // onde parar para pagar, de oeste para leste (slot = posição na fila: as primeiras compras ficam no meio, mais perto da cozinha); o bicho e o totem ficam atrás, na cerca
  padSlots: Array.from({ length: 15 }, (_, i) => ({ x: -16.5 + i * 33 / 14, z: -24.15 })),

  // Preço do nível L -> L+1 = base * upgradeGrowth^L (ou costs[L]). As tabelas têm o valor do nível 0 até o máximo.
  // peso: 2 = melhoria de 5 níveis; cada um vale 2 dos antigos (efeito do antigo 2k, preço = os dois somados). "Altura" é o
  // total de níveis na escala antiga (cada um conta `peso`): manda no ritmo (preços, demanda) e é o que o save guarda.
  // need[n] = o que falta para poder comprar o nível n: ['buys', total de níveis, altura] (vale o que vier primeiro) ou
  // [id, nível de outra melhoria]
  upgradeGrowth: 1.35,    // preço do nível seguinte de uma mesma melhoria
  paceFactor: 1.2,        // as de `peso` não encarecem as outras; nas outras, a altura das demais vale isto
  // ritmo: multiplicador de TODOS os preços pelo total de níveis comprados [altura, x] (interpolado; além do último, segue a curva)
  pace: [[0, 1.6], [2, 3], [6, 4.2], [12, 4.9], [24, 6.2], [36, 7.2], [48, 9], [60, 13], [72, 21], [90, 32]],
  upgrades: [
    { id: 'carga', slot: 5, icon: 'stack', label: 'MOCHILA', does: 'VOCÊ LEVA MAIS', base: 140,
      peso: 2, carry: [10, 16, 20, 24, 28, 33], interval: [0.15, 0.127, 0.108, 0.092, 0.078, 0.066],
      text: (u, n) => `Leva ${u.carry[n]} nas costas e pega mais depressa.` },
    { id: 'velocidade', slot: 6, icon: 'chevron', label: 'VELOCIDADE', does: 'VOCÊ CORRE MAIS', base: 190,
      peso: 2, speed: [1, 1.15, 1.27, 1.39, 1.5, 1.62],
      text: (u, n) => `Você anda ${Math.round((u.speed[n] - 1) * 100)}% mais rápido.` },
    { id: 'pesca', slot: 4, icon: 'rod', label: 'ISCA', does: 'MAIS PEIXE NO BURACO', base: 160,
      regen: [1, 1.4, 1.85, 2.35, 2.9, 3.5, 4.2, 5, 5.9, 6.9, 8], stock: [24, 30, 36, 42, 48, 54, 60, 66, 72, 76, 80],
      text: (u, n, c) => `O buraco ganha ${dec(c.tank.regen * u.regen[n])} peixes por segundo e guarda ${u.stock[n]}.` },
    { id: 'forno', slot: 7, icon: 'oven', label: 'FORNO', does: 'COZINHA MAIS RÁPIDO', base: 300,
      cook: [1.4, 0.9, 0.76, 0.66, 0.58, 0.52, 0.46, 0.41, 0.37, 0.33, 0.29], batch: [3, 3, 3, 4, 4, 4, 5, 5, 6, 6, 7], wood: [14, 14, 16, 18, 20, 22, 24, 26, 28, 30, 32],
      text: (u, n) => (n === 1 ? 'Vira forno: assa mais rápido, mas queima lenha.' : `Lotes de ${u.batch[n]}, prontos em ${dec(u.cook[n])} s.`) },

    { id: 'clientes', slot: 8, icon: 'crowd', label: 'CLIENTES', does: 'CHEGA MAIS CLIENTE', base: 220,
      rate: [1, 1.08, 1.16, 1.24, 1.32, 1.4, 1.48, 1.56, 1.64, 1.72, 1.8], queue: [6, 6, 7, 7, 8, 8, 9, 9, 9, 10, 10],
      text: (u, n) => `Chegam ${Math.round((u.rate[n] - 1) * 100)}% mais clientes; fila de até ${u.queue[n]}.` },
    { id: 'preco', slot: 3, icon: 'money', label: 'PREÇO', does: 'VENDE MAIS CARO', base: 240,
      mul: [1, 1.11, 1.22, 1.34, 1.47, 1.61, 1.76, 1.92, 2.1, 2.3, 2.5],
      text: (u, n) => `Cada venda vale ${Math.round((u.mul[n] - 1) * 100)}% a mais.` },
    // intervals: s entre coletas em cada nível (índice 0 = nível 1)
    { id: 'caixa', slot: 9, icon: 'register', label: 'CAIXA', does: 'PEGA MOEDAS SOZINHO', base: 450,
      peso: 2, intervals: [8.5, 5.8, 4.2, 2.9, 2], need: { 1: [['buys', 5, 6]] },
      text: (u, n) => `Recolhe os baús sozinha a cada ${dec(u.intervals[n - 1])} s.` },
    { id: 'chef2', slot: 11, icon: 'chef', label: '2º CHEF', does: 'MAIS UM COZINHEIRO', costs: [700], need: { 1: [['forno', 3]] },
      text: () => 'Mais um cozinheiro: dobra o preparo.' },

    { id: 'pescador', slot: 2, icon: 'rod', label: 'PESCADOR', does: 'ENCHE O BURACO', base: 500, need: { 1: [['pesca', 2]] },
      add: [0, 0.4, 0.6, 0.8, 1.05, 1.3, 1.6, 1.9, 2.25, 2.6, 3],
      text: (u, n) => `${n === 1 ? 'Contrata uma lontra: ' : ''}+${dec(u.add[n])} peixes por segundo no buraco. Não leva peixe até você.` },
    { id: 'carregador', slot: 1, icon: 'helper', label: 'CARREGADOR', does: 'LEVA PEIXE À BANCADA', base: 700, need: { 1: [['buys', 8, 10]] },
      peso: 2, count: [0, 1, 1, 2, 2, 2], cap: [0, 5, 7, 8, 10, 12], speed: [0, 3.6, 4.2, 5.1, 5.7, 6.4],
      text: (u, n) => (n === 1 ? `Contrata: leva o peixe cru, ${u.cap[1]} por viagem.` : n === 3 ? 'Entra o 2º carregador!' : `${u.cap[n]} peixes por viagem e passo mais rápido.`) },
    { id: 'lenhador', slot: 10, icon: 'helper', label: 'LENHADOR', does: 'BUSCA LENHA SOZINHO', base: 400, need: { 1: [['forno', 1]] },
      peso: 2, cap: [0, 5, 7, 9, 11, 14], speed: [0, 3.5, 4.1, 4.7, 5.3, 6],
      text: (u, n) => `${n === 1 ? 'Contrata: ' : ''}leva ${u.cap[n]} toras por viagem ao forno.` },
    { id: 'esteira', slot: 12, icon: 'belt', label: 'ESTEIRA', does: 'PEIXE CRU VAI SOZINHO', costs: [350, 900], need: { 1: [['buys', 3, 4]], 2: [['buys', 17, 22]] },
      text: (u, n) => (n === 1 ? 'O peixe cru vai sozinho ao chef.' : 'Esteira de peixe cru mais de 2x mais rápida.') },

    { id: 'servir', slot: 13, icon: 'belt', label: 'SERVIR', does: 'COMIDA VAI PRA BARRACA', costs: [700, 1500], need: { 1: [['buys', 22, 28]], 2: [['buys', 28, 36]] },
      text: (u, n) => (n === 1 ? 'O cozido vai sozinho às barracas.' : 'Esteiras de servir 2x mais rápidas.') },
    // cap/speed por nível; com a esteira de servir ele fica na barraca (upgrades.lock não deixa comprar à toa)
    { id: 'atendente', slot: 14, icon: 'helper', label: 'ATENDENTE', does: 'SERVE ATÉ A ESTEIRA', costs: [500, 1200], need: { 1: [['buys', 6, 8]], 2: [['buys', 22, 28]] },
      cap: [0, 3, 6], speed: [0, 3.4, 4.8],
      text: (u, n) => `${n === 1 ? `O bicho de cada barraca busca a comida na mesa pronta, ${u.cap[1]} por viagem.` : `${u.cap[n]} por viagem e passo mais rápido.`} Até chegar a esteira de SERVIR.` },
    { id: 'fila', slot: 0, icon: 'x', label: 'NOVA FILA', does: 'ABRE OUTRA FILA', costs: [650, 1700], need: { 1: [['clientes', 2]], 2: [['clientes', 5]] },
      text: (u, n) => `Abre a ${n + 2}ª fila: chegam 25% mais clientes.` },
  ],

  // ---- Atendentes: um bicho em cada barraca (attendants.js), na ordem de `crowds` ----
  // spots = onde ele fica (ao lado da barraca, na boca da esteira de servir); picks = onde pega na mesa pronta
  attendants: {
    spots: [{ x: 3.85, z: -9.7 }, { x: -1.0, z: -4.2 }, { x: 7.75, z: -17.2 }, { x: -5.35, z: -6.2 }],
    picks: [{ x: 2.0, z: -8.3 }, { x: 0.1, z: -7.4 }, { x: 2.0, z: -9.8 }, { x: -1.1, z: -8.1 }],
    scale: 1.2, keep: 4, loadStep: 0.1, dropStep: 0.1, throwTime: 0.3, hopTime: 0.35,
    sit: 0.26,       // quanto o atendente afunda ao sentar
    beltHold: 0.5,   // s: ainda mexe os braços entre um peixe e outro na esteira
    // quem atende enquanto o jogador não tem (ou não escolhe) um avatar do álbum
    looks: [
      { id: 'tico',  name: 'Tico',  species: 'penguin', coat: '#2f6f8f', belly: '#eef7fb', scarf: '#ff9d3b', acc: 'flower',   accColor: '#ff9d3b' },
      { id: 'lua',   name: 'Lua',   species: 'seal',    coat: '#8b93b8', belly: '#eceefa', scarf: '#f2c230', acc: 'bow',      accColor: '#f2c230' },
      { id: 'nico',  name: 'Nico',  species: 'bear',    coat: '#7a5a48', belly: '#e9d3bd', scarf: '#e4475f', acc: 'earmuffs', accColor: '#e4475f' },
      { id: 'pingo', name: 'Pingo', species: 'penguin', coat: '#3f7a4a', belly: '#f1f8ea', scarf: '#b25fd0', acc: 'pompom',   accColor: '#b25fd0' },
    ],
  },

  // ---- Demanda: cresce com o que se compra (altura), nunca com o tempo ----
  // rate x chegada de clientes; orders = pesos de pedidos de [1, 2, 3 peixes]
  demand: {
    bands: [
      { at: 0, rate: 1, orders: [70, 22, 8] }, { at: 5, rate: 1.25, orders: [62, 27, 11] }, { at: 12, rate: 1.55, orders: [52, 32, 16] },
      { at: 22, rate: 1.85, orders: [42, 36, 22] }, { at: 35, rate: 2.15, orders: [34, 39, 27] }, { at: 52, rate: 2.8, orders: [28, 40, 32] },
      { at: 75, rate: 3.6, orders: [20, 40, 40] },
    ],
    orders: null,         // país com pedidos próprios (México) troca os pesos de todas as faixas
    perQueue: 0.25,       // cada fila além das 2 primeiras traz +25% de clientes
    queueCap: 10,         // teto de clientes por fila: a fila nunca vira um amontoado
    tip: 'A fama cresceu! Chegam mais clientes e os pedidos aumentam.',
  },
  // viajar: total de níveis comprados no destino mais adiante (a caixa e o resto contam igual), ou a altura antiga (`altura`),
  // o que vier primeiro: quem já podia viajar continua podendo.
  // away: destino deixado com ajudantes junta `factor` da renda que tinha, por tempo real, no máximo por maxSeconds
  // (10% por até 2 h = no máximo 12 min de renda jogando, por destino); entra no caixa dele na volta
  travel: { levels: 48, altura: 60, away: { factor: 0.1, maxSeconds: 7200 } },

  // ---- Viagem (village.js): com todos os ladrilhos comprados viaja-se ao próximo destino; depois do último repete mais caro ----
  // world/scarves substituem o visual; price = multiplicador de venda; cook x cookTime; wood x lenha por fornada; spoil = novos limites
  // países: food = nomes e cores da comida; lenha 'nunca' | 'sempre' (padrão: com o pad 'oven'); combo = +% em pedido de 2 ou mais;
  // fastBonus = +% servido depressa; orders = pesos [1,2,3]; station = nome do pad do fogo; gust = a nevasca local
  villages: {
    list: [
      { id: 'geleira', name: 'Vila da Geleira', rule: 'Gelo azul e céu claro. Onde tudo começou.' },
      { id: 'brasil', name: 'Brasil', country: true, ticket: 350000,
        souvenir: { icon: '🪢', name: 'Rede de Balanço', text: 'renda com o jogo fechado +50%', away: 1.5 },
        rule: 'Pastel com caldo: pedido de 2 ou mais leva um copo de caldo de cana e paga +35%.', combo: 0.35, recipe: ['trigo', 'cana'],
        food: { one: 'pastel', many: 'pastéis', label: 'PASTEL', verb: 'Frite', take: 'Pegue o pastel!', busy: 'O chef está fritando…', spoiled: 'Pastel pronto murchando!',
          station: 'FOGÃO', stationHint: 'O chef frita mais rápido (usa lenha).', raw: ['#4f7f2a', '#e3c23c', '#fff0b0', '#e8861f'] },
        gust: { name: 'Chuva de Verão', icon: '🌧️', color: 0x4aa8ff }, decor: 'feira', moenda: { x: 4.5, z: -12.2 },
        world: { floor: 'calcada', snowColor: 0x9fd67e, floorColor: 0xe6c088, fenceColor: 0xc98a4e, capColor: '#3fae6a', fogColor: 0xc4e8f2, auroraBoost: 0, stars: false, tint: false,
          sky: ['#1a63c4', '#3c93e4', '#7cc4f5', '#ffe2a0', '#fff2cf'], floorSpots: ['190,135,70', '255,236,190'],
          patch: 'rgba(255,244,205,.4)', crack: 'rgba(150,100,50,.28)', edge: '120,180,90', water: ['#0b4a52', '#1f93a0'], rim: ['#d9b071', '#e6c38f', '#7fbf5a'],
          light: { sky: 0xfff4e0, ground: 0xa8a878, hemi: 1.3, sun: 0xffedc0, sunPower: 2.1 } },
        scarves: [['#1f9d55', '#188446', '#2bb566'], ['#f2b21f', '#e09e10', '#ffc437'], ['#1f6fd0', '#195cb0', '#2f85ea'], ['#e4555f', '#cc3f4b', '#f26a73']] },
      { id: 'japao', name: 'Japão', country: true, ticket: 900000,
        souvenir: { icon: '🪭', name: 'Leque de Papel', text: 'você anda 10% mais rápido', speed: 1.1 },
        rule: 'Sushi fresquinho: sem fogo e sem lenha, e pedido servido depressa paga +40%.', fastBonus: 0.4, lenha: 'nunca', recipe: ['arroz', 'alga'],
        food: { one: 'sushi', many: 'sushis', label: 'SUSHI', verb: 'Corte', take: 'Pegue o sushi!', busy: 'O chef está cortando…', spoiled: 'Sushi passando do ponto!',
          station: 'FACA AFIADA', stationHint: 'O chef corta mais rápido.', raw: ['#a82c3a', '#ff7d63', '#ffd9c8', '#d94f42'] },
        gust: { name: 'Chuva de Pétalas', icon: '🌸', color: 0xff7faf }, decor: 'bonbori',
        world: { floor: 'tatami', snowColor: 0xf0c4d2, floorColor: 0xc7b48c, fenceColor: 0x9a5248, capColor: '#e86a6a', fogColor: 0xf0d2dc, auroraBoost: 0, stars: false, tint: false,
          sky: ['#2b2f6b', '#6b5aa0', '#e59ab5', '#ffd2c2', '#ffeee6'], floorSpots: ['130,105,60', '245,232,200'],
          patch: 'rgba(255,185,208,.6)', crack: 'rgba(110,85,45,.3)', edge: '255,205,220', water: ['#123a52', '#2a7f92'], rim: ['#8a8f9c', '#b5bac6', '#6f8f58'],
          light: { sky: 0xfff0f4, ground: 0xa89098, hemi: 1.3, sun: 0xffe2d0, sunPower: 1.9 } },
        scarves: [['#2b3f8c', '#223478', '#3650a8'], ['#d93a4a', '#c02c3c', '#ea505f'], ['#2f9c8a', '#278676', '#3bb5a1'], ['#e88bb0', '#d6749b', '#f4a3c4']] },
      { id: 'italia', name: 'Itália', country: true, ticket: 1700000,
        souvenir: { icon: '🥖', name: 'Rolo de Massa', text: 'cada venda vale +10%', sale: 1.1 },
        rule: 'Forno a lenha desde o começo: busque toras, e cada pizza vale +40%.', price: 1.4, lenha: 'sempre', recipe: ['trigo', 'tomate'],
        food: { one: 'pizza', many: 'pizzas', label: 'PIZZA', verb: 'Asse', take: 'Pegue a pizza!', busy: 'O chef está assando…', spoiled: 'Pizza pronta esfriando!',
          station: 'FORNO', stationHint: 'O forno assa mais rápido.', raw: ['#2a4f8f', '#9fc2e8', '#f4f8ff', '#3d6fb8'] },
        gust: { name: 'Vento do Mar', icon: '🌬️', color: 0xffffff }, decor: 'piazza',
        world: { floor: 'terracota', snowColor: 0xd8cc80, floorColor: 0xc97c55, fenceColor: 0xd9ccaa, capColor: '#c65a3a', fogColor: 0xc8e4f0, auroraBoost: 0, stars: false, tint: false,
          sky: ['#2a5fb0', '#4d8fd6', '#8fc4ee', '#ffd9a8', '#fff0d8'], floorSpots: ['150,70,40', '240,185,135'],
          patch: 'rgba(255,228,196,.28)', crack: 'rgba(100,45,25,.4)', edge: '225,215,160', water: ['#0a3a62', '#1c7fb0'], rim: ['#cfc2a0', '#e8dcc0', '#8a9a55'],
          light: { sky: 0xfff6e8, ground: 0xa89878, hemi: 1.25, sun: 0xffe8c0, sunPower: 2 } },
        scarves: [['#2f8f4e', '#277a42', '#3aa85e'], ['#d93a2f', '#c02e24', '#ea4f43'], ['#f1ead8', '#e0d8c2', '#fff8e8'], ['#2a5fb0', '#22509a', '#3673cc']] },
      { id: 'mexico', name: 'México', country: true, ticket: 2800000,
        souvenir: { icon: '🧺', name: 'Cesto Trançado', text: 'carga nas costas +3', carry: 3 },
        rule: 'Fome de taco: quase todo mundo pede 2 ou 3 de uma vez, e pedido grande paga mais.', orders: [[12, 33, 55]], recipe: ['milho', 'pimenta'],
        food: { one: 'taco', many: 'tacos', label: 'TACO', verb: 'Prepare', take: 'Pegue o taco!', busy: 'O chef está na chapa…', spoiled: 'Taco pronto amolecendo!',
          station: 'CHAPA', stationHint: 'O chef prepara mais rápido (usa lenha).', raw: ['#b8284a', '#ff6f7c', '#ffd6cc', '#e0485a'] },
        gust: { name: 'Vento do Deserto', icon: '🏜️', color: 0xc98a4e }, decor: 'fiesta',
        world: { floor: 'talavera', snowColor: 0xeeac6c, floorColor: 0xe2a852, fenceColor: 0xb5533c, capColor: '#2fa39a', fogColor: 0xf4c8a0, auroraBoost: 0, stars: false, tint: false,
          sky: ['#3a1f6a', '#8a3c86', '#e0607a', '#ffab5e', '#ffe0a0'], floorSpots: ['170,75,45', '255,214,130'],
          patch: 'rgba(255,205,125,.45)', crack: 'rgba(130,60,30,.35)', edge: '232,155,95', water: ['#10465a', '#1f9c94'], rim: ['#b5533c', '#d98a55', '#2fa39a'],
          light: { sky: 0xfff0d8, ground: 0xb08868, hemi: 1.25, sun: 0xffd8a0, sunPower: 2.1 } },
        scarves: [['#1fa89c', '#188f85', '#2bc2b4'], ['#e0407a', '#c8306a', '#f0558c'], ['#f28a1f', '#da7912', '#ff9c37'], ['#7a3fb0', '#68329a', '#8f52c8']] },
      { id: 'aurora', name: 'Vila da Aurora', rule: 'Noite sem fim: o peixe vale +50%, mas o forno gasta o dobro de lenha.',
        price: 1.5, wood: 2, decor: 'lanternas',
        world: { floor: 'gelo', snowColor: 0x8d9ad6, floorColor: 0x55639f, fenceColor: 0x6a5f94, fogColor: 0x263066, auroraBoost: 1.7,
          sky: ['#04071c', '#0a1238', '#152459', '#1d6a72', '#33407e'], floorSpots: ['40,40,110', '140,235,215'],
          light: { sky: 0xaebeff, ground: 0x4a3f7c, hemi: 1.15, sun: 0xbccdff, sunPower: 1.5 } },
        scarves: [['#2fe0a8', '#27cd99', '#4aeeba'], ['#8f7bff', '#7f6af0', '#a291ff'], ['#ff6fc0', '#ee5cb0', '#ff86cc'], ['#ffd24a', '#f0c136', '#ffde70']] },
      { id: 'termas', name: 'Vila das Águas Mornas', icon: '♨️', rule: 'Fontes quentes: o peixe assa bem mais rápido, mas estraga depressa se ficar parado.',
        cook: 0.6, spoil: { limit: 18, delay: 7, interval: 0.7 }, decor: 'termas',
        world: { floor: 'pedra', snowColor: 0xffeee0, floorColor: 0xd9a98a, fenceColor: 0xb07660, fogColor: 0xf2d3c4, auroraBoost: 0.25,
          sky: ['#2b2152', '#6b3f7a', '#c96a72', '#ffc59a', '#ffe7cf'], floorSpots: ['150,80,60', '255,226,200'],
          light: { sky: 0xfff0e2, ground: 0xb58f88, hemi: 1.3, sun: 0xffd2a0, sunPower: 2 } },
        scarves: [['#2f9c6b', '#288a5e', '#3fb07d'], ['#d9542f', '#c44726', '#ea6a44'], ['#2f7fb8', '#2870a4', '#4393cb'], ['#b8456f', '#a43a61', '#cc5a84']] },
    ],
    // saves de antes da viagem (sem `pais`): a vila n era o resto de n / 3 nesta ordem
    legacy: ['geleira', 'aurora', 'termas'],
    // países são comprados com moedas do jogo (`ticket`), aos poucos e uma vez só; `souvenir` vale para sempre.
    // marcos do pagamento (uma vez cada): coins = fração do preço que volta, event = evento na hora, stars = Estrelas do Norte
    marks: [
      { at: 0.25, coins: 0.03, text: '🪙 3% de volta' },
      { at: 0.5, event: 'ouro', text: '✨ Hora Dourada' },
      { at: 0.75, stars: 1, text: '⭐ +1 Estrela' },
    ],
    // enfeites das vilas novas: [x, z, escala], em cantos livres (não atrapalham filas nem ladrilhos)
    spots: [[2.6, 2.4, 1], [5.6, 6.2, 1.2], [-1, 7.6, 0.8], [-12, 3.4, 1.1], [-15.4, 7.2, 0.9], [-9.4, 8.2, 0.7], [14.6, 1.6, 1], [15, -6.4, 0.8],
      [-20.6, -10, 1.3], [20.6, -4, 1.2], [-9, -28.6, 1.1], [7, -28.8, 1.3], [-10, 12.6, 1], [3, 12.8, 1.2]],
  },
  // ---- Prestígio ("Estrelas do Norte"): bônus permanente; custos da vila nova sobem pouco no começo e muito no fim ----
  prestige: {
    costStart: 1.3, costEnd: 4.5,   // 2ª vila: custo do 1º ladrilho x1,3 até o último x4,5
    costGrow: 1.5,                  // cada vila seguinte multiplica os dois
    starEvery: 50000,                // estrelas = renda da vila / (starEvery x custo médio da vila)
    priceStar: 0.08,                // +8% de preço por estrela
    speedStar: 0.015, speedMax: 0.6,   // +1,5% de velocidade (você e ajudantes), até +60%
    // destino deixado para trás (antes do mais adiantado): 1 estrela a cada `every` níveis acima de `from`, +`full` com tudo comprado.
    // `altura` é a regra antiga, na escala antiga: vale a que der mais (ninguém perde estrela)
    levelStars: { from: 48, every: 8, altura: { from: 60, every: 10 }, full: 2 },
  },

  // chefs descansam quando a plataforma COZIDO chega a spoil.limit e todas as barracas abertas estão em `tray`
  full: { tray: 30 },

  // nomes da comida nas vilas de gelo (cada país troca em villages.list)
  food: { one: 'peixe', many: 'peixes', label: 'COZIDO', verb: 'Cozinhe', take: 'Pegue o peixe cozido!', busy: 'O chef está cozinhando…', spoiled: 'Peixe cozido estragando!' },
  combo: 0, fastBonus: 0,   // regras de país (Brasil: caldo; Japão: servido depressa)
  // prévia (?pais=brasil|japao|italia|mexico): jogo de teste que não grava; começa com moedas para ver tudo
  preview: { money: 150000 },
  // registro de ritmo (log.js, tela Admin): eventos guardados no save, s sem toque para contar "parado", toques no título para abrir
  log: { max: 300, idle: 30, taps: 5 },

  // ---- Peixe dourado (golden.js): aparece no buraco e só o jogador pega; vendido numa barraca paga `seconds` s da renda
  // de vendas. every = s entre a venda de um e o próximo; só depois de `unlockPads` compras
  golden: { every: 180, seconds: 20, unlockPads: 3 },

  // ajudante sem trabalho e parado há `delay` s senta e cochila (nap.js)
  nap: { delay: 6 },

  // payoff final: chuva de notas ao comprar o último pad (e aos 5 min de jogo)
  rain: { count: 300, time: 3, fall: 1.3, height: 9, spreadX: 20, spreadZ: 14, atSeconds: 300 },

  // ---- Pacote 2: sensação ----
  // escala visual (só malha; posições/filas/colisão não mudam)
  scale: { player: 1.25, chef: 1.25, customer: 1.2, stackItem: 0.7 },
  audio: {
    master: 0.6,            // volume mestre (0..1)
    music: 0.5,             // volume relativo da música ambiente
    musicDefault: true,     // música ligada por padrão
    lookahead: 1.2,         // s de notas agendadas à frente
    comboWindow: 0.6,       // s entre moedas para contar como combo
    comboMax: 12,           // passos de pitch do combo
    minGap: 0.04,           // s mínimos entre sons do mesmo tipo
    muteKey: 'snowTycoon.mute',
  },
  feel: {
    vibrate: true,          // navigator.vibrate (celular)
    vibMs: { buy: 40, vip: [30, 40, 60], level: [40, 40, 80], combo: 12 },
    comboVibEvery: 6,       // vibra a cada N coletas em combo
    pop: { time: 0.5, amp: 0.45 },      // pad "pula" ao ser comprado (escala elástica)
    ring: { time: 0.6, size: 3.2 },     // anel de onda da compra
    floatText: { size: 40, rise: 90, time: 1000 },   // "+$": px, subida (px) e duração (ms)
    sparkN: 6, splashN: 5,  // faíscas verdes por nota / respingos azuis por peixe
  },
  // ---- Motivos para voltar (retention.js / panels.js) ----
  retention: {
    openDelay: 2,           // s de jogo antes de abrir sozinho o painel de volta / prêmio diário
    floor: 40,              // prêmio mínimo (sem renda ainda)
    goals: {
      slots: 3,
      reward: 30,           // s de renda atual
      step: 1.8,            // cada meta do mesmo tipo concluída pede 1,8x mais
      coinSeconds: [240, 120],  // meta de moedas: pelo menos 4 min de renda, +2 min por conclusão
      // need = base x (1 + grow*(nível-1)) x step^concluídas, arredondado
      types: {
        serve:   { text: 'Sirva {n} peixes',    base: 80,  grow: 0.6 },
        orders:  { text: 'Faça {n} vendas',      base: 50,  grow: 0.5 },
        coins:   { text: 'Recolha {n} moedas',   base: 250, grow: 1.5 },
        cook:    { text: 'Cozinhe {n} peixes',   base: 70,  grow: 0.6 },
        upgrade: { text: 'Compre {n} melhoria{s}', base: 3, grow: 0.3 },
      },
    },
    away: {
      helpers: ['lenhador', 'pescador', 'carregador', 'carregador2'],   // sem nenhum, não há ganho fora
      window: 180,          // s da média de renda recente
      factor: 0.1,          // fração da renda recente enquanto está fora
      minSeconds: 60,
      maxSeconds: 1800,     // teto de 30 min (= 3 min de renda jogando): voltar não compra uma leva de melhorias
    },
    daily: {
      seconds: [30, 35, 40, 45, 50, 55, 60],   // s de renda por dia da sequência
    },
  },
  // ---- Eventos curtos (events.js): um por vez, depois de `unlockPads` compras. Nenhum muda a chegada de clientes. ----
  events: {
    unlockPads: 3, gap: [240, 420],     // s entre eventos (4 a 7 min)
    types: {
      nevasca: { time: 45, icon: '❄️', name: 'Nevasca', hint: 'Ajudantes lentos, venda vale mais', priceMul: 1.4, helperMul: 0.6 },
      ouro:    { time: 35, icon: '✨', name: 'Hora Dourada', hint: 'Moedas em dobro!', priceMul: 2 },
      cardume: { time: 40, icon: '🐟', name: 'Cardume', hint: 'O buraco enche num instante', regenAdd: 8 },
    },
    // flocos por evento: cor, tamanho (px), velocidade vertical (negativa = sobe), vento, quantidade
    flakes: {
      max: 420, spread: 22, height: 9,
      nevasca: { color: 0xffffff, size: 5, fall: 4.5, wind: 3.2, n: 300 },
      ouro:    { color: 0xffc21f, size: 8, fall: 1.1, wind: 0.3, n: 140 },
      cardume: { color: 0x2fc4ff, size: 8, fall: -1.6, wind: 0.2, n: 80 },   // bolhas sobre o buraco
    },
  },

  // ---- Clientes raros (entram no lugar de um cliente comum) e álbum ----
  rares: {
    first: 100, gap: [150, 260],        // s até o 1º e entre um e outro
    newChance: 0.8,                     // chance de vir um que ainda falta no álbum
    patienceMul: 1.8, scale: 1.1,
    avatarScale: 1.12,                  // raro usado como avatar: iguala a altura do pinguim (antes de scale.player)
    reward: 30,                         // prêmio na 1ª vez de cada um, em s de renda
    completeBonus: 0.05,                // álbum completo: +5% no preço, para sempre
    // species: penguin | seal | bear; coat/belly = corpo; scarf = cachecol; acc = acessório
    list: [
      { id: 'pipoca',   name: 'Pipoca',          species: 'penguin', coat: '#d99a1c', belly: '#fff6c9', scarf: '#e4475f', acc: 'pompom',   accColor: '#e4475f' },
      { id: 'amora',    name: 'Dona Amora',      species: 'penguin', coat: '#6b2f8f', belly: '#f6d9f2', scarf: '#ffcf3d', acc: 'bow',      accColor: '#ff6fa5' },
      { id: 'faisca',   name: 'Faísca',          species: 'penguin', coat: '#c8402c', belly: '#ffe3c4', scarf: '#2b3350', acc: 'goggles',  accColor: '#40d8e8' },
      { id: 'bolacha',  name: 'Bolacha',         species: 'seal',    coat: '#a8713f', belly: '#efd3a2', scarf: '#2f9c5c', acc: 'straw',    accColor: '#f2cf63' },
      { id: 'jujuba',   name: 'Jujuba',          species: 'seal',    coat: '#f08cb4', belly: '#ffe1ee', scarf: '#4fc3c8', acc: 'flower',   accColor: '#fff27a' },
      { id: 'maresia',  name: 'Capitão Maresia', species: 'seal',    coat: '#3f6f8f', belly: '#cfe3ee', scarf: '#f4f7fb', acc: 'captain',  accColor: '#1d2a55' },
      { id: 'caramelo', name: 'Caramelo',        species: 'bear',    coat: '#c47f35', belly: '#f3d29a', scarf: '#3d6fd6', acc: 'earmuffs', accColor: '#2fb56f' },
      { id: 'brisa',    name: 'Professor Brisa', species: 'bear',    coat: '#9fd4ee', belly: '#eefaff', scarf: '#8a3f5c', acc: 'tophat',   accColor: '#2b2f4a' },
    ],
  },

  save: { key: 'snowTycoon.save.v1', version: 1, interval: 5,
    // custos da versão anterior: só para converter o pagamento parcial de um save antigo (save sem `cost`)
    oldCosts: { carry: 65, speed: 90, chef2: 140, pesca: 90, oven: 200, belt: 260, lenhador: 190, queue1: 220, expand: 280, pescador: 150, hazard: 300, serve: 360, price: 340, carregador: 200, queue2: 300, pesca2: 180, serve2: 420, carregador2: 280, expand2: 300 },
    oldRepeat: { r_speed: [250, 1.6], r_carry: [250, 1.55], r_oven: [300, 1.6], r_price: [400, 1.45] },   // [base, growth]
    oldRequired: ['carry', 'speed', 'pesca', 'oven', 'belt', 'lenhador', 'queue1', 'expand', 'chef2', 'pescador', 'hazard', 'serve', 'price', 'carregador', 'queue2', 'pesca2', 'serve2', 'carregador2', 'expand2'],
    oldTickets: { brasil: 100000, japao: 380000, italia: 700000, mexico: 1300000 } },
  tutorial: { arrowColor: 0xff8a5b, arrowSize: 1.5, arrowHeight: 3.2 },

  updateCheckEvery: 180,    // s entre buscas por versão nova publicada (update.js)

  // ---- ranking (ranking.js): pontos = moedas sobrando (caixa de todos os destinos + cofre das viagens antigas) ----
  // rivais inventados: [nome, pontos no começo, pontos ganhos por hora JOGADA] (o relógio do aparelho não conta)
  ranking: {
    nameMax: 14,
    rivals: [['Arminho Tico', 60, 90], ['Lebre Ligeira', 250, 160], ['Foca Fofoca', 700, 300], ['Esquilo Noz', 1600, 500],
      ['Lontra Lili', 3500, 800], ['Coruja Nevada', 7000, 1300], ['Rena Rosca', 14000, 2000], ['Urso Pipoca', 27000, 3200],
      ['Raposa Geada', 52000, 5000], ['Pato Trovão', 100000, 8000], ['Alce Teimoso', 190000, 13000], ['Lobo Soneca', 360000, 20000],
      ['Morsa Bigode', 700000, 32000], ['Baleia Bolha', 1400000, 50000], ['Mamute Cofrão', 3000000, 80000]],
    // ranking online: ligado (entrada opcional; ver docs/ranking-online.md). key = só a chave pública (sb_publishable_...), nunca a
    // secreta/service_role; privacy = página do aviso de privacidade; every, timeout e retry em s
    remote: { enabled: true, url: 'https://mfdowxqvcfvmmtjjzxux.supabase.co', key: 'sb_publishable_3E23YsdxuFv-gwD6_r2ZTQ_3nrkHyNO', privacy: 'privacidade.html', every: 30, timeout: 8, retry: 60, authKey: 'bichosRanking.auth', joinKey: 'bichosRanking.aceite' },
  },

  maxDt: 0.05,
  maxPixelRatio: 2,
  // ---- qualidade adaptativa (perf.js): degraus de pixel ratio; janela de medição em s; limites em ms por quadro ----
  quality: { dpr: [1.6, 1.3, 1], window: 2, warmup: 3, slowMs: 22, fastMs: 18, upAfter: 8 },
  // ---- resposta visual (tudo desligado com "menos tremida") ----
  juice: {
    player: { coin: 0.07, fish: 0.09, sale: 0.05, buy: 0.24 },   // squash/stretch do pinguim (só a malha)
    stall: 0.18,            // barraca "pula" a cada venda
    moneyRoll: 14,          // velocidade (1/s) do contador de moedas correndo até o valor
    moneyPunch: 0.16,
    combo: { min: 5 },      // mostra "COMBO xN" a partir de N moedas seguidas (janela = audio.comboWindow)
    buyZoom: 0.04, buyZoomTime: 0.35,   // "soco" de câmera na compra
  },
};
