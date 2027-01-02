# Skergard

RTS viking em pixel art. Comande seu clã por um arquipélago, invada ilhas em drakkars e derrube três clãs de IA enquanto suas cidades crescem sozinhas.

## Jogar

Precisa do [Node.js](https://nodejs.org) 22 ou mais novo. Não há nada para instalar.

```
npm start
```

Abra http://localhost:5173.

## Dificuldades

- **Tutorial:** para a primeira partida. Quatro objetivos no topo, em ordem: recrutar tropas, tomar a aldeia da sua ilha, construir um drakkar e tomar uma cidade em outra ilha. Uma seta mostra o próximo alvo, com o gesto ao lado, e o botão a apertar brilha. Os rivais ganham 40% menos prata, crescem 40% mais devagar e esperam o dobro do tempo antes de atacar. Sem névoa. Vem marcado só na primeira vez.
- **Normal:** rivais nas mesmas condições que você.
- **Difícil:** rivais ganham 35% mais prata, crescem 35% mais rápido e atacam mais cedo.
- **Viking:** Difícil com o Ragnarök desde o começo. A honra de todos cai enquanto ele dura. Fazer as pazes com todos os rivais que restam o encerra por 15 minutos; o próximo é definitivo.

## Dicionário

O botão **Dicionário**, no menu, explica tropas, construções, rituais, recursos com as pesquisas e mecânicas. Nomes e números vêm das tabelas do jogo (`src/dicionario.js`), então mudam junto com elas. A aba **Ilhas** se preenche aos poucos: cada ilha especial avistada em uma partida fica registrada no aparelho, com o desenho e a história dela.

## Idiomas

Português e inglês. O jogo abre no idioma do aparelho (qualquer um que não seja português abre em inglês), e a escolha fica em **Configurações**. Trocar no meio da partida salva e volta ao menu; é só **Continuar**.

Todo texto novo leva as duas versões lado a lado, com `tr('português', 'inglês')` (`src/lang.js`); no `index.html`, o atributo `title` ganha um `data-en-title`, e assim por diante.

## Partidas salvas

O jogo salva sozinho a cada 5 segundos, ao abrir o menu da partida e ao sair, e o menu mostra **Continuar**. Vencer, perder ou zarpar de novo apaga essa partida. No menu da partida (`O`) há mais 3 espaços para salvar à mão; esses só mudam quando você salva por cima.

As partidas ficam no aparelho. Uma versão nova do jogo que muda o que a partida guarda não abre as antigas: elas somem do menu.

## Névoa de guerra

Opcional no menu e sempre ligada no Viking. Você só vê o que está perto das suas tropas, navios e cidades. Lugares já visitados ficam escurecidos, com as cidades como você as viu pela última vez. Os rivais seguem a mesma regra: precisam explorar para achar você e decidem pelo que viram por último.

Quando o Ragnarök definitivo começa, todos os menus e painéis ficam vermelhos e a música muda até o fim da partida.

## Clãs

Você escolhe o clã na tela inicial; os outros três viram rivais. Todos têm as mesmas tropas e construções. O que muda:

| Clã | Como joga |
|---|---|
| Corvo | Rápido: leva até 10 tropas para uma cidade sua em qualquer ilha |
| Lobo | Caça em bando: deixa os inimigos mais lentos |
| Urso | Resistente: as tropas sofrem menos dano |
| Serpente | Devoto: começa com o altar pronto, junta 50% mais Fé e solta névoa venenosa |

Como rivais, o Lobo é agressivo, o Urso expansionista e a Serpente defensiva. O Corvo assume o temperamento do clã que você escolheu, e voa para socorrer cidades atacadas.

## Torres

Cada cidade tem 2 lugares para uma torre arqueira, marcados no mapa por uma base de pedra. Selecione a base, ou use o botão **Torres** no painel da cidade. A torre atira sozinha uma flecha a cada 1,1 s e enxerga longe na névoa.

| Nível | Custo | Obra | Vida | Dano | Alcance | Visão |
|---|---|---|---|---|---|---|
| 1 | 160 prata, 40 madeira | 20 s | 400 | 10 | 9 | 14 |
| 2 | 240 prata, 80 madeira | 30 s | 650 | 14 | 9,5 | 16 |
| 3 | 360 prata, 120 madeira | 40 s | 950 | 18 | 10 | 18 |

Só há uma obra por vez em cada cidade; durante a melhoria a torre continua atirando. Ela pode ser destruída, e refazer custa o preço inteiro. Fora de combate, conserta-se sozinha. Quem toma a cidade fica com as torres um nível abaixo, e as de nível 1 caem. Paliçadas a reforçam, flechas a ferem menos e ela não vê tropas escondidas. Os rivais também constroem; aldeias livres, não.

## Marcas de combate

O centro de cada cidade mostra o que sofreu. As flechas ficam cravadas nele, as da Guarda Skadi maiores e com penas na cor do clã, e a cada quarto de vida perdido surgem mais rombos e entulho. O conserto desfaz tudo aos poucos. É só visual.

## Fogo

Com arqueiros ou a Guarda Skadi selecionados, `I` (ou **Fogo** no painel) liga as flechas incendiárias. As dos arqueiros servem contra construções e [florestas](#floresta-em-chamas); as da Guarda Skadi, contra [barcos](#barcos-em-chamas). Contra cidades, torres e altares, cada uma gasta 2 de madeira e põe a construção em chamas; contra tropas, ou sem madeira, a flecha sai comum. Depois de bem acesa a construção, os arqueiros só gastam madeira para manter o fogo.

- **Dano:** 10 por segundo, menos o que as Paliçadas seguram. Em chamas, a construção não se conserta e a cidade não cresce. Bem aceso, o fogo dura 20 segundos.
- **Apagar:** cada tropa do dono a até 3 tiles, e que não esteja lutando, apaga mais depressa. Quatro cortam o tempo a um terço.
- **Chuva:** apaga tudo em 2 segundos, e nenhuma flecha sai em chamas.
- **Ventania:** o fogo não se apaga sozinho e, a cada 5 segundos, passa a outra construção da mesma cidade.

**Pânico:** tropas que ficam mais de 8 segundos coladas em uma construção ou árvore em chamas (até 1,5 tile) podem pegar fogo. Debaixo da copa em chamas, bastam 4 segundos. Elas queimam por até 6 segundos, a 4 de dano por segundo, correm mais depressa e não obedecem. Recrutas correm sem rumo; calejados e veteranos correm para a água, que apaga o fogo. A chuva também apaga. Depois, cada uma volta ao que fazia. Vale para todos os clãs, até para quem ateou o fogo.

O fogo derruba torres, mas não toma cidades: para em 10% da vida delas. Quem toma a cidade a recebe já apagada. Na cidade do [Grande Salão](#grande-salão), ele pausa a contagem.

### Floresta em chamas

Com o Fogo ligado, use Avançar (`A`) e escolha uma árvore: um arqueiro a acende, por 2 de madeira.

- **Fogo:** cada árvore arde 12 segundos e passa o fogo às vizinhas a cada 2.
- **Ventania:** o fogo salta até 3 tiles a favor do vento, para a direita do mapa, e também entre mata e torre. Torres de quem não está em guerra com quem acendeu a mata não pegam fogo.
- **Chuva:** apaga tudo, e nenhuma árvore pega fogo.
- **Emboscada:** as chamas revelam quem se esconde ali. A mata queimada fica 2 minutos sem esconder nem atrasar ninguém.

### Barcos em chamas

Só a Guarda Skadi acende drakkars, com o Fogo ligado, por 12 de madeira a flecha. O fogo dura 12 segundos e causa 10 de dano por segundo ao navio. Cada tropa a bordo sofre 4 por segundo, mas apaga mais meio segundo de fogo a cada segundo. A chuva apaga; no mar, a ventania não muda nada.

### Os rivais e o fogo

Eles usam fogo quando têm 30 de madeira ou mais, e mandam até quatro tropas paradas apagar o deles.

- **Mata:** queimam a de onde foram feridos em uma emboscada, ou aquela em que viram um inimigo sumir. Não acendem se há tropas deles a até 3 tiles da árvore, e nunca adivinham quem não viram.
- **Barcos:** a Guarda Skadi deles mira primeiro os drakkars que levam prata, depois os mais próximos.
- **Grande Salão:** os arqueiros que o atacam põem a cidade em chamas. O dono manda até quatro tropas que não estão lutando apagar o fogo, mesmo sob ataque.

## Pilhagem

Roubar sem conquistar. Com tropas selecionadas, `L` (ou **Pilhar** no painel) e um clique em uma cidade de um clã em guerra com você. Um drakkar livre leva o bando e espera na praia, fora do alcance das flechas da cidade.

- **Casas:** cada uma tem 180 de vida. Derrubada, vira um saco de até 50 de prata, que a tropa carrega até o navio. Todas as casas de uma cidade somam no máximo um terço da prata do dono.
- **Fuga:** `L` de novo (ou **Fugir**) embarca todos e volta para a sua cidade mais próxima. O navio parte sozinho com 150 de prata, ou quando não há mais casas de pé.
- **Na tela:** ao escolher o alvo, um saco marca cada casa que ainda tem prata. A barra prateada sobre o drakkar é o quanto ele já encheu, e o anel do baú encolhe até ele afundar.
- **Perseguição:** quanto mais prata, mais lento o drakkar, até 30%. A prata só conta quando chega em casa. Afundado, o navio deixa a prata boiando por 30 segundos, para o primeiro drakkar que passar. Se uma tropa morre em terra com o saco, ele volta ao dono.
- **Reconstrução:** as casas se refazem depois de 75 segundos sem ataques. A cidade não muda de dono.

Os rivais também pilham quem está em guerra com eles e tem prata guardada, e caçam os navios que os roubaram. Aldeias livres não guardam prata.

## Jarl

Cada clã começa com um jarl, que não custa prata, não se recruta e não ocupa o limite de tropas. Ele tem 116 de vida e bate como um Guerreiro; a força dele é a liderança:

- As tropas do clã a até 6 tiles dele causam 25% mais dano, e as que pegam fogo correm para a água, mesmo recrutas.
- Com o bando em combate, ele fica atrás da linha. Uma ordem dada só a ele é obedecida.
- Selecionado, ele mostra no chão até onde a liderança chega. O botão do jarl (tecla J) o encontra e seleciona, e uma bandeira do clã marca onde ele está no minimapa.
- Se ele cai, ou afunda com o drakkar, todos os clãs ficam sabendo e o bônus acaba. Em 2 minutos o veterano com mais abates herda o posto; sem veterano, chega outro na cidade mais forte.
- Os rivais seguem as mesmas regras e recuam o jarl deles, quando há cidade na ilha, ao perder 40% da vida.

## Holmgang

Duelo entre os jarls de dois clãs em guerra, até o primeiro sangue. Escolha um clã no topo e use **Holmgang**, ou responda ao desafio de um rival. A partida para enquanto o duelo acontece.

- **Golpes:** cada jarl tem 3 escudos, o desafiado bate primeiro e os golpes se alternam, no alto ou embaixo. Escudo no lado certo segura; no errado, quebra. Sem escudos, o próximo erro é sangue. No teclado, as setas para cima e para baixo escolhem o lado.
- **Ler o rival:** cada jarl rival dá 65% dos golpes no lado preferido, e guarda mais o lado que você repete. **Deixar com o jarl** resolve o resto na sorte.
- **Resultado:** o perdedor entrega até 200 de prata e metade do ferro, da madeira e da comida, e o jarl dele fica com 30% da vida. O vencedor ganha 10 de honra. A trégua dura 1 minuto e meio, só entre os dois clãs, e rompê-la custa 40 de honra.
- **Recusar:** custa 20 de honra, menos para o dono de um Grande Salão. Deixar o desafio passar é recusar. O mesmo clã só desafia o mesmo rival de novo depois de 5 minutos.
- **No Ragnarök:** a guerra continua, o jarl que perde morre, e o clã dele perde 7 espaços do limite de tropas para sempre, a cada derrota, até sobrarem 10. Recusar também entrega um quarto do ferro, da madeira e da comida a quem desafiou.
- **Os rivais** desafiam quando a guerra está equilibrada e se arrasta, ou quando lutam em duas frentes; no Ragnarök, quando estão perdendo. Recusam se têm 1,5 vez a força do desafiante, e fora do Ragnarök não há duelo com o dono de um Grande Salão. Entre si, resolvem na sorte e você só recebe o aviso.

## Veteranos

Cada tropa ganha experiência. O próprio desenho mostra o nível, e cada uma sai diferente: o formato dos chifres, os cortes e o enfeite da arma são sorteados.

| Nível | Na tela | Como chega | Ganha |
|---|---|---|---|
| Recruta | sem cortes nem enfeites | ao nascer | – |
| Calejado | chifres, um corte e um enfeite na arma | 2 abates, ou 3 minutos parada e fora de combate perto de uma cidade sua com foco Militar | +10% de vida e dano |
| Veterano | chifres maiores, dois cortes e dois enfeites | 5 abates | +20% de vida e dano |

Ao virar veterana, a tropa ganha nome e apelido, como Ulf Quebra-Escudos. Clique só nela para ver.

O abate conta para quem dá o golpe final; tomar cidades e derrubar torres não conta. Drakkars não ganham nível. Tropas feridas se curam perto das suas cidades, então vale recuar as experientes: o botão da medalha no painel seleciona só elas.

Os rivais seguem as mesmas regras. Eles recuam tropas experientes muito feridas quando há cidade deles na ilha e deixam os feridos de guarda. O treino em cidade Militar é a especialidade do rival agressivo, que usa esse foco nas cidades grandes.

## Emboscadas

Dentro da floresta e logo atrás dos picos, uma tropa fica escondida: os outros clãs não a veem nem a atacam até chegarem a 2,5 tiles dela. Quem ataca aparece por 4 segundos, e a [mata em chamas](#floresta-em-chamas) não esconde ninguém. Vale para todos os clãs, com ou sem névoa. As suas tropas escondidas ficam translúcidas, e o painel mostra quantas são.

## Grande Salão

Uma Fortaleza pode erguer o **Grande Salão** (1.200 de prata, 60 s), um por clã. Todos veem onde ele está, mesmo com névoa. Pronto e de pé por 5 minutos, ele dá a vitória ao dono, e só a ele. Se a cidade cair, a obra se perde.

**É tudo ou nada.** Quem começa a obra entra em guerra na hora com todos os outros clãs, aliados inclusive, e não faz paz, pacto, aliança, trégua nem holmgang que pare a guerra enquanto o Salão existir. Cada pacto, aliança ou trégua que isso rompe custa 40 de honra; no celular, o primeiro toque no botão mostra esse aviso e o segundo ergue. Se o Salão cai, as guerras continuam até alguém fazer as pazes.

- O fogo na cidade pausa a contagem, que depois segue de onde parou. O fogo nas torres não pausa, e a obra de 1 minuto segue mesmo em chamas.
- Os clãs ameaçados aceitam muito melhor a paz, os pactos e as alianças entre si, também quando a proposta é sua.
- No Ragnarök definitivo, ainda há acordos enquanto existir um Grande Salão. Quando o último cai, todos voltam à guerra.
- Os rivais também constroem o deles, quando têm pelo menos 70% da força somada de todos os outros, e atacam juntos o dos outros.

## Rituais

Um lugar de torre também aceita um **altar** (150 de prata, 20 s, 500 de vida), um por clã. Com ele de pé, o clã junta Fé, até 100: 12 por minuto, mais 2 por cidade extra, 1 por tropa que mata ou morre e 10 por oferenda de 20 de comida. No painel **Rituais** (`B`), escolha um e clique ou toque no lugar.

| Ritual | Fé | Efeito |
|---|---|---|
| Olho de Odin | 25 | Revela uma área grande por 20 s, inclusive tropas escondidas |
| Bênção de Freyr | 35 | Cura 30 de vida das suas tropas na área, em 10 s |
| Fúria de Tyr | 45 | Suas tropas na área causam +25% de dano por 20 s |
| Chamado de Thor | 50 | Chuva ou ventania por 60 s, para todos os clãs |

Cada clã tem ainda um ritual só seu:

| Clã | Ritual | Fé | Efeito |
|---|---|---|---|
| Corvo | Asas do Corvo | 60 | Leva até 10 tropas selecionadas, juntas, para uma cidade sua. Selecione as tropas, escolha o ritual e aponte a cidade, no mapa ou no minimapa |
| Lobo | Uivo de Fenrir | 50 | Inimigos na área 30% mais lentos por 15 s |
| Urso | Pele de Urso | 50 | Suas tropas na área sofrem 30% menos dano por 15 s |
| Serpente | Sopro de Jörmungandr | 60 | Névoa venenosa: 3 de dano por segundo nos inimigos dentro dela, por 12 s |

A Serpente começa a partida com o altar pronto e junta 50% mais Fé.

Um círculo aparece no chão 3 s antes do efeito, à vista de quem enxerga o lugar. As bênçãos pegam as tropas que estão na área quando ele se fecha. Depois de cada ritual o clã espera 45 s. Se o altar for destruído ou a cidade dele for tomada, metade da Fé se perde. Os rivais também usam rituais.

## Clima

O tempo abre por 80 a 150 segundos entre uma chuva ou ventania e outra, que duram de 45 a 75. Vale para todos os clãs; o ícone ao lado do relógio mostra o tempo atual.

- **Chuva:** tropas em terra andam 20% mais devagar e a produção de comida sobe 50%. Drakkars não mudam. Os pingos abrem ondas na água, e o chão escurece e forma poças que secam em cerca de 35 segundos (só visual). O [fogo](#fogo) se apaga, também nas matas e nos barcos.
- **Ventania:** a floresta não esconde mais ninguém (os picos, sim) e os arqueiros erram 1 em cada 4 flechas. Cidades e drakkars atiram normalmente. O fogo se espalha pelas cidades e pelas matas.

## Controles

| Ação | Comando |
|---|---|
| Selecionar | Clique, ou arraste uma caixa (Shift soma). Drakkars só entram na caixa quando não há tropas nela |
| Selecionar todas do mesmo tipo na tela | Clique duplo |
| Mover, atacar, embarcar, desembarcar | Botão direito no alvo |
| Avançar atacando | `A` e clique |
| Encadear ordens | `Shift` + botão direito |
| Pausar o jogo e dar ordens, ou voltar | `P` |
| Traçar a formação das tropas selecionadas | `D` e arrastar |
| Acampar em ilha sem cidade sua | `K` |
| Parar | `S` |
| Ligar ou desligar as flechas incendiárias dos arqueiros e da Guarda Skadi selecionados | `I` |
| Queimar a mata, com o Fogo ligado | `A` e clique em uma árvore |
| Pilhar uma cidade inimiga; durante a pilhagem, fugir | `L` + clique; `L` |
| Exército inteiro / capital | `F` / `H` |
| Recolher às cidades as tropas selecionadas, ou todas (3 para Defesa, 2 para Economia, 1 para Militar) | `G` |
| Recrutar na cidade selecionada: guerreiro, lanceiro, arqueiro, Fúria Thor, Muralha Heimdall, Guarda Skadi, drakkar | `Q` `W` `E` `Z` `N` `U` `R` |
| Treinar o clã inteiro / relações entre os clãs / recursos / rituais | `T` / `C` / `X` / `B` |
| Criar grupo (cada tropa fica em um só) / chamar grupo | `Shift`+`1`-`9` / `1`-`9` |
| Câmera | Setas, borda da tela, botão do meio, minimapa |
| Ver o nome e a explicação de um botão | Passar o mouse (no toque, segurar o dedo) |
| Minimizar ou abrir o minimapa | Seta ao lado dele |
| Zoom / velocidade / som / menu da partida | Roda do mouse / `V` / `M` / `O` |
| Ir ao último alerta | `Espaço` |
| Próxima tropa parada longe de casa | `.` |

Guerreiro vence Arqueiro, Arqueiro vence Lanceiro, Lanceiro vence Guerreiro. Quem leva vantagem dá +75% de dano.

- **Guerreiro**: o escudo segura as flechas, que o ferem 25% menos.
- **Lanceiro**: bate antes, com a arma mais comprida, mas não tem proteção: flechas o ferem 25% mais.
- **Arqueiro**: atira de longe e é frágil de perto.

Os rivais usam as mesmas regras: metade das tropas que recrutam responde às que veem perto de suas cidades.

## Tropas de pesquisa

Três tropas ficam fora desse triângulo e precisam ser liberadas no painel `X`, uma vez por partida. Os rivais também as pesquisam.

| Tropa | Pesquisa | Custo | Como luta |
|---|---|---|---|
| Fúria Thor | 150 prata, 40 ferro, 20 madeira | 95 prata | Machado dinamarquês, de duas mãos: vence qualquer tropa corpo a corpo uma contra uma. Sem escudo: flechas a ferem 75% mais |
| Muralha Heimdall | 120 prata, 40 madeira, 20 comida | 70 prata | Escudo grande: muita vida e pouco dano; flechas a ferem 60% menos. Fica à frente na formação |
| Guarda Skadi | 150 prata, 50 madeira, 20 ferro | 125 prata | Alcance de 14 tiles, de uma praia à outra. Na própria ilha acerta qualquer inimigo; em outra ilha, só quem está na areia. Navios, só com flechas incendiárias |

As três são grandes: cada uma ocupa **dois espaços**, no limite de tropas e no drakkar.

"Flechas" são as de arqueiros, cidades, torres e drakkars.

## Pausa

`P` (ou o botão de pausa no topo) para o mundo, mas não o jogador: câmera, seleção, ordens, recrutamento e rituais continuam valendo, e tudo começa a ser cumprido quando o jogo volta a andar. O traço no mapa mostra as ordens das tropas selecionadas.

Uma ordem nova troca a anterior; com `Shift` (ou **Encadear**, no celular) ela entra depois das outras. Embarcar, atravessar o mar e pilhar também encadeiam: o bando se junta, chama o drakkar e parte. Eles são sempre o último passo, porque a bordo a fila se perde.

## Desenhar a formação

Com tropas selecionadas, aperte `D` (ou **Formação** no painel) e arraste no mapa. Círculos mostram o lugar de cada uma antes de soltar. Traço comprido espalha as tropas; curto forma fileiras, com os arqueiros atrás. Cada tropa vai para o lugar mais perto dela, contorna pedras e volta a ele se for empurrada. Botão direito ou `Esc` cancela, e `Shift` encadeia o traço depois das ordens atuais. O traço precisa ficar na ilha onde as tropas estão; drakkars e quem está em outra ilha não entram.

## No celular

`npm run celular` abre o jogo para os aparelhos da mesma rede Wi-Fi e mostra o endereço para digitar no navegador do celular. Jogue com ele deitado. O PC continua com mouse e teclado; a interface segue o último usado.

| Gesto | Efeito |
|---|---|
| Tocar em tropa, cidade ou torre | Selecionar (duas vezes: todas do mesmo tipo na tela) |
| Tocar no mapa ou no inimigo | Mover ou atacar com as tropas selecionadas |
| Arrastar | Câmera; soltar no meio do movimento dá embalo, e um toque para |
| Pinça | Zoom contínuo, de 0,75x (ilha inteira) a 4x |
| Segurar e arrastar | Caixa de seleção |
| Botão **Formação** e arrastar | Traçar onde as tropas ficam; um segundo dedo cancela |

Botões substituem o teclado: exército inteiro, capital, grupos (`+1` a `+3` guardam), avançar, encadear ordens, ponto de encontro da cidade e `✕` para limpar a seleção.

### Aplicativo Android

A pasta `android/` é um projeto do Android Studio: abra essa pasta, espere a sincronização, escolha o emulador ou o celular ligado por USB e aperte Run. O jogo vai dentro do aplicativo e funciona sem internet nem servidor. Os arquivos são copiados daqui a cada compilação, então não há segunda versão do código. Precisa do Android 8 ou mais novo, com o Android System WebView atualizado.

## Treinar o clã

O painel `T` divide um pedido entre todas as suas cidades: peso 3 para foco Militar, 2 para Defesa e 1 para Economia. O que não cabe na fila de uma cidade (10 tropas) passa para as outras, na mesma ordem.

## Mar congelado

- Três minutos antes do Ragnarök, os canais de até 8 tiles congelam, da praia para o meio. O aviso sai um minuto antes. No Viking, congelam aos 5 minutos e derretem quando a trégua recua o Ragnarök.
- No gelo, as tropas atravessam a pé e lutam como em terra. Um drakkar não passa por ele. Nenhum porto nem ilha perde a saída para o mar aberto.
- Drakkar parado no canal fica **preso**: não navega, mas ainda atira. Tropas do clã a até 2,5 tiles abrem o gelo em 12 segundos, divididos entre até quatro. Os rivais atacam os presos e soltam os deles.
- Dez segundos depois de o gelo estalar, ele derrete. Tropas paradas saem sozinhas; quem ficar em cima afunda.
- A neve cobre o chão, as construções, as árvores e as serras, e a chuva cai em flocos. Só visual: o tempo vale as mesmas regras.

## Acampamento de guerra

Tropas que somem 4 espaços, em uma ilha onde você não tem cidade, erguem um acampamento com `K` (ou **Acampar** no painel): 80 de prata, 20 de madeira e 12 s com elas paradas ao lado. Ele tem 200 de vida, enxerga 10 tiles na névoa e cura 2% da vida por segundo de quem está a até 8 tiles, 8 s depois do último golpe que a tropa levou.

- Fica a 12 tiles ou mais de cidades e torres de outros clãs e a 8 de aldeias livres. Em ilha com cidade de clã, só se vocês estiverem em guerra.
- Um por clã: erguer outro desmonta o antigo.
- **Reunir aqui**, no painel dele, manda para lá os recrutas de todas as cidades, de drakkar se preciso. Eles partem juntos, com 12 espaços ou depois de 15 s. O botão direito nele, com uma cidade selecionada, vale só para ela.
- Quase todo mapa tem duas **ilhotas** sem cidade, com um recurso de 1 estrela. Quem acampa fica com o recurso, e cada ilhota aceita um clã por vez.
- Inimigos o derrubam, e flechas incendiárias o acendem. Os rivais também disputam as ilhotas e acampam perto do inimigo quando perdem força.

## Ilhas e recursos

Cada ilha tem um recurso, com riqueza de 1 a 3 estrelas; a grande, com três cidades, tem dois. Ter cidades nela dá o bônus ao clã inteiro, sozinho: Ferro (dano), Madeira (drakkars), Terra fértil (crescimento e tropas) ou Prata (renda). A maior ilha livre é a mais rica e a mais guardada.

O arquipélago muda a cada partida: de 6 a 9 ilhas com cidade e, quase sempre, duas ilhotas sem nenhuma, com formatos, tamanhos e posições diferentes: redondas, compridas, de cintura estreita, ferraduras, fiordes e, em alguns mapas, uma ilha grande. Os quatro clãs começam em ilhas da mesma forma, tamanho e riqueza, a distâncias parecidas dos rivais, da ilha livre mais próxima e da mais rica. Para repetir um mapa, abra o jogo com `?seed=5` (ou outro número) no endereço.

Algumas partidas têm uma ilha especial, no máximo uma: lugares reais do mundo viking, símbolos e outras mais raras. Ela toma o lugar da ilha livre mais rica, e nenhum clã começa nela. O desenho completo fica no Dicionário; no mapa, costa, mata e pedras das que não existem de verdade variam a cada partida. Quem a encontrar descobre a história.

Ferro, madeira e comida também enchem um estoque. As roças, os lenhadores e a mini mina em volta das cidades dão uma produção básica de cada um: 3 por minuto com a primeira cidade e mais 1,5 por cidade extra. A ilha do recurso soma a isso de 15 (1 estrela) a 45 por minuto quando é toda sua. No painel `X` você gasta esse estoque em sete pesquisas de três níveis (treinamento, dano, cidades, velocidade e tamanho dos drakkars, limite de tropas e crescimento) e em três que liberam tropas, e troca recursos com os outros clãs. O preço sobe quando falta estoque ao vendedor e quando ele não gosta de você. Não há comércio com quem está em guerra com você ou odeia você. Os rivais pesquisam, trocam entre si e às vezes propõem comprar de você.

## Cidadãos

Cada cidade de clã tem de 3 a 6 cidadãos, conforme o nível, que andam sozinhos entre casas, campos, cais e a mina da ilha. A renda da cidade e o recurso da ilha dependem de quantos estão trabalhando; sem ninguém, sobra um quarto. Com um inimigo por perto, eles se escondem na cidade e param de render. Quem morre é reposto em 12 segundos, desde que a cidade não esteja sob ataque. Cidade tomada leva os cidadãos junto. Eles não contam no limite de tropas.

## Guerra e honra

Os clãs começam neutros. O painel `C` mostra todas as guerras e pactos. Clique em um clã, ali ou no topo da tela, para declarar guerra, propor paz, pacto ou aliança, enviar tributo e, em guerra, pagar ou cobrar Danegeld.

- Declarar guerra dá 20 segundos de aviso e não custa honra.
- Atacar sem aviso (`A` e clique no alvo) custa 25 de honra; romper um pacto custa 40.
- **Aliança** é um pacto em que cada um entra nas guerras do outro: quando um está em guerra, o aliado entra 20 segundos depois, com aviso a todos. Cada clã tem um aliado por vez. Quem tem pacto com o inimigo do outro não pode se aliar, e quem firmou pacto com os dois lados fica de fora. Romper custa o mesmo que um pacto, e o Ragnarök desfaz todas.
- Quando um clã dispara na frente (35% acima da média dos outros), os rivais tendem a fazer as pazes entre si, buscar aliados e declarar guerra a ele. Vale também para você.
- **[Holmgang](#holmgang)** é um duelo entre jarls que vale uma trégua curta e parte dos recursos.
- **Danegeld** é prata por uma trégua de 3 minutos. O primeiro pagamento de um clã custa 200, e cada um encarece o próximo dele em 50%. Os rivais aceitam o seu. Com o dono de um Grande Salão não existe. Só aceita ser cobrado quem está perdendo ou luta em duas frentes. Eles também oferecem e cobram. Romper a trégua custa 40 de honra. No Ragnarök não existe, então no Viking só dá para usá-lo depois de encerrar o primeiro.
- Pactos rendem prata. Com honra baixa, ninguém aceita pacto e os clãs se voltam contra você.

## Travessia e fim de jogo

Mandar tropas para outra ilha chama sozinho um drakkar livre: elas embarcam, atravessam e desembarcam. Cada drakkar tem 10 espaços. A pesquisa **Casco longo** (painel `X`) libera alongar: deixe o drakkar parado em um porto seu, ou de um clã com pacto ou aliança, e use **Alongar**, por 5 de madeira. Cada vez soma 4 espaços e deixa aquele drakkar mais comprido, uma por nível da pesquisa, até 22.

A partir dos 15 minutos começa o Ragnarök: todo pacto cai, todos entram em guerra e as muralhas enfraquecem e o limite de tropas encolhe aos poucos (até 40% do normal) até sobrar um clã.

Para repetir um mapa, use `?seed=6` no endereço.

## Configurações

O botão **Configurações** fica na tela inicial e no menu da partida (`O`). As escolhas ficam guardadas no aparelho.

- **Interface:** Pequena, Normal, Grande ou Enorme. Em telas pequenas, o aumento para no que cabe.
- **Sons** e **Música:** um volume para cada. O vento e os tambores contam como música. O botão de som (`M`) continua silenciando tudo.
- **Sangue:** desligado, somem os respingos e as manchas no chão.

## Temas

O visual dos menus e painéis é escolhido em **Tema**, na tela inicial, e fica guardado no aparelho.

| Tema | Normal | Ragnarök |
|---|---|---|
| Salão | Madeira entalhada | Carbonizado, em brasa |
| Runas | Pedra rúnica | Congelada, com as runas acesas |
| Tapeçaria | Linho bordado | Rasgada, e o lobo engole o sol |
| Legacy | O azul original | Vermelho |

Quando a partida de **Continuar** já está no Ragnarök, a tela inicial também aparece nessa versão.

Cada tema é um par de arquivos em `src/themes/`: o `.js` desenha as molduras e o `.css` dá as cores. Para criar outro, some-o também a `THEMES`, em `settings.js`, e um ícone com o mesmo nome, em `sprites.js`.

## Desenvolver

`npm test` roda os testes. `node tools/simular.mjs 1 2 3` joga partidas só de IAs e mostra quem vence, para ajustar o equilíbrio; `MODO=viking` antes do comando muda a dificuldade. `node tools/duelo.mjs` põe misturas de tropas para lutar com a mesma prata e mostra quem leva vantagem. `/tools/arte.html` mostra todos os desenhos.

| Arquivo em `src/` | Papel |
|---|---|
| `config.js` | Números do jogo: tropas, cidades, focos |
| `map.js`, `path.js` | Ilhas e rotas |
| `especiais.js` | Ilhas especiais: desenho, história e sorteio |
| `sim.js`, `formation.js`, `diplomacy.js`, `economy.js`, `folk.js`, `stealth.js`, `weather.js`, `towers.js`, `camp.js`, `fire.js`, `rituals.js`, `ai.js` | Regras, formações, relações, estoque e pesquisas, cidadãos, emboscadas, clima, torres, acampamento, fogo, rituais e clãs de IA, sem depender do navegador |
| `sprites.js`, `sound.js` | Arte e som gerados por código |
| `ragnarok.js` | Música do Ragnarök, composta em segundo plano três minutos antes dele |
| `mascote-viking.js` | Mascote da tela de vitória |
| `fog.js` | O que o jogador enxerga com a névoa |
| `themes/` | Temas da interface: `wear.js` troca o tema, `paint.js` tem as ferramentas de desenho |
| `dicionario.js` | Verbetes do dicionário do menu |
| `render.js`, `hud.js`, `main.js`, `touch.js` | Tela, interface, controles e gestos |

 As regras de branches estão em [CONTRIBUTING.md](CONTRIBUTING.md).

## Créditos

Mascote viking em pixel art: Claude (Anthropic).

Fontes dos temas: Almendra e Fondamento, sob a licença OFL (textos em `src/themes/`).
