import { tr } from './lang.js';

export const TILE = 16;
export const W = 144, H = 112;
export const DT = 0.05;

// Tipos de terreno
export const DEEP = 0, SHALLOW = 1, SAND = 2, GRASS = 3, FOREST = 4, ROCK = 5;

export const NEUTRAL = -1;

// devout: multiplica toda a Fé que o clã junta; quem tem começa com o altar pronto
// id é também o nome do ritual exclusivo; about aparece no dicionário e no balão da escolha do clã. A posição 0 é a do jogador
export const CLANS = [
  { id: 'corvo', name: tr('Clã do Corvo', 'Raven Clan'), color: '#c9412f', dark: '#7d2430', about: tr('Rápido e imprevisível. As Asas do Corvo levam até 10 tropas para uma cidade sua em qualquer ilha.', 'Fast and unpredictable. Raven Wings carry up to 10 troops to one of your towns on any island.') },
  { id: 'lobo', name: tr('Clã do Lobo', 'Wolf Clan'), color: '#3f78c4', dark: '#27457f', style: 'agressivo', about: tr('Caça em bando. O Uivo de Fenrir deixa os inimigos 30% mais lentos: bom para cercar e para fugir.', 'Hunts in packs. Howl of Fenrir slows enemies by 30%: good for surrounding them and for escaping.') },
  { id: 'urso', name: tr('Clã do Urso', 'Bear Clan'), color: '#e0a526', dark: '#94601c', style: 'expansionista', about: tr('Aguenta o tranco. Com a Pele de Urso, suas tropas sofrem 30% menos dano no meio da batalha.', 'Hard to bring down. With Bear Skin, your troops take 30% less damage in the thick of battle.') },
  { id: 'serpente', name: tr('Clã da Serpente', 'Serpent Clan'), color: '#9a55b8', dark: '#5b2f78', style: 'defensivo', devout: 1.5, about: tr('Devoto dos deuses. Começa com um altar pronto, junta 50% mais Fé e solta uma névoa venenosa.', 'Devoted to the gods. Starts with a finished altar, gathers 50% more Faith and unleashes a poisonous mist.') },
];
// "Corvo", para onde o nome inteiro não cabe
export const shortName = (c) => c.name.replace(/^Clã d[oa] | Clan$/, '');
export const HOUSES = [...CLANS]; // os quatro clãs, sempre na mesma ordem
// Põe o clã escolhido na posição do jogador. O Corvo, como rival, herda o temperamento do escolhido,
// para sempre haver um agressivo, um expansionista e um defensivo. Vale para o próximo createWorld
export function playAs(id) {
  const me = HOUSES.find((c) => c.id === id) ?? HOUSES[0];
  CLANS.splice(0, CLANS.length, { ...me, style: undefined }, ...HOUSES.filter((c) => c !== me).map((c) => (c.style ? c : { ...c, style: me.style })));
}
export const NEUTRAL_CLAN = { name: tr('Aldeões livres', 'Free villagers'), color: '#b9b3a0', dark: '#716c62' };
export const clanOf = (o) => CLANS[o] ?? NEUTRAL_CLAN;

