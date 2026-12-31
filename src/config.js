export const TILE = 16;
export const W = 144, H = 112;
export const DT = 0.05;

// Tipos de terreno
export const DEEP = 0, SHALLOW = 1, SAND = 2, GRASS = 3, FOREST = 4, ROCK = 5;

export const NEUTRAL = -1;

// devout: multiplica toda a Fé que o clã junta; quem tem começa com o altar pronto
// id é também o nome do ritual exclusivo; about aparece no dicionário e no balão da escolha do clã. A posição 0 é a do jogador
export const CLANS = [
  { id: 'corvo', name: 'Clã do Corvo', color: '#c9412f', dark: '#7d2430', about: 'Rápido e imprevisível. As Asas do Corvo levam até 10 tropas para uma cidade sua em qualquer ilha.' },
  { id: 'lobo', name: 'Clã do Lobo', color: '#3f78c4', dark: '#27457f', style: 'agressivo', about: 'Caça em bando. O Uivo de Fenrir deixa os inimigos 30% mais lentos: bom para cercar e para fugir.' },
  { id: 'urso', name: 'Clã do Urso', color: '#e0a526', dark: '#94601c', style: 'expansionista', about: 'Aguenta o tranco. Com a Pele de Urso, suas tropas sofrem 30% menos dano no meio da batalha.' },
  { id: 'serpente', name: 'Clã da Serpente', color: '#9a55b8', dark: '#5b2f78', style: 'defensivo', devout: 1.5, about: 'Devoto dos deuses. Começa com um altar pronto, junta 50% mais Fé e solta uma névoa venenosa.' },
];
export const HOUSES = [...CLANS]; // os quatro clãs, sempre na mesma ordem
// Põe o clã escolhido na posição do jogador. O Corvo, como rival, herda o temperamento do escolhido,
// para sempre haver um agressivo, um expansionista e um defensivo. Vale para o próximo createWorld
export function playAs(id) {
  const me = HOUSES.find((c) => c.id === id) ?? HOUSES[0];
  CLANS.splice(0, CLANS.length, { ...me, style: undefined }, ...HOUSES.filter((c) => c !== me).map((c) => (c.style ? c : { ...c, style: me.style })));
}
export const NEUTRAL_CLAN = { name: 'Aldeões livres', color: '#b9b3a0', dark: '#716c62' };
export const clanOf = (o) => CLANS[o] ?? NEUTRAL_CLAN;

