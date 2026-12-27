# Roteiro

## Features em teste

Cada uma é feita em um branch próprio e só entra na `main` depois de testada e aprovada. O que não agradar é descartado. Decisões de 27/12/2026.

- **Torre arqueira** (`feat/torres`): 2 lugares por cidade para construir uma torre que atira nos inimigos e enxerga longe na névoa, em 3 níveis pagos com prata e madeira. Pode ser derrubada, passa a quem toma a cidade (um nível abaixo) e os rivais também constroem. Ficaram de fora: tropas dentro da torre, tipos de torre e torres longe das cidades. A Serpente ainda constrói poucas: juntar para torres a fez cair antes nas simulações, e reforçá-la fica para os Rituais.
- **Produção básica** (`feat/producao-basica`, inclui as torres): todo clã produz 8,4 por minuto de ferro, madeira e comida com a primeira cidade, e mais 1,5 por cidade extra, para ninguém ficar travado sem um recurso. O ferro sai de uma mini mina, sempre visível ao lado da cidade.

## Ideias para depois

- **Desenhar a formação**: com um grupo ou exército selecionado, um botão deixa o jogador traçar no mapa a formação em que as tropas se posicionam. Sem desenho nem data. Deve funcionar com mouse e com toque.
- **Marcas de batalha**: a chuva lava o sangue do chão e tinge as poças. Onde já houve muito sangue, as próximas batalhas deixam ossos, machados e escudos largados. Só visual.
- **APK assinado**: o atual é de teste; para distribuir, falta a assinatura definitiva.

## Próxima grande atualização: Rituais/Religião

Atualização de magia, ainda sem desenho nem data. O fortalecimento do Clã da Serpente fica para ela.

## Pendências conhecidas

- Clã da Serpente está fraco: costuma ser um dos primeiros a cair. Fica assim até a atualização de Rituais/Religião.
- Tropas logo atrás de picos altos ficam parcialmente escondidas.
- Dificuldade ainda não foi ajustada com uma partida humana completa.