// range e speed em tiles; train e cd em segundos
export const UNITS = {
  axe: { name: tr('Guerreiro', 'Warrior'), plural: tr('Guerreiros', 'Warriors'), hp: 62, dmg: 9, range: 1.1, speed: 2.1, cd: 0.9, cost: 40, train: 7, beats: 'bow', pierced: 0.75 },
  spear: { name: tr('Lanceiro', 'Spearman'), plural: tr('Lanceiros', 'Spearmen'), hp: 70, dmg: 8, range: 1.5, speed: 2.3, cd: 1, cost: 40, train: 7, beats: 'axe', pierced: 1.25 },
  bow: { name: tr('Arqueiro', 'Archer'), plural: tr('Arqueiros', 'Archers'), hp: 48, dmg: 9, range: 5, speed: 2.2, cd: 1.3, cost: 45, train: 8, beats: 'spear' },
  // short: nome nos botões estreitos; needs: pesquisa que libera a tropa; pierced: quanto cada flecha fere.
  // beats nulo, e não ausente: cidades e torres não têm tipo, e undefined === undefined daria a vantagem contra elas
  dane: { name: tr('Fúria Thor', 'Thor Fury'), short: tr('Fúria', 'Fury'), plural: tr('Fúrias Thor', 'Thor Furies'), hp: 90, dmg: 22, range: 1.4, speed: 1.9, cd: 1.3, cost: 95, size: 2, train: 14, beats: null, needs: 'longaxes', pierced: 1.75, hint: tr('Golpe pesado com as duas mãos, sem escudo: flechas a ferem 75% mais', 'Heavy two-handed blow, no shield: arrows hurt it 75% more') },
  shield: { name: tr('Muralha Heimdall', 'Heimdall Wall'), short: tr('Muralha', 'Wall'), plural: tr('Muralhas Heimdall', 'Heimdall Walls'), hp: 150, dmg: 6, range: 1.1, speed: 1.9, cd: 1, cost: 70, size: 2, train: 10, beats: null, needs: 'shields', pierced: 0.4, hint: tr('Aguenta muito e bate pouco: flechas a ferem 60% menos', 'Takes a lot and hits lightly: arrows hurt it 60% less') },
  // sand: em outra ilha, só acerta quem está pisando na areia. O alcance cobre o canal entre quase todas as ilhas vizinhas
  // draw: segundos puxando o arco antes de cada tiro
  skadi: { name: tr('Guarda Skadi', 'Skadi Guard'), short: 'Skadi', plural: tr('Guardas Skadi', 'Skadi Guards'), hp: 90, dmg: 32, range: 14, sight: 15, speed: 1.7, cd: 2.4, draw: 0.9, cost: 125, size: 2, train: 16, beats: null, needs: 'longbows', sand: true, hint: tr('Alcance enorme. Em outra ilha, só acerta quem está na areia. Com o Fogo ligado, queima drakkars', 'Huge range. On another island, only hits targets on the sand. With Fire on, it burns longships') },
  // sem custo: não se recruta (src/jarl.js)
  jarl: { name: 'Jarl', plural: 'Jarls', hp: 116, dmg: 9, range: 1.1, speed: 2.1, cd: 0.9, size: 0, beats: null, hint: tr('Lidera as tropas em volta', 'Leads the troops around him') },
  ship: { name: tr('Drakkar', 'Longship'), plural: tr('Drakkars', 'Longships'), hp: 240, dmg: 8, range: 5.5, speed: 4, cd: 1.1, cost: 90, train: 14, cap: 10, longer: { timber: 5 } },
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
  { name: tr('Acampamento', 'Camp'), hp: 380, dmg: 7, pop: 8, silver: 0.9, grow: 90 },
  { name: tr('Vila', 'Village'), hp: 620, dmg: 9, pop: 12, silver: 1.5, grow: 190 },
  { name: tr('Cidade', 'City'), hp: 950, dmg: 12, pop: 16, silver: 2.2, grow: 340 },
  { name: tr('Fortaleza', 'Fortress'), hp: 1500, dmg: 16, pop: 20, silver: 3, grow: Infinity },
];
export const POP_MAX = 100;
// Ragnarök: a partir daqui as muralhas enfraquecem, para toda partida ter fim
export const RAGNAROK = 15 * 60;
// boost: renda e crescimento dos rivais; rush: fração dos prazos de paciência deles
export const MODES = {
  guia: { name: 'Tutorial', icon: 'home', boost: 0.6, rush: 2 },
  normal: { name: 'Normal', icon: 'eco', boost: 1, rush: 1 },
  hard: { name: tr('Difícil', 'Hard'), icon: 'mil', boost: 1.35, rush: 0.6 },
  viking: { name: 'Viking', icon: 'war', boost: 1.35, rush: 0.6 },
};
export const QUEUE_MAX = 10;
export const SHARE = { mil: 3, def: 2, eco: 1 }; // peso de cada foco no treinamento dividido
export const GUARD_SHARE = { def: 3, eco: 2, mil: 1 }; // e ao recolher o exército
export const SHIP_MAX = 6; // fora do limite de tropas: exército cheio não pode ficar preso na ilha

export const FOCUS = {
  eco: { name: tr('Economia', 'Economy'), hint: tr('Mais prata e crescimento mais rápido', 'More silver and faster growth'), silver: 1.5, grow: 1.5, train: 1, cost: 1, dmg: 1, hp: 1, repair: 1 },
  mil: { name: tr('Militar', 'Military'), hint: tr('Recruta em metade do tempo, 20% mais barato, e treina as tropas paradas ali', 'Recruits in half the time, 20% cheaper, and drills the troops stationed there'), silver: 1, grow: 0.8, train: 2, cost: 0.8, dmg: 1, hp: 1, repair: 1 },
  def: { name: tr('Defesa', 'Defense'), hint: tr('Muralha, flechas e reparo mais fortes', 'Stronger walls, arrows and repairs'), silver: 0.9, grow: 1, train: 1, cost: 1, dmg: 1.8, hp: 1.4, repair: 4 },
};