// range e speed em tiles; train e cd em segundos
export const UNITS = {
  axe: { name: 'Guerreiro', plural: 'Guerreiros', hp: 62, dmg: 9, range: 1.1, speed: 2.1, cd: 0.9, cost: 40, train: 7, beats: 'bow', pierced: 0.75 },
  spear: { name: 'Lanceiro', plural: 'Lanceiros', hp: 70, dmg: 8, range: 1.5, speed: 2.3, cd: 1, cost: 40, train: 7, beats: 'axe', pierced: 1.25 },
  bow: { name: 'Arqueiro', plural: 'Arqueiros', hp: 48, dmg: 9, range: 5, speed: 2.2, cd: 1.3, cost: 45, train: 8, beats: 'spear' },
  // short: nome nos botões estreitos; needs: pesquisa que libera a tropa; pierced: quanto cada flecha fere.
  // beats nulo, e não ausente: cidades e torres não têm tipo, e undefined === undefined daria a vantagem contra elas
  dane: { name: 'Fúria Thor', short: 'Fúria', plural: 'Fúrias Thor', hp: 90, dmg: 22, range: 1.4, speed: 1.9, cd: 1.3, cost: 95, size: 2, train: 14, beats: null, needs: 'longaxes', pierced: 1.75, hint: 'Golpe pesado com as duas mãos, sem escudo: flechas a ferem 75% mais' },
  shield: { name: 'Muralha Heimdall', short: 'Muralha', plural: 'Muralhas Heimdall', hp: 150, dmg: 6, range: 1.1, speed: 1.9, cd: 1, cost: 70, size: 2, train: 10, beats: null, needs: 'shields', pierced: 0.4, hint: 'Aguenta muito e bate pouco: flechas a ferem 60% menos' },
  // sand: em outra ilha, só acerta quem está pisando na areia. O alcance cobre o canal entre quase todas as ilhas vizinhas
  // draw: segundos puxando o arco antes de cada tiro
  skadi: { name: 'Guarda Skadi', short: 'Skadi', plural: 'Guardas Skadi', hp: 90, dmg: 32, range: 14, sight: 15, speed: 1.7, cd: 2.4, draw: 0.9, cost: 125, size: 2, train: 16, beats: null, needs: 'longbows', sand: true, hint: 'Alcance enorme. Em outra ilha, só acerta quem está na areia. Com o Fogo ligado, queima drakkars' },
  // sem custo: não se recruta (src/jarl.js)
  jarl: { name: 'Jarl', plural: 'Jarls', hp: 93, dmg: 9, range: 1.1, speed: 2.1, cd: 0.9, size: 0, beats: null, hint: 'Lidera as tropas em volta' },
  ship: { name: 'Drakkar', plural: 'Drakkars', hp: 240, dmg: 8, range: 5.5, speed: 4, cd: 1.1, cost: 90, train: 14, cap: 10, longer: { timber: 5 } },
};
export const HIRES = Object.entries(UNITS).filter(([, u]) => u.cost); // as que se recrutam
// espaços que a tropa ocupa, no limite do clã e a bordo
export const sizeOf = (type) => UNITS[type].size ?? 1;
export const spaceOf = (units) => units.reduce((s, u) => s + sizeOf(u.type), 0);
// quem da lista cabe em `room` espaços, na ordem; uma tropa pequena ainda entra onde a grande não coube
export const fitting = (units, room) => units.filter((u) => sizeOf(u.type) <= room && ((room -= sizeOf(u.type)), true));
export const BONUS = 1.75;
export const PORT = 7; // a esta distância do cais o drakkar está no porto; navios param a até 4 tiles do destino
export const AGGRO = 6.5;

export const LEVELS = [
  { name: 'Acampamento', hp: 380, dmg: 7, pop: 8, silver: 0.9, grow: 90 },
  { name: 'Vila', hp: 620, dmg: 9, pop: 12, silver: 1.5, grow: 190 },
  { name: 'Cidade', hp: 950, dmg: 12, pop: 16, silver: 2.2, grow: 340 },
  { name: 'Fortaleza', hp: 1500, dmg: 16, pop: 20, silver: 3, grow: Infinity },
];
export const POP_MAX = 100;
// Ragnarök: a partir daqui as muralhas enfraquecem, para toda partida ter fim
export const RAGNAROK = 15 * 60;
// boost: renda e crescimento dos rivais; rush: fração dos prazos de paciência deles
export const MODES = {
  guia: { name: 'Tutorial', icon: 'home', boost: 0.6, rush: 2 },
  normal: { name: 'Normal', icon: 'eco', boost: 1, rush: 1 },
  hard: { name: 'Difícil', icon: 'mil', boost: 1.35, rush: 0.6 },
  viking: { name: 'Viking', icon: 'war', boost: 1.35, rush: 0.6 },
};
export const QUEUE_MAX = 10;
export const SHARE = { mil: 3, def: 2, eco: 1 }; // peso de cada foco no treinamento dividido
export const GUARD_SHARE = { def: 3, eco: 2, mil: 1 }; // e ao recolher o exército
export const SHIP_MAX = 6; // fora do limite de tropas: exército cheio não pode ficar preso na ilha

export const FOCUS = {
  eco: { name: 'Economia', hint: 'Mais prata e crescimento mais rápido', silver: 1.5, grow: 1.5, train: 1, cost: 1, dmg: 1, hp: 1, repair: 1 },
  mil: { name: 'Militar', hint: 'Recruta em metade do tempo, 20% mais barato, e treina as tropas paradas ali', silver: 1, grow: 0.8, train: 2, cost: 0.8, dmg: 1, hp: 1, repair: 1 },
  def: { name: 'Defesa', hint: 'Muralha, flechas e reparo mais fortes', silver: 0.9, grow: 1, train: 1, cost: 1, dmg: 1.8, hp: 1.4, repair: 4 },
};

