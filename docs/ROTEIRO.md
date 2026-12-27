# Roteiro

## Features em teste

Cada uma é feita em um branch próprio e só entra na `main` depois de testada e aprovada. O que não agradar é descartado. Decisões de 27/12/2026.

- **Rituais, parte 1** (`feat/rituais`): altar, Fé, os quatro rituais comuns e os rivais usando. Regras e números no README.

## Ideias para depois

- **Desenhar a formação**: com um grupo ou exército selecionado, um botão deixa o jogador traçar no mapa a formação em que as tropas se posicionam. Sem desenho nem data. Deve funcionar com mouse e com toque.
- **Marcas de batalha**: a chuva lava o sangue do chão e tinge as poças. Onde já houve muito sangue, as próximas batalhas deixam ossos, machados e escudos largados. Só visual.
- **APK assinado**: o atual é de teste; para distribuir, falta a assinatura definitiva.

## Depois da parte 1: Rituais, parte 2

Um ritual exclusivo por clã, em branch próprio:

- **Corvo, Asas do Corvo** (60 de Fé): leva até 10 tropas para uma cidade sua.
- **Lobo, Uivo de Fenrir** (50): inimigos na área 30% mais lentos por 15 s.
- **Urso, Pele de Urso** (50): tropas na área recebem 30% menos dano por 15 s.
- **Serpente, Sopro de Jörmungandr** (60): névoa venenosa, até 36 de dano em 12 s.

A Serpente também começa com altar pronto, junta 50% mais Fé, usa o veneno em quem ataca suas cidades e para de juntar para torres cedo. Meta em 32 partidas simuladas: primeira a cair em no máximo 14 e pelo menos 5 vitórias. Sem rituais (v0.20.0) foram 24 e 0; com a parte 1, 18 e 1 (essa vitória com o estilo dela na vaga do jogador).

## Pendências conhecidas

- Clã da Serpente está fraco: costuma ser um dos primeiros a cair. Fica assim até a parte 2 dos Rituais.
- Tropas logo atrás de picos altos ficam parcialmente escondidas.
- Dificuldade ainda não foi ajustada com uma partida humana completa.
