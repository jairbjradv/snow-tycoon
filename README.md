# Snow Tycoon: Bichos do gelo

Idle tycoon de um restaurante de peixe no gelo, em HTML5 + three.js, mobile-first, sem assets externos: malhas, ícones, textos, sons e música são gerados pelo próprio código.

## O tema
Sob a aurora, um pinguim pescador de gorro e cachecol toca o restaurante. Morsas de avental e bigodão cozinham em fornos-iglu; lontras ajudam a pescar, carregar e buscar lenha.
Na fila há pinguins, focas e ursos, cada fila com a sua cor de cachecol; o cliente VIP é um urso de coroa dourada.
O peixe vem de um buraco de pesca redondo no gelo, é vendido em barracas de toldo listrado e rende moedas douradas. Em volta: chão de gelo com neve, mureta de pedra, pinheiros, cristais e iglus.
Cada destino tem música e efeitos próprios, tocados por WebAudio (o tema da Geleira é "Passo de gelo").

## Como rodar
No PC (módulos ES não funcionam por `file://`), dentro desta pasta:
    python serve.py 8080

Abra `http://localhost:8080`. Se faltar o three.js: `npm install`.
No celular: PC e celular na mesma rede Wi-Fi; descubra o IP do PC (`ipconfig`, ex. 192.168.0.10) e abra `http://192.168.0.10:8080`.

## Controles
- Tela de título: toque (ou qualquer tecla) para começar; o mesmo gesto libera o áudio.
- Celular: arraste na tela (joystick virtual aparece onde tocar). PC: WASD ou setas.

## Cadeia do jogo
Buraco de pesca → ladrilho CRU → chef (fogueira/forno-iglu) → ladrilho COZIDO → barraca → clientes pagam → moedas no baú da barraca → encostar recolhe para as costas (a CAIXA recolhe sozinha) → pagar as melhorias na fila de mestres junto à cerca de cima.

## Melhorias (`config.upgrades`, `src/upgrades.js`)
- Cada melhoria tem o seu mestre, um bicho em fila junto à cerca de cima, com o nome sobre a cabeça, um totem que enche com o que já foi pago e, no chão à frente, um tapete com ícone e a frase do efeito (`does` em `config.upgrades`) (`makeUpgradeField` em `models.js`): foca da carga, lebre da velocidade, pelicano da pesca, boi-almiscarado do fogão, papagaio-do-mar dos clientes, raposa do preço, coruja da caixa, morsa do 2º chef, lontras, castor, toupeira, pinguim garçom e rena. Bloqueado fica cinza; comemora na compra e acena com o jogador perto. A fila inteira são 5 draw calls (bichos, totens, colunas, placas e tapetes).
- Com 10 níveis: pesca (ISCA), forno, clientes, preço e pescador. Com 5: carga (MOCHILA), velocidade, caixa, carregador e lenhador (nível 1 contrata os ajudantes); cada um vale 2 níveis dos antigos. O save guarda esses cinco na escala antiga (`village.nivel`).
- Só desbloqueio: 2º chef (1 nível), esteira (2), servir (2), nova fila (2). Bloqueadas aparecem apagadas com o requisito.
- Preços: `base × upgradeGrowth^nível × pace(total de níveis)` (`config.pace`): cada compra encarece as outras, para uma bolada não comprar várias de uma vez. Exceção: MOCHILA, VELOCIDADE, CAIXA, CARREGADOR e LENHADOR não encarecem as outras (nas outras, a altura das demais vale `config.paceFactor`). Renda com o jogo fechado limitada a 30 min.
- Demanda (`config.demand`): clientes chegam mais rápido e pedem mais conforme o total de níveis comprados (nunca pelo tempo); fila limitada a `queueCap`.
- Gargalo atual no canto inferior direito (`src/gargalo.js`). Quando há uma melhoria à venda que resolve, o aviso cita o totem (`➜ SERVIR`) e, tocado, liga uma seta até ele.
- Viagem liberada com `config.travel.levels` (60) níveis. Save antigo vira níveis equivalentes.

Esteira: os peixes crus sobem numa esteira elevada e caem numa bancada de madeira (`config.table`), de onde o chef pega.
Esteiras de servir (pads 'serve' / 'serve2' = SERVIR+, `src/serve.js`, `config.serve`): cozidos saem do ladrilho COZIDO e vão sozinhos até a barraca de cada fila (prioriza a fila esperando com menos estoque); entregar à mão continua valendo.
Ao comprar o último pad (e aos 5 min) cai uma chuva de moedas. Com tudo comprado a pilha de moedas se dissolve sozinha (não trava a carga de peixe).