// Bônus por ponto de riqueza; o clã recebe a fração das cidades que tem na ilha
export const RESOURCES = {
  iron: { name: 'Ferro', icon: 'iron', dmg: 0.1, hint: (n) => `+${Math.round(n * 10)}% de dano` },
  timber: { name: 'Madeira', icon: 'timber', cost: 0.15, speed: 0.12, hint: (n) => `Drakkars ${Math.round(Math.min(n * 15, 60))}% mais baratos e ${Math.round(n * 12)}% mais rápidos` },
  fertile: { name: 'Terra fértil', icon: 'fertile', grow: 0.2, pop: 4, hint: (n) => `Cidades crescem ${Math.round(n * 20)}% mais rápido, +${Math.floor(n * 4)} tropas` },
  silver: { name: 'Prata', icon: 'mine', silver: 0.9, hint: (n) => `+${(n * 0.9).toFixed(1)} prata/s` },
};

// Recursos que viram estoque: RATE por segundo e por ponto de riqueza. Prata já é a moeda.
export const STOCKS = ['iron', 'timber', 'fertile'];
export const GOODS = { iron: 'Ferro', timber: 'Madeira', fertile: 'Comida', silver: 'Prata' };
export const RATE = 0.25;
// Produção básica de cada estoque por segundo: 3 por minuto com a primeira cidade, 1,5 a mais por cidade extra
export const BASIC = { first: 0.05, more: 0.025 };
export const TECH_MAX = 3;
// gain por nível; main paga todos os níveis, second entra do nível 2 em diante.
// Com cost fixo, a pesquisa tem um nível só e libera uma tropa
export const RESEARCH = {
  forge: { name: 'Forja', main: 'iron', second: 'timber', gain: 0.12, hint: (n) => `Treinamento ${Math.round(n * 100)}% mais rápido` },
  blades: { name: 'Lâminas', main: 'iron', second: 'fertile', gain: 0.08, hint: (n) => `+${Math.round(n * 100)}% de dano das tropas` },
  walls: { name: 'Paliçadas', main: 'timber', second: 'iron', gain: 0.15, hint: (n) => `Cidades resistem ${Math.round(n * 100)}% mais` },
  sails: { name: 'Velas', main: 'timber', second: 'fertile', gain: 0.12, hint: (n) => `Drakkars ${Math.round(n * 100)}% mais rápidos` },
  hull: { name: 'Casco longo', main: 'timber', second: 'iron', gain: 4, hint: (n) => `Por ${UNITS.ship.longer.timber} de madeira cada vez, libera alongar o drakkar até +${Math.round(n)} espaços` },
  barns: { name: 'Celeiros', main: 'fertile', second: 'timber', gain: 6, hint: (n) => `+${Math.round(n)} espaços no limite de tropas` },
  feasts: { name: 'Banquetes', main: 'fertile', second: 'iron', gain: 0.15, hint: (n) => `Cidades crescem ${Math.round(n * 100)}% mais rápido` },
  longaxes: { name: 'Fúria Thor', cost: { silver: 150, iron: 40, timber: 20 }, gain: 1, hint: () => 'Libera a tropa de golpe pesado, fraca contra flechas' },
  shields: { name: 'Muralha Heimdall', cost: { silver: 120, timber: 40, fertile: 20 }, gain: 1, hint: () => 'Libera a tropa resistente, que segura a frente e as flechas' },
  longbows: { name: 'Guarda Skadi', cost: { silver: 150, timber: 50, iron: 20 }, gain: 1, hint: () => 'Libera o arqueiro que atira de uma praia à outra' },
};
export const techTop = (id) => (RESEARCH[id].cost ? 1 : TECH_MAX);
