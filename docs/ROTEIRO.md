# Roteiro

## Features em teste

Cada uma é feita em um branch próprio e só entra na `main` depois de testada e aprovada. O que não agradar é descartado. Decisões de 27/12/2026.

1. **Menu principal** (`feat/menu`): escolher a dificuldade antes de jogar.
   - Normal: o jogo como está.
   - Difícil: rivais mais fortes.
   - Viking: Ragnarök desde o começo. Dá para fazer a paz clã por clã; em paz com todos os que restam, o Ragnarök acaba. Enquanto ele estiver ativo, a honra de todos cai.
2. **Névoa de guerra** (`feat/nevoa`): liga e desliga no menu. No Viking fica sempre ligada.
3. **Recursos, trocas e pesquisas** (`feat/pesquisas`): as ilhas produzem estoque, que os clãs trocam entre si e gastam em pesquisas, como ferro para treinar 12% mais rápido. O bônus automático das ilhas continua.
4. **Mapa procedural** (`feat/mapa`): número, tamanho e posição das ilhas mudam a cada partida, com começo parecido para os quatro clãs.
5. **Cidadãos** (`feat/cidadaos`): andam entre casas, campos e minas e geram a produção sozinhos. Inimigos podem matá-los e derrubar a renda.

## Pendências conhecidas

- Clã da Serpente está fraco: não venceu nenhum dos 8 mapas simulados.
- Tropas logo atrás de picos altos ficam parcialmente escondidas.
- Dificuldade ainda não foi ajustada com uma partida humana completa.