## Progressão
- Buraco com estoque (`tank.stockMax/regen`): jogador, esteira CRU e carregadores consomem; vazio = borda pisca vermelha. Rótulo "n/max" e peixes visíveis seguem o estoque.
- Ajudantes: pescador (lontra com vara, +regen) e carregador (lontra leva peixes até a bancada CRU, a 2ª no nível 6; `src/helpers.js`).
- Pedidos de 1–3 peixes (`config.orders`, balão "x2"); o cliente só sai com o pedido completo e paga `salePrice*pedido*bônus`.
- VIP (~4%, `config.vip`): urso de coroa, pedido 3, paga x5, estrela e "VIP +moedas" ao pagar (evento `sale` ganha `vip:true`).
- 4ª fila a oeste, aberta pelo NOVA FILA nível 2 (portão oeste, zoom `camera.expandZoom2`).
- Nível do restaurante (`src/level.js`, `config.levels`, `levelPriceBonus`): "NV n" + barra no painel, aviso "NÍVEL n!", confete e decoração acumulativa (lampiões, bandeirolas, faixa dourada, passadeira, estrelas).

## Desafios (números em `config.patience/wood/spoil/missions`)
- Prêmios em moedas (missões, metas, diário, álbum) valem segundos da renda atual (`retention.prize`); cada missão ou meta concluída dificulta a seguinte.
- Paciência e reputação (`customers.js`, após 3 níveis): barra no 1º de cada fila; 1–5 estrelas mudam o preço (x0,8–1,3).
- Lenha (`src/firewood.js`, após o FORNO): toras da pilha até cada forno; o LENHADOR automatiza.
- Cozido acima de 24 por 12 s estraga (`src/spoil.js`). Missões com tempo (`src/missions.js`, após 4 níveis).

- Viagens (`src/village.js`, `config.villages/prestige`): o botão de viagem mostra "N/48 níveis" e depois a barra "pago / preço" do próximo país, que abre o passaporte (Geleira → Brasil → Japão → Itália → México → Aurora → Águas Mornas → ciclo mais caro). O destino novo começa do zero, e cada destino guarda o próprio progresso: no passaporte, "Ir" volta de graça a qualquer visitado. Fora dele, quem tem ajudante junta 10% da renda por até 2 h (`config.travel.away`), creditado uma vez na volta. A passagem pode ser paga com o caixa de qualquer destino; o ranking soma todos os caixas + o cofre antigo.
- Países (`config.villages.list`, mesmo ciclo pegar → preparar → vender): Brasil pastel + caldo (pedido de 2 ou 3 paga +35%); Japão sushi (sem lenha, servir depressa paga +40%, fila a paciência desde o início); Itália pizza de peixe (lenha desde o começo, preço +40%); México taco (grupos pedem mais).
- Países são comprados com moedas do jogo (`ticket`: Brasil 350k, Japão 900k, Itália 1,7M, México 2,8M), depois do patamar de níveis; paga aos poucos, fica comprado para sempre e não conta para estrelas. Marcos de 25/50/75% (3% de volta, Hora Dourada, +1 estrela) e lembrança permanente por país (renda offline +50%, passo +10%, venda +10%, carga +3). Aurora e Águas Mornas continuam grátis.
- Atendentes (`src/attendants.js`, `config.attendants`): um bicho em cada barraca desde o começo, com o avatar dos clientes raros do álbum (troca no painel do álbum). A melhoria ATENDENTE faz ele buscar na mesa pronta e levar à barraca; com a esteira de SERVIR (pede 22 níveis; o 2º, 28) ele fica no lugar operando, mexendo os braços enquanto há comida na esteira dele.
- Matérias-primas (`src/crops.js`, `config.crops` e `villages.list[].recipe`): além do peixe, Brasil colhe trigo e corta cana; Japão colhe arroz e alga; Itália, trigo e tomate (a lenha continua); México, milho e pimenta. Como o peixe, cada item colhido vai nas costas e só conta quando chega à bancada quadrada, que mostra os itens da receita do destino e a quantidade de cada um; o chef só começa o lote com a receita completa. Canteiros atrás do fogo (plantas somem e rebrotam). Destino novo começa com 0 (`start`). O CARREGADOR busca tudo e leva à bancada, o PESCADOR contratado manda uma lontra aos canteiros e a ESTEIRA traz o peixe e os canteiros. Save de antes mantém o estoque (sem o campo, entra com a bancada cheia).
- Prévia: `?pais=brasil|japao|italia|mexico` abre o país com moedas de teste, sem ler nem gravar o save; botão "Sair da prévia".
- Estrelas do Norte: ficam para sempre (+8% preço e +1,5% velocidade cada, velocidade até +60%); álbum, metas e sequência diária também ficam.
- Estrelas pelos níveis (`config.prestige.levelStars`, `levelStars` em `village.js`): num destino deixado para trás, cada 8 níveis acima de 48 valem 1 estrela (ou cada 10 acima de 60 na escala antiga, o que der mais) e comprar tudo vale mais 2. São recalculadas dos níveis guardados (nunca somadas às das viagens), valem retroativo e somam no HUD, no passaporte, no preço e na velocidade. No destino antigo, o topo mostra quantos níveis faltam para a próxima.
- Peixe dourado (`src/golden.js`, `config.golden`): a cada 3 min aparece um no buraco/lago e só o jogador pega; vendido numa barraca paga 20 s de renda. Não é venda: fica fora da renda com o destino fechado.
- PESCADOR: a lontra joga peixes à vista no buraco (só efeito; o estoque sobe pelo regen). Ela não leva peixe até o jogador.
- Cochilo (`src/nap.js`, `config.nap`): ajudante sem trabalho há 6 s senta e dorme com "zz" (carregadores, lenhador, pescador com o tanque cheio, lontra dos canteiros e atendentes contratados); volta ao serviço na hora.
- Barracas cheias (`config.full`): com 30 por barraca e o ladrilho COZIDO no limite, os chefs param (balão "CHEIO").

