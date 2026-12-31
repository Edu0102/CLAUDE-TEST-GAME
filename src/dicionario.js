// Verbetes do dicionário do menu. Nomes e números saem das tabelas do jogo: tropa, nível, pesquisa ou ritual novo entra sozinho
import { UNITS, HIRES, BONUS, sizeOf, LEVELS, FOCUS, RESOURCES, RESEARCH, GOODS, BASIC, techTop, HOUSES, POP_MAX, SHIP_MAX, RAGNAROK } from './config.js';
import { TOWERS, ALTAR } from './towers.js';
import { HALL } from './hall.js';
import { JARL } from './jarl.js';
import { RITES, FAITH, REST } from './rituals.js';
import { RANKS, RANK_GAIN, DRILL } from './veterans.js';
import { researchCost } from './economy.js';
import { WARN, SURPRISE, BETRAY, TRIBUTE, GELD } from './diplomacy.js';
import { WEATHER } from './weather.js';
import { FIRE } from './fire.js';
import { PANIC } from './panic.js';
import { PLUNDER } from './plunder.js';
import { SPOT } from './stealth.js';

const num = (n) => n.toLocaleString('pt-BR', { maximumFractionDigits: 2 });
const pct = (n) => `${Math.round(n * 100)}%`;
const cost = (c) => Object.entries(c).map(([k, n]) => `${num(n)} ${GOODS[k].toLowerCase()}`).join(', ');
const { tree, ship } = FIRE;
// uma linha por atributo, com o valor de cada nível
const levels = (list, f) => list.map(f).join(' / ');

const troop = ([id, u]) => {
  const prey = u.beats && UNITS[u.beats], hunter = Object.values(UNITS).find((o) => o.beats === id);
  return {
    icon: id, name: u.name,
    text: [
      prey && `Vence ${prey.name}: +${pct(BONUS - 1)} de dano.`, hunter && `Perde para ${hunter.name}.`,
      u.hint && `${u.hint}.`, u.cap && `Leva tropas entre ilhas. Até ${SHIP_MAX} por clã, fora do limite de tropas. Com a pesquisa ${RESEARCH.hull.name}, pode ser alongado parado em um porto do clã ou de quem tem pacto com ele.`,
      u.needs && `Pede a pesquisa ${RESEARCH[u.needs].name}.`,
    ].filter(Boolean).join(' '),
    stats: [['Custo', cost({ silver: u.cost })], u.cap ? ['Espaços a bordo', num(u.cap)] : ['Ocupa', sizeOf(id) > 1 ? `${sizeOf(id)} espaços` : '1 espaço'], ...(u.longer ? [['Alongar', `${cost(u.longer)} por +${RESEARCH.hull.gain} espaços`]] : []), ['Treino', `${num(u.train)} s`], ['Vida', num(u.hp)], ['Dano', `${num(u.dmg)} a cada ${num(u.cd)} s`], ['Alcance', num(u.range)], ['Velocidade', num(u.speed)], ...(u.pierced && !u.hint ? [['Dano de flechas', `${u.pierced > 1 ? '+' : '-'}${pct(Math.abs(u.pierced - 1))}`]] : [])],
  };
};

const town = (l, i) => ({
  town: i, name: l.name,
  text: LEVELS[i + 1] ? `Cresce sozinha até ${LEVELS[i + 1].name}, em cerca de ${l.grow} s de paz.` : 'O maior nível de uma cidade.',
  stats: [['Vida', num(l.hp)], ['Dano', num(l.dmg)], ['Abriga', `${l.pop} espaços`], ['Prata', `${num(l.silver)}/s`]],
});

const rite = ([id, r]) => ({
  icon: id, name: r.name, text: `${r.hint}.`,
  stats: [['Fé', num(r.cost)], ['Clã', r.clan ? HOUSES.find((c) => c.id === r.clan).name : 'Todos'], ...(id === 'thor' ? [] : [['Raio', num(r.radius)]])],
});

const study = ([id, r]) => {
  const top = techTop(id), steps = Array.from({ length: top }, (_, i) => i);
  return {
    icon: Object.keys(UNITS).find((k) => UNITS[k].needs === id) ?? RESOURCES[r.main].icon, name: r.name,
    text: `${r.hint(r.gain * top)}${top > 1 ? ` no nível ${top}` : ''}.`,
    stats: steps.map((level) => [top > 1 ? `Nível ${level + 1}` : 'Custo', cost(researchCost({ clans: [{ tech: { [id]: level } }] }, 0, id))]),
  };
};

