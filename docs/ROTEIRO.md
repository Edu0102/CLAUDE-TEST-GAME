# Roteiro

## Features em teste

Cada uma é feita em um branch próprio e só entra na `main` depois de testada e aprovada. O que não agradar é descartado. Decisões de 27/12/2026.

1. **Névoa de guerra** (`feat/nevoa`): liga e desliga no menu. No Viking fica sempre ligada. Vale também para os rivais, que exploram e decidem pelo que viram.
2. **Recursos, trocas e pesquisas** (`feat/pesquisas`): as ilhas produzem estoque, que os clãs trocam entre si e gastam em pesquisas, como ferro para treinar 12% mais rápido. O bônus automático das ilhas continua.
3. **Mapa procedural** (`feat/mapa`): número, tamanho e posição das ilhas mudam a cada partida, com começo parecido para os quatro clãs.
4. **Cidadãos** (`feat/cidadaos`): andam entre casas, campos e minas e geram a produção sozinhos. Inimigos podem matá-los e derrubar a renda.

## Backlog

Pedidos de 27/12/2026, ainda sem versão definida.

- **Drakkars fora da seleção do exército:** eles são apoio para atravessar entre ilhas. Hoje a tecla `F` já os ignora, mas arrastar uma caixa os inclui.
  - Caixa com tropas e drakkars seleciona só as tropas.
  - Caixa só com drakkars, ou clique em um deles, continua selecionando o drakkar.
- **Botão de recolher o exército:** manda as tropas de volta e as distribui entre as cidades do clã, com peso 3 para foco Defesa, 2 para Economia e 1 para Militar.
  - O peso é por cidade, como no painel de treinamento (que usa outra ordem: Militar, Defesa, Economia).
  - Proposta: recolhe as tropas selecionadas ou, sem seleção, o exército inteiro.
  - Proposta: cada tropa vai para a cidade mais próxima que ainda tenha vaga na divisão; quem está em outra ilha volta de drakkar.

## Pendências conhecidas

- Clã da Serpente está fraco: não venceu nenhum dos 8 mapas simulados.
- Tropas logo atrás de picos altos ficam parcialmente escondidas.
- Dificuldade ainda não foi ajustada com uma partida humana completa.
