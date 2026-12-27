# Regras de branches

- `main` está sempre jogável. Nada é desenvolvido direto nela.
- Cada parte nasce em um branch: `feat/...` (novidade), `fix/...` (correção), `docs/...` (texto).
- Antes do merge: `npm test` passando e o jogo aberto no navegador.
- Merge com `git merge --no-ff`, para o histórico mostrar cada parte.
- Versões seguem `vMAIOR.MENOR.CORREÇÃO` e são marcadas com tag na `main`.
