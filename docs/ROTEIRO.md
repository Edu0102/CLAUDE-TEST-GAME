# Roteiro

## v0.7.0 (próxima)

### Painel de treinamento

Pedido: um painel que divide o treinamento entre as minhas ilhas, com prioridade Militar > Defesa > Economia.

- Um só lugar para recrutar para o clã inteiro: escolher tropa e quantidade, sem abrir cidade por cidade.
- O pedido é dividido em proporção ao foco de cada cidade: peso 3 para Militar, 2 para Defesa, 1 para Economia (decidido em 27/12/2026).
  - Exemplo: 12 machados com uma cidade de cada foco viram 6, 4 e 2.
  - O peso é por cidade: duas militares e uma de economia dividem 3:3:1.
  - Sobra de arredondamento vai para o foco de maior prioridade.
  - Cidade com fila cheia passa a parte dela para as outras, na mesma ordem de prioridade.
- Mostra cada ilha com suas cidades, foco e fila, e permite cancelar.
- Respeita prata, limite de tropas, limite de drakkars e tamanho da fila, e avisa o que não coube.
- Recrutar direto na cidade continua funcionando.

### Painel de relações

Pedido: um painel unificado com as alianças e as guerras entre todos os clãs, mantendo o mini painel de cada clã.

- Mostra os quatro clãs e a relação de cada par: guerra, guerra a caminho (com contagem), neutro ou pacto.
- Mostra a honra de cada clã e o que cada um acha de você.
- Clicar em um clã abre o mini painel atual, com as ações.
- Clãs caídos aparecem apagados. No Ragnarök, tudo vira guerra.

## Pendências conhecidas

- Clã da Serpente está fraco: não venceu nenhum dos 8 mapas simulados.
- Tropas logo atrás de picos altos ficam parcialmente escondidas.
- Dificuldade ainda não foi ajustada com uma partida humana completa.
