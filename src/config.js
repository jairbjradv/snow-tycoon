// Todos os números ajustáveis do jogo.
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
    snowColor: 0xe8f1fa,
    skyColor: 0xcfe3f2,
    floorColor: 0x9fd2d6,   // gelo azul-esverdeado do restaurante
    fenceColor: 0x8d97ab,   // pedra da mureta
    // céu (topo -> horizonte), névoa, força da aurora, manchas do chão e luzes (cada vila pode trocar)
    sky: ['#0d1638', '#1f2f66', '#4a6aa8', '#b9e6ea', '#d8f0f4'],
    fogColor: 0xc4e2ee,
    auroraBoost: 1,
    floorSpots: ['54,150,165', '210,245,245'],
    light: { sky: 0xd8f0ff, ground: 0x9fa8d0, hemi: 1.35, sun: 0xfff0dc, sunPower: 2.1 },
    // área do restaurante cercada (centro x,z e tamanho): precisa caber as filas
    restaurant: { x: 0, z: -6, w: 36, d: 32 },
    fenceGate: 5,           // largura das aberturas na cerca frontal (sul)
    fenceGateXs: [11, -5.5],
    fenceGateEast: { z: -16.5, w: 5 },   // passagem na cerca leste (entrada da multidão vermelha)
    fenceGateWest: { z: -5.4, w: 5 },    // passagem na cerca oeste (entrada da multidão verde-musgo)
    // muro de gelo que esconde a área da 3ª multidão até o pad de expansão
    iceWall: { x: 13.25, z: -17.9, w: 9.5, d: 8.2, h: 3.2 },
    // muro baixo (não esconde o tanque) sobre a área da 4ª multidão, derrete com o pad 'expand2'
    iceWall2: { x: -11.4, z: -5.2, w: 9.2, d: 3.4, h: 1.5 },
  },

  camera: {
    fov: 50,
    pitchDeg: 58,
    distance: 16,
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
  tank: { x: -12, z: -9.5, w: 5, d: 6, fishCount: 180, stockMax: 40, regen: 0.35,
          zone: { x: -8.3, z: -9.5, radius: 1.9 } },

  // ---- Ajudantes (pads 'pescador', 'carregador', 'carregador2'; lógica em helpers.js) ----
  helpers: {
    fisher: { x: -15.1, z: -9.5, regen: 1.6 },                  // borda oeste do tanque; soma ao regen
    // homes/drops: um ponto por carregador (afastados para não se sobreporem)
    carrier: { homes: [{ x: -8.7, z: -7.9 }, { x: -7.3, z: -6.9 }], drops: [{ x: -5.2, z: -7.3 }, { x: -3.9, z: -7.8 }], speed: 3.6, cap: 5, loadStep: 0.12, dropStep: 0.1, wobble: 0.35,
               pad2: { speedMul: 1.4, capAdd: 3 } },            // 'carregador2': +1 carregador e todos ficam mais rápidos
  },

  // ---- Pedidos (peixes por cliente) e VIP ----
  // byLevel[n-1] = pesos [1, 2, 3 peixes]; bonus = multiplicador do total por tamanho do pedido
  orders: { byLevel: [[70, 22, 8], [60, 28, 12], [50, 33, 17], [40, 37, 23], [32, 40, 28], [25, 42, 33]], bonus: [1, 1.2, 1.5] },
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
    unlockPads: 3,          // nº de pads comprados para os clientes passarem a ter paciência
    start: 130, perLevel: 5, perPad: 0.7, min: 60,   // s = max(min, start - perLevel*(nível-1) - perPad*(pads-unlockPads))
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
  missions: {
    unlockPads: 4, firstDelay: 12, gap: 25,
    reward: { base: 200, perLevel: 250 },
    serve: { time: 60, factor: 0.8, min: 8, max: 60 },   // meta = peixes servidos no último minuto * factor
    orders: { time: 60, factor: 0.8, min: 4, max: 30 },
    vip: { time: 90, count: 3 },                          // promove clientes das filas a VIP
    keep: { time: 90 },
  },

  // ---- Melhorias repetíveis (aparecem depois de comprar todos os pads); custo = base * growth^nível ----
  repeat: [
    // ocupam as vagas de padSlots, na ordem desta lista
    { id: 'r_speed', icon: 'chevron', label: 'VELOCIDADE', base: 7000, growth: 1.6, max: 6,
      effect: { mul: { 'state.speedMul': 1.05 } } },
    { id: 'r_carry', icon: 'stack', label: 'CARGA +2', base: 6000, growth: 1.5, max: 8,
      effect: { add: { 'state.carryCap': 2 } } },
    { id: 'r_oven', icon: 'oven', label: 'FORNO', base: 8000, growth: 1.6, max: 6,
      effect: { mul: { 'config.cookTime': 0.9 }, add: { 'config.wood.max': 2 } } },
    { id: 'r_price', icon: 'money', label: 'PREÇO +8%', base: 9000, growth: 1.35,
      effect: { mul: { 'config.salePrice': 1.08 } } },
  ],

  // toasts mostrados só na 1ª vez que cada desafio aparece
  tips: {
    patience: 'Clientes têm paciência! Atenda antes da barra zerar para ganhar estrelas.',
    wood: 'O forno queima lenha! Pegue toras na pilha e leve até ele.',
    spoil: 'Peixe cozido parado estraga! Leve logo às barracas.',
    mission: 'Missão! Cumpra no tempo e ganhe um prêmio.',
    repeat: 'Melhorias sem limite liberadas: suas moedas sempre têm uso!',
    vila: 'Restaurante completo! Toque em "Nova vila" quando quiser seguir viagem.',
    full: 'Barracas cheias! Os chefs descansam até esvaziar.',
  },
  tipTime: 4.5,
  rawPad:    { x: -4,  z: -9, size: 2.4, radius: 1.5, displayMax: 60 },   // estoque cru em torre
  cookedPad: { x: 0.5, z: -9, size: 2.4, radius: 1.5, displayMax: 60 },   // cozido em torre laranja
  rawLimit: 12,             // acima disto a plataforma CRU e a torre ficam vermelhas
  towerStep: 0.1,           // altura entre peixes nas torres

  // esteira (pad 'belt'): peixes andam sozinhos do tanque até a plataforma CRU
  // lift: altura da esteira acima do chão (fica mais alta que a mesa, o peixe cai nela)
  conveyor: { path: [{ x: -9.4, z: -9 }, { x: -5.4, z: -9 }], lift: 0.5, speed: 2.6, interval: 1.4, hazardInterval: 0.6, hazardSpeed: 4 },
  // mesa de chegada (aparece com o pad 'belt'): onde os peixes crus caem e ficam amontoados
  table: { x: -4, z: -9, w: 2.6, d: 1.6, h: 0.45, displayMax: 36, fallTime: 0.35, fallArc: 0.3 },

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
    cookedStands: [{ x: -0.4, z: -11 }, { x: 1.4, z: -11 }],
    // uma fogueira (ou forno) por chef
    fires: [{ x: -3.8, z: -13.6 }, { x: 1.4, z: -13.6 }],
    fireStandDx: 1.8,       // o chef fica ao lado (+x) da fogueira para ela aparecer da câmera
    fireStandDz: 0.6,       // e um pouco à frente (+z)
    checkTime: 0.9,         // s do check verde ao receber peixe
  },

  // ---- Multidões (cada uma com bandeja, fila serpentina e zona de notas no chão) ----
  // queue: origem do slot 0, dx/dz = sentido ao longo da coluna, sx/sz = passo entre colunas; exit: caminho de saída até fora do portão
  crowds: [
    { id: 'blue', palette: 0, active: true,
      tray: { x: 5.3, z: -9, radius: 1.5, displayMax: 12 },
      queue: { x: 7.2, z: -9, dx: 0, dz: 1, sx: 1, sz: 0, perCol: 10, cols: 3 },
      exit: [{ x: 7.6, z: -10.2 }, { x: 10.6, z: -10.2 }, { x: 11.2, z: 10 }, { x: 11, z: 14 }],
      spawn: { x: 11, z: 14 }, cash: { x: 3.3, z: -6.6 } },
    { id: 'yellow', palette: 1, active: true,
      tray: { x: -2.5, z: -3.5, radius: 1.5, displayMax: 12 },
      queue: { x: -4.4, z: -3.5, dx: 0, dz: 1, sx: -1, sz: 0, perCol: 10, cols: 3 },
      exit: [{ x: -3.4, z: -2.6 }, { x: -3.4, z: 10 }, { x: -5.5, z: 14 }],
      spawn: { x: -5.5, z: 14 }, cash: { x: -0.4, z: -1.3 } },
    { id: 'red', palette: 2, active: false,   // abre com o pad 'expand'
      tray: { x: 9.2, z: -16.5, radius: 1.5, displayMax: 12 },
      queue: { x: 11.4, z: -16.5, dx: 1, dz: 0, sx: 0, sz: -1, perCol: 7, cols: 3 },
      exit: [{ x: 11, z: -15.2 }, { x: 17.6, z: -15.2 }, { x: 19.8, z: -16 }],
      spawn: { x: 19.5, z: -16.5 }, cash: { x: 4.8, z: -14.5 } },   // fora da esteira de servir (x=6,2)
    { id: 'moss', palette: 3, active: false,   // abre com o pad 'expand2' (oeste, entra pela cerca oeste)
      tray: { x: -6.8, z: -5.4, radius: 1.5, displayMax: 12 },
      queue: { x: -8.9, z: -4.4, dx: -1, dz: 0, sx: 0, sz: 1, perCol: 9, cols: 3 },   // ao sul do tanque (não cobre a frente)
      exit: [{ x: -7.9, z: -4.2 }, { x: -7.9, z: -0.9 }, { x: -17, z: -0.9 }, { x: -17.6, z: -5 }, { x: -19.8, z: -5.4 }],   // sai pelo sul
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
  maxQueue: 6,              // por multidão; pads 'queue1'/'queue2' sobem até 14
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
  chest: { max: 150, collectRadius: 1.3, interval: 0.05, flyTime: 0.3, flyIn: 0.4, arc: 0.6, mouthY: 0.55, maxCoins: 12, lidTime: 0.35 },
  // caixa registradora (pads 'caixa', 'caixa2', 'caixa3'): intervalo de coleta por nível (s); autoCoins = moedas voando por baú
  register: { x: 2.9, z: -2.6, intervals: [10, 5, 2], autoCoins: 4, flyTime: 0.6, arc: 1.6, stagger: 0.07 },
  payFlyTime: 0.35,         // nota voando da torre até o pad
  floatText: { delay: 0.25 },       // s sem coletar até mostrar o "+$"

  // ---- Plataformas de compra (cinza), em sequência ----
  padSize: 1.8,
  padRadius: 1.2,           // distância do centro para estar "em cima" da plataforma
  padPayRate: 25,           // $ debitados por segundo (mínimo)
  padPayTime: 4,            // s no máximo para quitar um pad caro (nunca abaixo de padPayRate)
  // effect: add / mul / round / clamp / chefs; chaves 'state.x' ou 'config.x'. Ids 'oven','belt','hazard','expand' têm lógica própria.
  // Vagas fixas no campo ao norte do buraco de pesca: cada pad que surge ocupa uma vaga livre e fica nela.
  padSlots: [{ x: -12, z: -15.4 }, { x: -8.6, z: -15.4 }, { x: -12, z: -18.6 }, { x: -8.6, z: -18.6 }, { x: -5.2, z: -18.6 }],   // 5 vagas: 4 repetíveis + a caixa
  padsShown: 3,             // pads fixos visíveis ao mesmo tempo (na ordem da lista)
  // after: só surge depois de comprado aquele pad; hint: aviso quando surge
  pads: [
    { id: 'carry',  icon: 'stack',   label: 'CARGA +6',   cost: 300, hint: 'Carregue mais de uma vez.',
      effect: { add: { 'state.carryCap': 6 } } },
    { id: 'speed',  icon: 'chevron', label: 'VELOCIDADE', cost: 400, hint: 'Você anda mais rápido.',
      effect: { mul: { 'state.speedMul': 1.2 } } },
    { id: 'pesca',  icon: 'rod',     label: 'PESCA x2',   cost: 500, hint: 'O buraco enche 2x mais rápido.',
      effect: { mul: { 'state.regenMul': 2 } } },
    { id: 'oven',   icon: 'oven',    label: 'FORNO',      cost: 700, hint: 'O chef assa mais rápido (usa lenha).',
      effect: { mul: { 'config.cookTime': 0.55 } } },
    { id: 'belt',   icon: 'belt',    label: 'ESTEIRA',    cost: 1000, hint: 'O peixe cru vai sozinho ao chef.', effect: {} },
    // min: só surge depois de N compras (quando recolher à mão começa a cansar)
    { id: 'caixa',  icon: 'register', label: 'CAIXA',     cost: 900, min: 4, optional: true, hint: 'Recolhe os baús sozinha a cada 10 s.',
      effect: { add: { 'state.registerLv': 1 } } },
    { id: 'caixa2', icon: 'register', label: 'CAIXA Nv2', cost: 2600, after: 'caixa', min: 7, optional: true, hint: 'Agora a cada 5 s.',
      effect: { add: { 'state.registerLv': 1 } } },
    { id: 'caixa3', icon: 'register', label: 'CAIXA Nv3', cost: 6500, after: 'caixa2', min: 11, optional: true, hint: 'Agora a cada 2 s.',
      effect: { add: { 'state.registerLv': 1 } } },
    { id: 'lenhador', icon: 'helper', label: 'LENHADOR',  cost: 1400, after: 'oven', hint: 'Leva a lenha ao forno por você.', effect: {} },
    { id: 'queue1', icon: 'crowd',   label: 'CLIENTES',   cost: 1800, hint: 'Chegam mais clientes.',
      effect: { add: { 'config.maxQueue': 4 }, mul: { 'config.customerSpawnInterval': 0.75 } } },
    { id: 'expand', icon: 'x',       label: 'EXPANDIR',   cost: 2400, hint: 'Abre uma nova fila de clientes.', effect: { crowd: 2 } },
    { id: 'chef2',  icon: 'chef',    label: '2º CHEF',    cost: 2700, after: 'expand', hint: 'Mais um cozinheiro para dar conta.',
      effect: { chefs: 1 } },
    { id: 'pescador', icon: 'rod',   label: 'PESCADOR',   cost: 3100, hint: 'Ajuda a encher o buraco.', effect: {} },
    { id: 'hazard', icon: 'belt',    label: 'ESTEIRA+',   cost: 4100, after: 'belt', hint: 'A esteira fica mais rápida.', effect: {} },
    { id: 'serve',  icon: 'belt',    label: 'ESTEIRA SERVIR', cost: 5000, hint: 'O cozido vai sozinho às barracas.', effect: {} },
    { id: 'price',  icon: 'money',   label: 'PREÇO x1.5', cost: 6000, hint: 'Cada peixe vale mais.',
      effect: { mul: { 'config.salePrice': 1.5 }, round: ['config.salePrice'] } },
    { id: 'carregador', icon: 'helper', label: 'CARREGADOR', cost: 7100, hint: 'Leva o peixe cru por você.', effect: {} },
    { id: 'queue2', icon: 'crowd',   label: 'FILA MAIOR', cost: 8400, after: 'queue1', hint: 'Filas maiores e mais clientes.',
      effect: { add: { 'config.maxQueue': 4 }, mul: { 'config.customerSpawnInterval': 0.75 } } },
    { id: 'pesca2', icon: 'rod',     label: 'PESCA x1.6', cost: 9800, after: 'pesca', hint: 'O buraco enche ainda mais rápido.',
      effect: { mul: { 'state.regenMul': 1.6 } } },
    { id: 'serve2', icon: 'belt',    label: 'SERVIR+',    cost: 11300, after: 'serve', hint: 'Esteiras de servir mais rápidas.', effect: {} },
    { id: 'carregador2', icon: 'helper', label: 'CARREGADOR 2', cost: 13200, after: 'carregador', hint: 'Mais um carregador.', effect: {} },
    { id: 'expand2', icon: 'x',      label: 'EXPANDIR 2', cost: 15000, after: 'expand', hint: 'Abre a 4ª fila de clientes.', effect: { crowd: 3 } },   // abre a 4ª multidão (oeste)
  ],

  // ---- Vilas (village.js): com todos os ladrilhos comprados muda-se para a próxima; depois da 3ª repete mais cara ----
  // world/scarves substituem o visual; price = multiplicador de venda; cook x cookTime; wood x lenha por fornada; spoil = novos limites
  villages: {
    list: [
      { id: 'geleira', name: 'Vila da Geleira', icon: '🏔️', rule: 'Gelo azul e céu claro. Onde tudo começou.' },
      { id: 'aurora', name: 'Vila da Aurora', icon: '🌌', rule: 'Noite sem fim: o peixe vale +50%, mas o forno gasta o dobro de lenha.',
        price: 1.5, wood: 2, decor: 'lanternas',
        world: { snowColor: 0x8d9ad6, floorColor: 0x55639f, fenceColor: 0x6a5f94, fogColor: 0x263066, auroraBoost: 1.7,
          sky: ['#04071c', '#0a1238', '#152459', '#1d6a72', '#33407e'], floorSpots: ['40,40,110', '140,235,215'],
          light: { sky: 0xaebeff, ground: 0x4a3f7c, hemi: 1.15, sun: 0xbccdff, sunPower: 1.5 } },
        scarves: [['#2fe0a8', '#27cd99', '#4aeeba'], ['#8f7bff', '#7f6af0', '#a291ff'], ['#ff6fc0', '#ee5cb0', '#ff86cc'], ['#ffd24a', '#f0c136', '#ffde70']] },
      { id: 'termas', name: 'Vila das Águas Mornas', icon: '♨️', rule: 'Fontes quentes: o peixe assa bem mais rápido, mas estraga depressa se ficar parado.',
        cook: 0.6, spoil: { limit: 18, delay: 7, interval: 0.7 }, decor: 'termas',
        world: { snowColor: 0xffeee0, floorColor: 0xd9a98a, fenceColor: 0xb07660, fogColor: 0xf2d3c4, auroraBoost: 0.25,
          sky: ['#2b2152', '#6b3f7a', '#c96a72', '#ffc59a', '#ffe7cf'], floorSpots: ['150,80,60', '255,226,200'],
          light: { sky: 0xfff0e2, ground: 0xb58f88, hemi: 1.3, sun: 0xffd2a0, sunPower: 2 } },
        scarves: [['#2f9c6b', '#288a5e', '#3fb07d'], ['#d9542f', '#c44726', '#ea6a44'], ['#2f7fb8', '#2870a4', '#4393cb'], ['#b8456f', '#a43a61', '#cc5a84']] },
    ],
    // enfeites das vilas novas: [x, z, escala], em cantos livres (não atrapalham filas nem ladrilhos)
    spots: [[2.6, 2.4, 1], [5.6, 6.2, 1.2], [-1, 7.6, 0.8], [-12, 3.4, 1.1], [-15.4, 7.2, 0.9], [-9.4, 8.2, 0.7], [14.6, 1.6, 1], [15, -6.4, 0.8],
      [-20.6, -10, 1.3], [20.6, -4, 1.2], [-9, -24.6, 1.1], [7, -24.8, 1.3], [-10, 12.6, 1], [3, 12.8, 1.2]],
  },
  // ---- Prestígio ("Estrelas do Norte"): bônus permanente; custos da vila nova sobem pouco no começo e muito no fim ----
  prestige: {
    costStart: 1.3, costEnd: 4.5,   // 2ª vila: custo do 1º ladrilho x1,3 até o último x4,5
    costGrow: 1.5,                  // cada vila seguinte multiplica os dois
    starEvery: 8500,                // estrelas = renda da vila / (starEvery x custo médio da vila)
    priceStar: 0.08,                // +8% de preço por estrela
    speedStar: 0.015, speedMax: 0.6,   // +1,5% de velocidade (você e ajudantes), até +60%
  },

  // chefs descansam quando a plataforma COZIDO chega a spoil.limit e todas as barracas abertas estão em `tray`
  full: { tray: 30 },

  // payoff final: chuva de notas ao comprar o último pad (e aos 5 min de jogo)
  rain: { count: 300, time: 3, fall: 1.3, height: 9, spreadX: 20, spreadZ: 14, atSeconds: 300 },

  // ---- Pacote 2: sensação ----
  // escala visual (só malha; posições/filas/colisão não mudam)
  scale: { player: 1.25, chef: 1.25, customer: 1.2, stackItem: 0.7 },
  audio: {
    master: 0.6,            // volume mestre (0..1)
    music: 0.5,             // volume relativo da música ambiente
    musicDefault: true,     // música ligada por padrão
    tempo: 100,             // bpm da melodia-tema (audio.js)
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
    goals: {
      slots: 3,
      rewardGrow: 0.6,      // recompensa x (1 + rewardGrow*(nível-1))
      // need = base x (1 + grow*(nível-1)), arredondado
      types: {
        serve:   { text: 'Sirva {n} peixes',    base: 25,  grow: 0.6, reward: 90 },
        orders:  { text: 'Faça {n} vendas',      base: 15,  grow: 0.5, reward: 100 },
        coins:   { text: 'Recolha {n} moedas',   base: 250, grow: 1.5, reward: 80 },
        cook:    { text: 'Cozinhe {n} peixes',   base: 20,  grow: 0.6, reward: 80 },
        upgrade: { text: 'Compre {n} melhoria{s}', base: 1, grow: 0.3, reward: 150 },
      },
    },
    away: {
      helpers: ['lenhador', 'pescador', 'carregador', 'carregador2'],   // sem nenhum, não há ganho fora
      window: 180,          // s da média de renda recente
      factor: 0.1,          // fração da renda recente enquanto está fora
      minSeconds: 60,
      maxSeconds: 7200,     // teto de 2 h
    },
    daily: {
      rewards: [100, 150, 220, 320, 450, 650, 1000],
      grow: 0.4,            // prêmio x (1 + grow*(nível-1))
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
    reward: { base: 200, perLevel: 150 },   // prêmio na 1ª vez de cada um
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
    oldRepeat: { r_speed: [250, 1.6], r_carry: [250, 1.55], r_oven: [300, 1.6], r_price: [400, 1.45] } },   // [base, growth]
  tutorial: { arrowColor: 0xff8a5b, arrowSize: 1.5, arrowHeight: 3.2 },

  updateCheckEvery: 180,    // s entre buscas por versão nova publicada (update.js)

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
