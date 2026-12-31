import { tr } from './lang.js';

const PALETA = {O:'#D97757',S:'#B85C3E',o:'#6E3222',W:'#FFFFFF',K:'#2B1E17',P:'#F4B09A',L:'#DCE3EA',G:'#A7B1BC',g:'#4E5763',H:'#F2EFE6',h:'#C9B994',B:'#3A6EA5',Y:'#FFD479',t:'#8A5A33',d:'#5A3820'};
const LARGURA = 28, ALTURA = 24;

const CORPO = [
"....gggggg....",
"..ggGLLGGGgg..",
".gGGLGYYGGGGg.",
".gGGGYYYYGGGg.",
".gGGGGYYGGGGg.",
"gtYttttttttYtg",
"oOOOOOOOOOOOOo",
"oOOWKOOOOWKOOo",
"oOOKKOOOOKKOOo",
"oPPOOOOOOOOPPo",
"oOOOOOKKOOOOOo",
"oOOOOOOOOOOOOo",
".oSSSSSSSSSSo.",
"..oooooooooo..",
"...oo....oo..."];
const CHIFRE = [
"H....",
"HH...",
"HHh..",
".HHhh",
"..HHh"];
const ESCUDO = [
"..ddddd..",
".dBBWBBd.",
"dBBBWBBBd",
"dBBgggBBd",
"dWWgYgWWd",
"dBBgggBBd",
"dBBBWBBBd",
".dBBWBBd.",
"..ddddd.."];
const MACHADO = [
"...t..",
".LGtg.",
"LGGtGg",
"LGGtGg",
"LGGtg.",
".L.t..",
"...t..",
"...t..",
"...t..",
"...t..",
"...t.."];
const BRACO = ["ooo", "oOo", "ooo"];
const BRACO_ALTO = [".ooo", ".oOo", "oOOo", "oOo.", "oo.."];
const FAISCA = [".Y.", "YYY", ".Y."];
const OLHO_FELIZ = [".K.", "K.K"];
const PELE = ["OO", "OO"];
const BOCA_ABERTA = ["KKKK", ".PP."];

const espelhar = p => p.map(l => [...l].reverse().join(''));

function compor(camadas){
  const r = Array.from({length: ALTURA}, () => Array(LARGURA).fill('.'));
  camadas.forEach(([peca, x, y]) => peca.forEach((l, j) => [...l].forEach((c, i) => {
    if (c !== '.') r[y + j][x + i] = c;
  })));
  return r.map(l => l.join(''));
}

const CHIFRES = [[CHIFRE, 4, 6], [espelhar(CHIFRE), 19, 6]];
const VIKING = [...CHIFRES, [CORPO, 7, 8]];

const POSES = {
  Normal: compor([...VIKING, [BRACO, 5, 18], [BRACO, 20, 18]]),
  Escudo: compor([...VIKING, [MACHADO, 20, 12], [BRACO, 21, 18], [ESCUDO, 1, 14]]),
  'Vitória': compor([
    ...VIKING, [MACHADO, 22, 0], [BRACO_ALTO, 21, 11], [espelhar(BRACO_ALTO), 3, 11], [FAISCA, 3, 1], [FAISCA, 13, 3],
    [PELE, 10, 15], [PELE, 16, 15], [OLHO_FELIZ, 9, 15], [OLHO_FELIZ, 16, 15], [BOCA_ABERTA, 12, 18]
  ])
};

// Piscar: apaga a linha de cima dos olhos; na Vitória eles já estão fechados.
const LINHA_OLHOS = 15;
const piscada = g => g.map((l, y) => y === LINHA_OLHOS ? l.replace(/WK/g, 'OO') : l);

function autoTeste(){
  Object.entries(POSES).forEach(([nome, grade]) => {
    if (grade.length !== ALTURA) throw new Error(nome + ': altura ' + grade.length);
    grade.forEach((linha, i) => {
      if (linha.length !== LARGURA) throw new Error(nome + ': largura na linha ' + i);
      [...linha].forEach(c => {
        if (c !== '.' && !PALETA[c]) throw new Error(nome + ': cor desconhecida ' + c);
      });
    });
  });
  return true;
}

function montarMascote(container, opcoes){
  const cfg = Object.assign({tamanho: 160, pose: 'Normal', piscar: true}, opcoes || {});
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${LARGURA} ${ALTURA}`);
  svg.setAttribute('width', cfg.tamanho);
  svg.setAttribute('height', cfg.tamanho * ALTURA / LARGURA);
  svg.setAttribute('shape-rendering', 'crispEdges');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', tr('Mascote viking do Claude', 'Claude Viking mascot'));
  container.appendChild(svg);

  function desenhar(grade){
    svg.textContent = '';
    grade.forEach((linha, y) => [...linha].forEach((c, x) => {
      if (c === '.') return;
      const r = document.createElementNS(NS, 'rect');
      r.setAttribute('x', x); r.setAttribute('y', y);
      r.setAttribute('width', 1); r.setAttribute('height', 1);
      r.setAttribute('fill', PALETA[c]);
      svg.appendChild(r);
    }));
  }

  let atual = POSES[cfg.pose] || POSES.Normal;
  desenhar(atual);

  let timer = null;
  if (cfg.piscar && !matchMedia('(prefers-reduced-motion: reduce)').matches){
    timer = setInterval(() => {
      desenhar(piscada(atual));
      setTimeout(() => desenhar(atual), 160);
    }, 3000);
  }

  return {
    trocarPose(nome){ atual = POSES[nome] || POSES.Normal; desenhar(atual); },
    destruir(){ clearInterval(timer); svg.remove(); }
  };
}

export const MascoteViking = {PALETA, POSES, montarMascote, autoTeste};
