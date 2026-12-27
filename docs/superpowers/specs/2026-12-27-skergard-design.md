# Skergard: design

RTS viking 2D em pixel art, jogado no navegador. O jogador comanda um clã contra três clãs de IA em um arquipélago.

**Por quê:** testar até onde o Claude chega com liberdade de design. O resultado precisa ser jogável do início ao fim.

## Regras

- **Mapa:** 7 ilhas geradas por semente. 4 são de clãs (1 jogador + 3 IAs) e 3 são neutras. Cada ilha de clã tem a capital e uma aldeia neutra.
- **Cidades:** crescem sozinhas por 4 níveis: Acampamento, Vila, Cidade, Fortaleza. O visual acompanha. Apanhar pausa o crescimento.
- **Foco da cidade:** Economia (prata e crescimento), Militar (recruta mais rápido e barato), Defesa (muralha, flechas e reparo).
- **Tropas:** controle direto. Machado > Lança > Arco > Machado. O Drakkar leva 10 tropas entre ilhas e atira flechas.
- **Conquista:** cidade com vida zerada passa para quem a derrubou, um nível abaixo.
- **Fim:** um clã sem cidades cai. Vence o último clã de pé. Alvo: 20 a 30 minutos.
- **IAs:** agressiva, expansionista e defensiva. Também lutam entre si.

## Fora do escopo

Multiplayer, celular, campanha, salvar partida, névoa de guerra.

## Abordagens consideradas

| Opção | Troca |
|---|---|
| **JavaScript puro + canvas (escolhida)** | Sem instalação nem dependências; motor básico escrito à mão |
| Phaser | Câmera e animação prontas; dependência grande |
| Godot | Melhor para Steam; exige instalação |

A simulação (`map`, `path`, `sim`, `ai`) não toca no navegador, então roda em testes no Node.
