// Só para testar os temas antes de aprovar: apagar este arquivo e a chamada em main.js antes de juntar na main
export function testarTemas(game) {
  const b = document.createElement('button');
  b.id = 'teste-tema';
  b.textContent = 'Testar Ragnarök';
  b.style.cssText = 'position:fixed;right:8px;bottom:8px;z-index:5;background:#ff4fa3;border:2px solid #a81f63;border-image:none;color:#2a0718;font-weight:700';
  b.onclick = () => {
    b.blur(); // senão a barra de espaço clicaria de novo
    const on = !document.body.classList.contains('ragnarok');
    if (game.started) Object.assign(game.w, { final: on, doom: on });
    document.body.classList.toggle('ragnarok', on);
  };
  document.body.append(b);
}