export const CHAPTERS = [
  { name: 'Clãs', icon: 'pact', entries: HOUSES.map((c) => ({ icon: c.id, name: c.name, text: c.about })) },
  { name: 'Tropas', icon: 'axe', entries: [
    ...HIRES.map(troop),
    {
      icon: 'jarl', name: UNITS.jarl.name,
      text: `Líder do clã, um só, fora do limite de tropas. As tropas a até ${JARL.range} tiles dele causam +${pct(JARL.dmg)} de dano e, em pânico no fogo, correm para a água. Com o bando, luta atrás da linha; uma ordem só para ele é obedecida. Se cair, o melhor veterano herda em ${JARL.heir / 60} minutos; sem veterano, chega outro na cidade mais forte.`,
      stats: [['Vida', num(UNITS.jarl.hp)], ['Dano', `${num(UNITS.jarl.dmg)} a cada ${num(UNITS.jarl.cd)} s`], ['Alcance', num(UNITS.jarl.range)], ['Velocidade', num(UNITS.jarl.speed)]],
    },
  ] },
  {
    name: 'Construções', icon: 'town', entries: [
      ...LEVELS.map(town),
      {
        town: LEVELS.length, name: 'Grande Salão', text: `Obra de uma ${LEVELS.at(-1).name}, um por clã, à vista de todos. De pé por ${HALL.hold / 60} minutos depois de pronto, dá a vitória ao dono e ao aliado dele. Fogo na cidade pausa a contagem; fogo nas torres, não, e a obra segue mesmo em chamas. Se a cidade cair, a obra se perde. Romper um pacto com o dono não custa honra.`,
        stats: [['Custo', cost(HALL.cost)], ['Obra', `${HALL.time} s`]],
      },
      ...Object.entries(FOCUS).map(([id, f]) => ({ icon: id, name: `Foco: ${f.name}`, text: `${f.hint}.` })),
      {
        tower: TOWERS.length, name: 'Torre arqueira', text: 'Atira sozinha e enxerga longe na névoa. Cada cidade tem dois lugares. Quem toma a cidade fica com ela um nível abaixo.',
        stats: [...TOWERS.map((t, i) => [`Nível ${i + 1}`, `${cost(t.cost)}, ${t.time} s`]), ['Vida', levels(TOWERS, (t) => num(t.hp))], ['Dano', levels(TOWERS, (t) => num(t.dmg))], ['Alcance', levels(TOWERS, (t) => num(t.range))], ['Visão', levels(TOWERS, (t) => num(t.sight))]],
      },
      {
        altar: true, name: 'Altar', text: 'Rende Fé para os rituais. Ocupa um lugar de torre, um por clã. Se cair, metade da Fé se perde.',
        stats: [['Custo', cost(ALTAR.cost)], ['Obra', `${ALTAR.time} s`], ['Vida', num(ALTAR.hp)]],
      },
      { icon: 'home', name: 'Casas', text: 'Surgem em volta da cidade conforme ela cresce. Guardam prata que os inimigos podem pilhar.', stats: [['Vida', num(PLUNDER.hp)], ['Reconstrução', `${PLUNDER.rebuild} s de paz`]] },
    ],
  },
  {
    name: 'Rituais', icon: 'altar', entries: [
      {
        icon: 'altar', name: 'Fé', text: `Paga os rituais e pede um altar de pé. Depois de cada ritual, o clã espera ${REST} s.`,
        stats: [['Altar', `${num(FAITH.altar * 60)}/min`], ['Cidade extra', `+${num(FAITH.town * 60)}/min`], ['Tropa que mata ou morre', `+${num(FAITH.battle)}`], ['Oferenda', `${FAITH.food} comida por ${FAITH.offer}`], ['Máximo', num(FAITH.max)]],
      },
      ...Object.entries(RITES).map(rite),
    ],
  },
  {
    name: 'Recursos', icon: 'timber', entries: [
      ...Object.values(RESOURCES).map((r) => ({ icon: r.icon, name: `Ilha de ${r.name}`, text: `${r.hint(1).replace(/(\d)\.(\d)/g, '$1,$2')} por estrela, com todas as cidades da ilha.` })),
      { icon: 'fertile', name: 'Estoque', text: 'Ferro, madeira e comida pagam pesquisas e trocas com outros clãs. Toda cidade produz um pouco de cada; a ilha do recurso rende bem mais.', stats: [['Primeira cidade', `${num(BASIC.first * 60)}/min`], ['Cidade extra', `+${num(BASIC.more * 60)}/min`]] },
      ...Object.entries(RESEARCH).map(study).map((e) => ({ ...e, name: `Pesquisa: ${e.name}` })),
    ],
  },
  {
    name: 'Mecânicas', icon: 'war', entries: [
      { icon: 'honor', name: 'Experiência', text: `Cada nível dá +${pct(RANK_GAIN)} de vida e dano. Chifres, cortes e enfeites na arma mostram o nível, e o ${RANKS[2].name} ganha nome e apelido. Tropa parada perto de uma cidade com foco Militar chega a ${RANKS[1].name} em ${DRILL / 60} minutos.`, stats: RANKS.slice(1).map((r) => [r.name, `${r.kills} abates`]) },
      { icon: 'pop', name: 'Limite de tropas', text: `Contado em espaços: as tropas grandes ocupam dois, também no drakkar. Cresce com suas cidades, a Terra fértil e os Celeiros, até ${POP_MAX}.` },
      { icon: 'pause', name: 'Pausa', text: 'O jogo para, e você olha o mapa, seleciona, recruta e dá ordens. Encadeadas, elas são cumpridas uma depois da outra quando o jogo volta a andar. Embarcar, atravessar ou pilhar é sempre o último passo.' },
      { icon: 'ship', name: 'Travessia', text: 'Mandar tropas para outra ilha chama sozinho um drakkar livre.' },
      { icon: 'formation', name: 'Emboscada', text: `Floresta e o lado de trás dos picos escondem tropas até um inimigo chegar a ${num(SPOT)} tiles. Quem ataca aparece. O fogo na floresta revela quem se esconde nela.` },
      { icon: 'fire', name: 'Fogo', text: 'Arqueiros podem atirar flechas incendiárias em cidades, torres e altares. Em chamas, a construção não se conserta nem cresce. Tropas do dono por perto apagam, se não estiverem lutando. Derruba torres, mas não toma cidades. Na cidade do Grande Salão, pausa a contagem.', stats: [['Flecha', cost(FIRE.cost)], ['Dano', `${FIRE.dmg}/s`]] },
      { icon: 'fire', name: 'Floresta em chamas', text: `Com o Fogo ligado, use Avançar e escolha uma árvore: um arqueiro a acende. O fogo passa às vizinhas a cada ${tree.pass} s. Na ventania, salta até ${tree.leap} tiles a favor do vento, para a direita do mapa, e também entre mata e torre, menos nas torres de quem não está em guerra com quem acendeu. A chuva apaga. Revela quem se esconde ali. A mata queimada fica ${tree.bare / 60} minutos sem esconder nem atrasar ninguém.`, stats: [['Flecha', cost(FIRE.cost)], ['Árvore arde', `${tree.burn} s`]] },
      { icon: 'fire', name: 'Barcos em chamas', text: `Só a ${UNITS.skadi.name} acende drakkars, com o Fogo ligado. O fogo dura ${ship.max} s. Cada tropa a bordo se queima, mas apaga mais ${num(FIRE.crew)} s de fogo por segundo. A chuva apaga. No mar, a ventania não muda nada.`, stats: [['Flecha', cost(ship.cost)], ['Dano no drakkar', `${FIRE.dmg}/s`], ['Dano em cada tropa', `${ship.burns}/s`]] },
      { icon: 'fire', name: 'Pânico', text: `Tropas coladas em uma construção ou árvore em chamas por mais de ${PANIC.hold} s podem pegar fogo: correm e não obedecem. Debaixo da copa em chamas, bastam ${PANIC.hold / 2} s. Água e chuva apagam.`, stats: [['Dano', `${PANIC.dmg}/s`], ['Dura até', `${PANIC.lasts} s`]] },
      { icon: 'tribute', name: 'Pilhagem', text: `Derrube casas inimigas e leve a prata de drakkar. Quanto mais cheio, mais lento, até ${pct(PLUNDER.slow)}. Afundado, a prata boia por ${PLUNDER.float} s para quem pegar.`, stats: [['Por casa', `até ${PLUNDER.bag} prata`], ['Drakkar cheio', `${PLUNDER.hold} prata`]] },
      ...Object.values(WEATHER).filter((s) => s !== WEATHER.clear).map((s) => ({ icon: s.icon, name: s.name, text: `Para todos os clãs: ${s.hint}.` })),
      { icon: 'town', name: 'Cidadãos', text: 'Trabalham em volta das cidades. A renda depende de quantos estão trabalhando, e eles se escondem com inimigos por perto.' },
      { icon: 'war', name: 'Guerra', text: `Declarada, começa em ${WARN} s e não custa honra. Com honra baixa, ninguém aceita pacto.`, stats: [['Atacar sem aviso', `-${SURPRISE} de honra`], ['Romper pacto', `-${BETRAY} de honra`]] },
      { icon: 'pact', name: 'Pacto', text: 'Não agressão entre dois clãs. Rende prata aos dois.' },
      { icon: 'ally', name: 'Aliança', text: 'Pacto em que cada um entra nas guerras do outro. Só um aliado por clã.' },
      { icon: 'tribute', name: 'Tributo', text: 'Melhora a opinião de um clã sobre você.', stats: [['Custo', cost({ silver: TRIBUTE })]] },
      { icon: 'tribute', name: 'Danegeld', text: `Prata que compra uma trégua de ${GELD.truce / 60} minutos em uma guerra. Pague ao inimigo ou cobre dele: só aceita pagar quem está perdendo. Cada pagamento encarece o próximo do mesmo clã em ${pct(GELD.grow - 1)}. No Ragnarök não existe. Quem quer derrubar um Grande Salão não faz trégua com o dono.`, stats: [['Primeiro', cost({ silver: GELD.cost })], ['Romper a trégua', `-${BETRAY} de honra`]] },
      { icon: 'time', name: 'Ragnarök', text: `Aos ${RAGNAROK / 60} minutos os pactos caem, todos entram em guerra, as muralhas enfraquecem e o limite de tropas encolhe. No Viking, guerras e muralhas fracas valem desde o começo; as pazes com todos os rivais o encerram por ${RAGNAROK / 60} minutos, e o próximo é definitivo. No definitivo, só há acordos enquanto existir um Grande Salão.` },
    ],
  },
];
