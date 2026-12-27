# Montanhas, recursos e reputação: design

Aprovado em 27/12/2026. Três versões, nesta ordem.

## v0.4.0 Montanhas

Cordilheiras contínuas no lugar de um pico por tile: altas no miolo, baixas na borda, com sopé que se mistura à grama. Só visual; os tiles bloqueados não mudam.

## v0.5.0 Recursos das ilhas

Cada ilha tem um recurso e uma riqueza (1 a 3). Quem tem cidade nela recebe o bônus sozinho, sem trabalhadores, na proporção das cidades que controla na ilha.

| Recurso | Por ponto |
|---|---|
| Ferro | +10% de dano |
| Madeira | Drakkar 15% mais barato e 12% mais rápido |
| Terra fértil | Cidades crescem 20% mais rápido, +4 de limite de tropas |
| Prata | +0,9 prata/s |

- Ilhas natais: riqueza 1, um recurso diferente para cada clã. Neutras: 2. Central: 3. Mais riqueza, mais guardas.

## v0.6.0 Guerra e reputação

- Clãs começam **neutros**. Só quem está em guerra se ataca. Aldeias livres continuam abertas a todos.
- **Guerra declarada:** começa 20 s depois do aviso, sem custo de honra.
- **Ataque sem aviso:** guerra na hora, -25 de honra. Romper pacto: -40.
- **Honra** (0 a 100, começa em 50): pública. Pactos mantidos e guerra contra desonrados aumentam.
- **Opinião:** cada clã guarda a sua sobre cada outro. Ataques derrubam; tributo e inimigo em comum melhoram.
- **Pacto:** ninguém se ataca e os dois ganham prata do comércio.
- **Honra baixa:** ninguém aceita pacto, e as IAs se juntam contra o desonrado.
- **Ragnarök (15 min):** todos os pactos caem e todos entram em guerra. Continua havendo um só vencedor.
- O jogador pode declarar guerra, propor paz ou pacto e enviar tributo. As IAs fazem o mesmo entre si e com ele.