## Sensação
- Som (`src/audio.js`; instrumentos em `synth.js`, músicas em `songs.js`, efeitos em `sfx.js`): WebAudio procedural, com música e efeitos por destino. No iPhone, a chave de silencioso cala o jogo. Botões no canto sup. esquerdo: alto-falante (mudo) e nota (música); a escolha persiste (`snowTycoon.mute`). Vibração via `navigator.vibrate` (celular). Debug: `window.__audioDebug`.
- Save (`src/save.js`): `localStorage` `snowTycoon.save.v1` a cada 5 s e ao sair da aba; melhorias voltam em modo silencioso (`pads.restore`, evento `padRestored`). Reset: botão "Reiniciar jogo" (tela de título e painel 🏆, com confirmação) ou `?reset` na URL.
- Tutorial (`src/tutorial.js`): seta 3D + dica nos primeiros passos; quem fecha o jogo antes da 1ª compra continua nele ao voltar.

## Ajustar números e cores
Tudo em `src/config.js`: carga (`carryCap`), preços (`salePrice`), ritmo de clientes (`customerSpawnInterval`, `maxQueue`), posições do chef/forno (`chef`),
filas (`crowds`), custo/efeito das melhorias (`upgrades`), chuva final (`rain`), cores dos bichos, cachecóis, moeda e câmera do título (`theme`).

## Estrutura
- `index.html` canvas + painel + importmap · `test-bot.js` bot de teste (`import('/test-bot.js')` no console, depois `__run(60)`; `estrategia`: 'barato', 'gargalo' ou 'so:carga') · `test-save.js` teste de save e economia (`import('/test-save.js')`, só em localhost, ~26 s; resultado em `__saveTest`; usa `test-ponte.js`)
- `src/main.js` loop · `config.js` · `state.js` · `input.js` joystick/WASD · `world.js` cena/câmera/céu
- `src/player.js` · `stations.js` buraco/ladrilhos/esteira · `chef.js` · `customers.js` filas
- `src/money.js` moedas · `pads.js` compras · `fx.js` partículas e chuva de moedas · `hud.js` painel e título · `models.js` geometrias procedurais
- `vendor/three/` three.js (licença MIT) usado pela página publicada · `serve.py` servidor local sem cache
- Metas curtas, ganhos com o jogo fechado (exige ajudante) e prêmio diário: `src/retention.js` e `src/panels.js`
- Eventos curtos (Nevasca, Hora Dourada, Cardume): `src/events.js` · clientes raros e álbum: `src/album.js`
- Antes de cada commit: `python versionar.py` (versiona os módulos no `index.html` para o celular não misturar arquivos em cache e refaz a CSP: mudar um `<script>` do `index.html` sem rodar isto bloqueia o jogo)
- Ranking online: ligado, entrada opcional com nome automático (`src/ranking.js`, `config.ranking.remote`, `docs/ranking-online.md`); aviso em `privacidade.html`

## Pendências conhecidas
- Desempenho no pior caso (tudo no máximo) precisa ser medido de novo; a meta é até 150 draw calls.
- Sem tela de fim além da chuva de moedas. Save não guarda o que está nas costas (peixe, colheitas e lenha).
- Filas são InstancedMesh simples (sem animação de braços); a passagem da mureta é só visual.
- FPS real em celular não medido.
