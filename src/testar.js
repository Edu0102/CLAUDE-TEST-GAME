// Só para testar a música do Ragnarök antes de aprovar: apagar este arquivo e as 2 linhas dele em main.js antes de juntar na main
import { startDoom } from './diplomacy.js';
import { settings } from './settings.js';

export function testar(game, hud) {
  const b = document.createElement('button');
  b.textContent = 'Testar Ragnarök';
  b.style.cssText = 'position:fixed;top:46%;right:8px;z-index:5;background:#ff4fa3;border-color:#a81f63;color:#2a0718;font-weight:700;border-image:none';
  b.onclick = () => {
    b.blur(); // senão a barra de espaço clicaria de novo
    if (!game.started || game.paused || game.over) return hud.say('Comece a partida para testar');
    if (game.w.final) return hud.say('O Ragnarök já começou');
    if (game.sound.muted || !settings.music) return hud.say('Ligue o som e a música para testar');
    const { w } = game;
    hud.toast('Preparando a música: o Ragnarök começa em até 1 minuto', { color: '#ff4fa3', life: 12000 });
    b.disabled = true;
    const wait = setInterval(() => {
      if (game.w === w && !game.sound.brew()) return;
      clearInterval(wait);
      b.disabled = false;
      if (game.w === w && !w.final) startDoom(w, true);
    }, 300);
  };
  document.body.append(b);
}