// Bônus por ponto de riqueza; o clã recebe a fração das cidades que tem na ilha
export const RESOURCES = {
  iron: { name: tr('Ferro', 'Iron'), icon: 'iron', dmg: 0.1, hint: (n) => tr(`+${Math.round(n * 10)}% de dano`, `+${Math.round(n * 10)}% damage`) },
  timber: { name: tr('Madeira', 'Timber'), icon: 'timber', cost: 0.15, speed: 0.12, hint: (n) => tr(`Drakkars ${Math.round(Math.min(n * 15, 60))}% mais baratos e ${Math.round(n * 12)}% mais rápidos`, `Longships ${Math.round(Math.min(n * 15, 60))}% cheaper and ${Math.round(n * 12)}% faster`) },
  fertile: { name: tr('Terra fértil', 'Fertile land'), icon: 'fertile', grow: 0.2, pop: 4, hint: (n) => tr(`Cidades crescem ${Math.round(n * 20)}% mais rápido, +${Math.floor(n * 4)} tropas`, `Towns grow ${Math.round(n * 20)}% faster, +${Math.floor(n * 4)} troops`) },
  silver: { name: tr('Prata', 'Silver'), icon: 'mine', silver: 0.9, hint: (n) => tr(`+${(n * 0.9).toFixed(1)} prata/s`, `+${(n * 0.9).toFixed(1)} silver/s`) },
};

// Recursos que viram estoque: RATE por segundo e por ponto de riqueza. Prata já é a moeda.
export const STOCKS = ['iron', 'timber', 'fertile'];
export const GOODS = { iron: tr('Ferro', 'Iron'), timber: tr('Madeira', 'Timber'), fertile: tr('Comida', 'Food'), silver: tr('Prata', 'Silver') };
export const RATE = 0.25;
// Produção básica de cada estoque por segundo: 3 por minuto com a primeira cidade, 1,5 a mais por cidade extra
export const BASIC = { first: 0.05, more: 0.025 };
export const TECH_MAX = 3;
// gain por nível; main paga todos os níveis, second entra do nível 2 em diante.
// Com cost fixo, a pesquisa tem um nível só e libera uma tropa
export const RESEARCH = {
  forge: { name: tr('Forja', 'Forge'), main: 'iron', second: 'timber', gain: 0.12, hint: (n) => tr(`Treinamento ${Math.round(n * 100)}% mais rápido`, `Training ${Math.round(n * 100)}% faster`) },
  blades: { name: tr('Lâminas', 'Blades'), main: 'iron', second: 'fertile', gain: 0.08, hint: (n) => tr(`+${Math.round(n * 100)}% de dano das tropas`, `+${Math.round(n * 100)}% troop damage`) },
  walls: { name: tr('Paliçadas', 'Palisades'), main: 'timber', second: 'iron', gain: 0.15, hint: (n) => tr(`Cidades resistem ${Math.round(n * 100)}% mais`, `Towns are ${Math.round(n * 100)}% tougher`) },
  sails: { name: tr('Velas', 'Sails'), main: 'timber', second: 'fertile', gain: 0.12, hint: (n) => tr(`Drakkars ${Math.round(n * 100)}% mais rápidos`, `Longships ${Math.round(n * 100)}% faster`) },
  hull: { name: tr('Casco longo', 'Long hull'), main: 'timber', second: 'iron', gain: 4, hint: (n) => tr(`Por ${UNITS.ship.longer.timber} de madeira cada vez, libera alongar o drakkar até +${Math.round(n)} espaços`, `For ${UNITS.ship.longer.timber} timber each time, lets you lengthen a longship by up to +${Math.round(n)} spaces`) },
  barns: { name: tr('Celeiros', 'Granaries'), main: 'fertile', second: 'timber', gain: 6, hint: (n) => tr(`+${Math.round(n)} espaços no limite de tropas`, `+${Math.round(n)} spaces in the troop limit`) },
  feasts: { name: tr('Banquetes', 'Feasts'), main: 'fertile', second: 'iron', gain: 0.15, hint: (n) => tr(`Cidades crescem ${Math.round(n * 100)}% mais rápido`, `Towns grow ${Math.round(n * 100)}% faster`) },
  longaxes: { name: tr('Fúria Thor', 'Thor Fury'), cost: { silver: 150, iron: 40, timber: 20 }, gain: 1, hint: () => tr('Libera a tropa de golpe pesado, fraca contra flechas', 'Unlocks the heavy-hitting troop, weak against arrows') },
  shields: { name: tr('Muralha Heimdall', 'Heimdall Wall'), cost: { silver: 120, timber: 40, fertile: 20 }, gain: 1, hint: () => tr('Libera a tropa resistente, que segura a frente e as flechas', 'Unlocks the tough troop that holds the front line and stops arrows') },
  longbows: { name: tr('Guarda Skadi', 'Skadi Guard'), cost: { silver: 150, timber: 50, iron: 20 }, gain: 1, hint: () => tr('Libera o arqueiro que atira de uma praia à outra', 'Unlocks the archer that shoots from one beach to another') },
};
export const techTop = (id) => (RESEARCH[id].cost ? 1 : TECH_MAX);
