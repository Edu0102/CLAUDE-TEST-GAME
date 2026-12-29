// Só para testar as partidas salvas antes de aprovar: apagar este arquivo e a chamada em main.js antes de juntar na main
export function testar(game, hud) {
  const b = document.createElement('button');
  b.textContent = 'Fechar e reabrir';
  b.style.cssText = 'position:fixed;top:112px;left:50%;transform:translateX(-50%);z-index:5;background:#ff4fa3;border-color:#a81f63;color:#2a0718;font-weight:700';
  // recarregar esconde a página, como fechar o jogo: é isso que salva
  b.onclick = () => { b.blur(); if (game.started) location.reload(); else hud.say('Comece a partida para testar'); };
  document.body.append(b);
}
