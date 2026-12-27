# Skergard

RTS viking em pixel art. Comande seu clã por um arquipélago, invada ilhas em drakkars e derrube três clãs de IA enquanto suas cidades crescem sozinhas.

## Jogar

Precisa do [Node.js](https://nodejs.org) 22 ou mais novo. Não há nada para instalar.

```
npm start
```

Abra http://localhost:5173.

## Controles

| Ação | Comando |
|---|---|
| Selecionar | Clique, ou arraste uma caixa (Shift soma) |
| Selecionar todas do mesmo tipo na tela | Clique duplo |
| Mover, atacar, embarcar, desembarcar | Botão direito no alvo |
| Avançar atacando | `A` e clique |
| Encadear ordens | `Shift` + botão direito |
| Parar | `S` |
| Exército inteiro / capital | `F` / `H` |
| Recrutar na cidade selecionada | `Q` `W` `E` `R` |
| Criar grupo / chamar grupo | `Shift`+`1`-`9` / `1`-`9` |
| Câmera | Setas, borda da tela, botão do meio, minimapa |
| Zoom / velocidade / pausa / som | Roda do mouse / `V` / `P` / `M` |
| Ir ao último alerta | `Espaço` |
| Próxima tropa parada longe de casa | `.` |

Machado vence Lança, Lança vence Arco, Arco vence Machado.

Mandar tropas para outra ilha chama sozinho um drakkar livre: elas embarcam, atravessam e desembarcam. A partir dos 15 minutos começa o Ragnarök, e as muralhas enfraquecem até sobrar um clã.

Para repetir um mapa, use `?seed=6` no endereço.

## Desenvolver

`npm test` roda os testes. `node tools/simular.mjs 1 2 3` joga partidas só de IAs e mostra quem vence, para ajustar o equilíbrio. `/tools/arte.html` mostra todos os desenhos.

| Arquivo em `src/` | Papel |
|---|---|
| `config.js` | Números do jogo: tropas, cidades, focos |
| `map.js`, `path.js` | Ilhas e rotas |
| `sim.js`, `ai.js` | Regras e clãs de IA, sem depender do navegador |
| `sprites.js`, `sound.js` | Arte e som gerados por código |
| `render.js`, `hud.js`, `main.js` | Tela, interface e controles |

 As regras de branches estão em [CONTRIBUTING.md](CONTRIBUTING.md).
