// Marcas de combate no centro da cidade. Só desenho: vivem no renderer e não entram na partida salva
export const STUCK_MAX = 14; // flechas cravadas ao mesmo tempo

// estrago à mostra, de 0 a 3: um passo a cada quarto de vida perdido
export const wear = (frac) => (frac < 0.25 ? 3 : frac < 0.5 ? 2 : frac < 0.75 ? 1 : 0);

// crava a flecha com a vida que a cidade tinha logo depois; a mais antiga dá lugar quando não cabem mais
export function stick(list, frac, arrow) {
  list.push({ ...arrow, frac });
  if (list.length > STUCK_MAX) list.shift();
}

// o conserto arranca primeiro as últimas: sai cada flecha cujo dano já foi desfeito.
// A folga cobre o arredondamento de quando a vida máxima muda de foco ou nível
export const stuck = (list, frac) => list.filter((a) => frac <= a.frac + 1e-6);
