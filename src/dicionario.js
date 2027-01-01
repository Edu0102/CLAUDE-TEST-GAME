// Verbetes do dicionário do menu. Nomes e números saem das tabelas do jogo: tropa, nível, pesquisa ou ritual novo entra sozinho
import { UNITS, HIRES, BONUS, sizeOf, LEVELS, FOCUS, RESOURCES, RESEARCH, GOODS, BASIC, techTop, HOUSES, POP_MAX, SHIP_MAX, RAGNAROK } from './config.js';
import { TOWERS, ALTAR } from './towers.js';
import { HALL } from './hall.js';
import { CAMP } from './camp.js';
import { JARL } from './jarl.js';
import { DUEL } from './holmgang.js';
import { RITES, FAITH, REST } from './rituals.js';
import { RANKS, RANK_GAIN, DRILL } from './veterans.js';
import { researchCost } from './economy.js';
import { WARN, SURPRISE, BETRAY, TRIBUTE, GELD } from './diplomacy.js';
import { WEATHER } from './weather.js';
import { FIRE } from './fire.js';
import { ICE } from './ice.js';
import { PANIC } from './panic.js';
import { PLUNDER } from './plunder.js';
import { SPOT } from './stealth.js';
import { RARE, found } from './especiais.js';
import { tr, num } from './lang.js';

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
      prey && tr(`Vence ${prey.name}: +${pct(BONUS - 1)} de dano.`, `Beats the ${prey.name}: +${pct(BONUS - 1)} damage.`), hunter && tr(`Perde para ${hunter.name}.`, `Loses to the ${hunter.name}.`),
      u.hint && `${u.hint}.`, u.cap && tr(`Leva tropas entre ilhas. Até ${SHIP_MAX} por clã, fora do limite de tropas. Com a pesquisa ${RESEARCH.hull.name}, pode ser alongado parado em um porto do clã ou de quem tem pacto com ele.`, `Carries troops between islands. Up to ${SHIP_MAX} per clan, outside the troop limit. With the ${RESEARCH.hull.name} research, it can be lengthened while docked at a port of the clan or of a clan it has a pact with.`),
      u.needs && tr(`Pede a pesquisa ${RESEARCH[u.needs].name}.`, `Requires the ${RESEARCH[u.needs].name} research.`),
    ].filter(Boolean).join(' '),
    stats: [[tr('Custo', 'Cost'), cost({ silver: u.cost })], u.cap ? [tr('Espaços a bordo', 'Spaces aboard'), num(u.cap)] : [tr('Ocupa', 'Takes up'), sizeOf(id) > 1 ? tr(`${sizeOf(id)} espaços`, `${sizeOf(id)} spaces`) : tr('1 espaço', '1 space')], ...(u.longer ? [[tr('Alongar', 'Lengthen'), tr(`${cost(u.longer)} por +${RESEARCH.hull.gain} espaços`, `${cost(u.longer)} for +${RESEARCH.hull.gain} spaces`)]] : []), [tr('Treino', 'Training'), `${num(u.train)} s`], [tr('Vida', 'Health'), num(u.hp)], [tr('Dano', 'Damage'), tr(`${num(u.dmg)} a cada ${num(u.cd)} s`, `${num(u.dmg)} every ${num(u.cd)} s`)], [tr('Alcance', 'Range'), num(u.range)], [tr('Velocidade', 'Speed'), num(u.speed)], ...(u.pierced && !u.hint ? [[tr('Dano de flechas', 'Arrow damage taken'), `${u.pierced > 1 ? '+' : '-'}${pct(Math.abs(u.pierced - 1))}`]] : [])],
  };
};

const town = (l, i) => ({
  town: i, name: l.name,
  text: LEVELS[i + 1] ? tr(`Cresce sozinha até ${LEVELS[i + 1].name}, em cerca de ${l.grow} s de paz.`, `Grows into a ${LEVELS[i + 1].name} on its own, in about ${l.grow} s of peace.`) : tr('O maior nível de uma cidade.', 'The highest level a town can reach.'),
  stats: [[tr('Vida', 'Health'), num(l.hp)], [tr('Dano', 'Damage'), num(l.dmg)], [tr('Abriga', 'Houses'), tr(`${l.pop} espaços`, `${l.pop} spaces`)], [tr('Prata', 'Silver'), `${num(l.silver)}/s`]],
});

const rite = ([id, r]) => ({
  icon: id, name: r.name, text: `${r.hint}.`,
  stats: [[tr('Fé', 'Faith'), num(r.cost)], [tr('Clã', 'Clan'), r.clan ? HOUSES.find((c) => c.id === r.clan).name : tr('Todos', 'All')], ...(id === 'thor' ? [] : [[tr('Raio', 'Radius'), num(r.radius)]])],
});

const study = ([id, r]) => {
  const top = techTop(id), steps = Array.from({ length: top }, (_, i) => i);
  return {
    icon: Object.keys(UNITS).find((k) => UNITS[k].needs === id) ?? RESOURCES[r.main].icon, name: r.name,
    text: `${r.hint(r.gain * top)}${top > 1 ? tr(` no nível ${top}`, ` at level ${top}`) : ''}.`,
    stats: steps.map((level) => [top > 1 ? tr(`Nível ${level + 1}`, `Level ${level + 1}`) : tr('Custo', 'Cost'), cost(researchCost({ clans: [{ tech: { [id]: level } }] }, 0, id))]),
  };
};

export const CHAPTERS = [
  { name: tr('Clãs', 'Clans'), icon: 'pact', entries: HOUSES.map((c) => ({ icon: c.id, name: c.name, text: c.about })) },
  { name: tr('Tropas', 'Troops'), icon: 'axe', entries: [
    ...HIRES.map(troop),
    {
      icon: 'jarl', name: UNITS.jarl.name,
      text: tr(`Líder do clã, um só, fora do limite de tropas. As tropas a até ${JARL.range} tiles dele causam +${pct(JARL.dmg)} de dano e, em pânico no fogo, correm para a água. Com o bando, luta atrás da linha; uma ordem só para ele é obedecida. Se cair, o melhor veterano herda em ${JARL.heir / 60} minutos; sem veterano, chega outro na cidade mais forte.`, `The clan's leader, only one, outside the troop limit. Troops within ${JARL.range} tiles of him deal +${pct(JARL.dmg)} damage and, panicking in flames, run to the water. With his band he fights behind the line; an order given to him alone is obeyed. If he falls, the best veteran takes over in ${JARL.heir / 60} minutes; with no veteran, a new one arrives at the strongest town.`),
      stats: [[tr('Vida', 'Health'), num(UNITS.jarl.hp)], [tr('Dano', 'Damage'), tr(`${num(UNITS.jarl.dmg)} a cada ${num(UNITS.jarl.cd)} s`, `${num(UNITS.jarl.dmg)} every ${num(UNITS.jarl.cd)} s`)], [tr('Alcance', 'Range'), num(UNITS.jarl.range)], [tr('Velocidade', 'Speed'), num(UNITS.jarl.speed)]],
    },
  ] },
  {
    name: tr('Construções', 'Buildings'), icon: 'town', entries: [
      ...LEVELS.map(town),
      {
        town: LEVELS.length, name: tr('Grande Salão', 'Great Hall'), text: tr(`Obra de uma ${LEVELS.at(-1).name}, um por clã, à vista de todos. De pé por ${HALL.hold / 60} minutos depois de pronto, dá a vitória ao dono, e só a ele. Quem o ergue entra em guerra com todos os clãs, aliados inclusive, e não faz acordos enquanto ele existir. Cada pacto, aliança ou trégua que isso rompe custa ${BETRAY} de honra. Fogo na cidade pausa a contagem; fogo nas torres, não, e a obra segue mesmo em chamas. Se a cidade cair, a obra se perde, e as guerras continuam.`, `Built in a ${LEVELS.at(-1).name}, one per clan, in plain sight of everyone. If it stands for ${HALL.hold / 60} minutes once finished, its owner wins, alone. Whoever raises it goes to war with every clan, allies included, and makes no deals while it exists. Each pact, alliance or truce this breaks costs ${BETRAY} honor. Fire in the town pauses the countdown; fire in the towers does not, and building goes on even in flames. If the town falls, the hall is lost, and the wars go on.`),
        stats: [[tr('Custo', 'Cost'), cost(HALL.cost)], [tr('Obra', 'Build time'), `${HALL.time} s`]],
      },
      ...Object.entries(FOCUS).map(([id, f]) => ({ icon: id, name: tr(`Foco: ${f.name}`, `Focus: ${f.name}`), text: `${f.hint}.` })),
      {
        tower: TOWERS.length, name: tr('Torre arqueira', 'Archer tower'), text: tr('Atira sozinha e enxerga longe na névoa. Cada cidade tem dois lugares. Quem toma a cidade fica com ela um nível abaixo.', 'Shoots on its own and sees far into the fog. Each town has two spots. Whoever captures the town keeps the tower one level lower.'),
        stats: [...TOWERS.map((t, i) => [tr(`Nível ${i + 1}`, `Level ${i + 1}`), `${cost(t.cost)}, ${t.time} s`]), [tr('Vida', 'Health'), levels(TOWERS, (t) => num(t.hp))], [tr('Dano', 'Damage'), levels(TOWERS, (t) => num(t.dmg))], [tr('Alcance', 'Range'), levels(TOWERS, (t) => num(t.range))], [tr('Visão', 'Sight'), levels(TOWERS, (t) => num(t.sight))]],
      },
      {
        altar: true, name: 'Altar', text: tr('Rende Fé para os rituais. Ocupa um lugar de torre, um por clã. Se cair, metade da Fé se perde.', 'Yields Faith for rituals. Takes a tower spot, one per clan. If it falls, half of the Faith is lost.'),
        stats: [[tr('Custo', 'Cost'), cost(ALTAR.cost)], [tr('Obra', 'Build time'), `${ALTAR.time} s`], [tr('Vida', 'Health'), num(ALTAR.hp)]],
      },
      {
        camp: true, name: tr('Acampamento de guerra', 'War camp'), text: tr(`Tropas que somem ${CAMP.crew} espaços o erguem em ilha sem cidade do clã, a ${CAMP.away} tiles de cidades e torres de outros clãs e a ${CAMP.free} de aldeias livres. Um por clã: o novo desmonta o antigo. Cura ${pct(CAMP.heal)} da vida por segundo a até ${CAMP.reach} tiles e pode receber os recrutas. Em ilhota sem cidade, quem acampa fica com o recurso. Inimigos o derrubam, também com fogo.`, `Troops worth ${CAMP.crew} spaces raise it on an island where the clan has no town, ${CAMP.away} tiles from towns and towers of other clans and ${CAMP.free} from free villages. One per clan: a new one takes down the old one. Heals ${pct(CAMP.heal)} of health per second within ${CAMP.reach} tiles and can receive recruits. On an islet with no town, whoever camps there gets the resource. Enemies can tear it down, with fire too.`),
        stats: [[tr('Custo', 'Cost'), cost(CAMP.cost)], [tr('Obra', 'Build time'), `${CAMP.time} s`], [tr('Vida', 'Health'), num(CAMP.hp)], [tr('Visão', 'Sight'), num(CAMP.sight)]],
      },
      { icon: 'home', name: tr('Casas', 'Houses'), text: tr('Surgem em volta da cidade conforme ela cresce. Guardam prata que os inimigos podem pilhar.', 'Appear around a town as it grows. They hold silver that enemies can plunder.'), stats: [[tr('Vida', 'Health'), num(PLUNDER.hp)], [tr('Reconstrução', 'Rebuild time'), tr(`${PLUNDER.rebuild} s de paz`, `${PLUNDER.rebuild} s of peace`)]] },
    ],
  },
  {
    name: tr('Rituais', 'Rituals'), icon: 'altar', entries: [
      {
        icon: 'altar', name: tr('Fé', 'Faith'), text: tr(`Paga os rituais e pede um altar de pé. Depois de cada ritual, o clã espera ${REST} s.`, `Pays for rituals and needs a standing altar. After each ritual, the clan waits ${REST} s.`),
        stats: [['Altar', `${num(FAITH.altar * 60)}/min`], [tr('Cidade extra', 'Each extra town'), `+${num(FAITH.town * 60)}/min`], [tr('Tropa que mata ou morre', 'Troop that kills or dies'), `+${num(FAITH.battle)}`], [tr('Oferenda', 'Offering'), tr(`${FAITH.food} comida por ${FAITH.offer}`, `${FAITH.food} food for ${FAITH.offer}`)], [tr('Máximo', 'Maximum'), num(FAITH.max)]],
      },
      ...Object.entries(RITES).map(rite),
    ],
  },
  {
    name: tr('Recursos', 'Resources'), icon: 'timber', entries: [
      ...Object.values(RESOURCES).map((r) => ({ icon: r.icon, name: tr(`Ilha de ${r.name}`, `${r.name} island`), text: `${r.hint(1).replace(/(\d)\.(\d)/g, tr('$1,$2', '$&'))} ${tr('por estrela, com todas as cidades da ilha.', 'per star, holding every town on the island.')}` })),
      { icon: 'fertile', name: tr('Estoque', 'Stock'), text: tr('Ferro, madeira e comida pagam pesquisas e trocas com outros clãs. Toda cidade produz um pouco de cada; a ilha do recurso rende bem mais.', 'Iron, timber and food pay for research and for trade with other clans. Every town makes a little of each; the island of that resource yields far more.'), stats: [[tr('Primeira cidade', 'First town'), `${num(BASIC.first * 60)}/min`], [tr('Cidade extra', 'Each extra town'), `+${num(BASIC.more * 60)}/min`]] },
      ...Object.entries(RESEARCH).map(study).map((e) => ({ ...e, name: tr(`Pesquisa: ${e.name}`, `Research: ${e.name}`) })),
    ],
  },
  {
    name: tr('Mecânicas', 'Mechanics'), icon: 'war', entries: [
      { icon: 'honor', name: tr('Experiência', 'Experience'), text: tr(`Cada nível dá +${pct(RANK_GAIN)} de vida e dano. Chifres, cortes e enfeites na arma mostram o nível, e o ${RANKS[2].name} ganha nome e apelido. Tropa parada perto de uma cidade com foco Militar chega a ${RANKS[1].name} em ${DRILL / 60} minutos.`, `Each rank gives +${pct(RANK_GAIN)} health and damage. Horns, scars and weapon trims show the rank, and a ${RANKS[2].name} earns a name and a nickname. Troops standing near a town with Military focus become ${RANKS[1].name} in ${DRILL / 60} minutes.`), stats: RANKS.slice(1).map((r) => [r.name, tr(`${r.kills} abates`, `${r.kills} kills`)]) },
      { icon: 'pop', name: tr('Limite de tropas', 'Troop limit'), text: tr(`Contado em espaços: as tropas grandes ocupam dois, também no drakkar. Cresce com suas cidades, a Terra fértil e os Celeiros, até ${POP_MAX}.`, `Counted in spaces: large troops take two, on a longship too. It grows with your towns, Fertile land and Granaries, up to ${POP_MAX}.`) },
      { icon: 'pause', name: tr('Pausa', 'Pause'), text: tr('O jogo para, e você olha o mapa, seleciona, recruta e dá ordens. Encadeadas, elas são cumpridas uma depois da outra quando o jogo volta a andar. Embarcar, atravessar ou pilhar é sempre o último passo.', 'The game stops while you look at the map, select, recruit and give orders. Queued orders are carried out one after another once the game resumes. Boarding, crossing or plundering is always the last step.') },
      { icon: 'ship', name: tr('Travessia', 'Crossing'), text: tr('Mandar tropas para outra ilha chama sozinho um drakkar livre.', 'Sending troops to another island calls a free longship on its own.') },
      { icon: 'floe', name: tr('Mar congelado', 'Frozen sea'), text: tr(`${ICE.early / 60} minutos antes do Ragnarök, os canais estreitos congelam, e as tropas atravessam a pé. O mar aberto e os portos seguem livres. Drakkar parado no canal fica preso até o degelo, a não ser que tropas do clã cheguem perto e quebrem o gelo em volta: uma leva ${ICE.dig} s; ${ICE.crew}, ${ICE.dig / ICE.crew} s. No Viking, o mar congela aos ${ICE.viking / 60} minutos e derrete com a trégua. O gelo aguenta um exército. Não aguenta uma quilha com pressa.`, `${ICE.early / 60} minutes before Ragnarök, the narrow channels freeze over and troops cross on foot. The open sea and the ports stay clear. A longship idle in a channel is stuck until the thaw, unless troops of its clan come close and break the ice around it: one takes ${ICE.dig} s; ${ICE.crew} take ${ICE.dig / ICE.crew} s. In Viking mode, the sea freezes at ${ICE.viking / 60} minutes and thaws with the truce. The ice will hold an army. It will not hold a keel in a hurry.`) },
      { icon: 'formation', name: tr('Emboscada', 'Ambush'), text: tr(`Floresta e o lado de trás dos picos escondem tropas até um inimigo chegar a ${num(SPOT)} tiles. Quem ataca aparece. O fogo na floresta revela quem se esconde nela.`, `Forests and the far side of peaks hide troops until an enemy comes within ${num(SPOT)} tiles. Attacking reveals you. A forest fire reveals whoever hides in it.`) },
      { icon: 'fire', name: tr('Fogo', 'Fire'), text: tr('Arqueiros podem atirar flechas incendiárias em cidades, torres e altares. Em chamas, a construção não se conserta nem cresce. Tropas do dono por perto apagam, se não estiverem lutando. Derruba torres, mas não toma cidades. Na cidade do Grande Salão, pausa a contagem.', 'Archers can shoot fire arrows at towns, towers and altars. A burning building neither repairs nor grows. Nearby troops of its owner put the fire out, unless they are fighting. Fire brings down towers but does not capture towns. In a town with a Great Hall, it pauses the countdown.'), stats: [[tr('Flecha', 'Arrow'), cost(FIRE.cost)], [tr('Dano', 'Damage'), `${FIRE.dmg}/s`]] },
      { icon: 'woodfire', name: tr('Floresta em chamas', 'Forest fire'), text: tr(`Com o Fogo ligado, use Avançar e escolha uma árvore: um arqueiro a acende. O fogo passa às vizinhas a cada ${tree.pass} s. Na ventania, salta até ${tree.leap} tiles a favor do vento, para a direita do mapa, e também entre mata e torre, menos nas torres de quem não está em guerra com quem acendeu. A chuva apaga. Revela quem se esconde ali. A mata queimada fica ${tree.bare / 60} minutos sem esconder nem atrasar ninguém.`, `With Fire on, use Advance and pick a tree: an archer sets it alight. The fire spreads to its neighbors every ${tree.pass} s. In a gale it leaps up to ${tree.leap} tiles downwind, toward the right of the map, and also between forest and towers, except towers of clans not at war with whoever lit it. Rain puts it out. It reveals whoever hides there. For ${tree.bare / 60} minutes, burned forest neither hides nor slows anyone.`), stats: [[tr('Flecha', 'Arrow'), cost(FIRE.cost)], [tr('Árvore arde', 'Tree burns for'), `${tree.burn} s`]] },
      { icon: 'shipfire', name: tr('Barcos em chamas', 'Burning ships'), text: tr(`Só a ${UNITS.skadi.name} acende drakkars, com o Fogo ligado. O fogo dura ${ship.max} s. Cada tropa a bordo se queima, mas apaga mais ${num(FIRE.crew)} s de fogo por segundo. A chuva apaga. No mar, a ventania não muda nada.`, `Only the ${UNITS.skadi.name} sets longships alight, with Fire on. The fire lasts ${ship.max} s. Each troop aboard gets burned but puts out an extra ${num(FIRE.crew)} s of fire per second. Rain puts it out. At sea, a gale changes nothing.`), stats: [[tr('Flecha', 'Arrow'), cost(ship.cost)], [tr('Dano no drakkar', 'Damage to longship'), `${FIRE.dmg}/s`], [tr('Dano em cada tropa', 'Damage to each troop'), `${ship.burns}/s`]] },
      { icon: 'panic', name: tr('Pânico', 'Panic'), text: tr(`Tropas coladas em uma construção ou árvore em chamas por mais de ${PANIC.hold} s podem pegar fogo: correm e não obedecem. Debaixo da copa em chamas, bastam ${PANIC.hold / 2} s. Água e chuva apagam.`, `Troops right next to a burning building or tree for more than ${PANIC.hold} s can catch fire: they run and ignore orders. Under a burning treetop, ${PANIC.hold / 2} s is enough. Water and rain put it out.`), stats: [[tr('Dano', 'Damage'), `${PANIC.dmg}/s`], [tr('Dura até', 'Lasts up to'), `${PANIC.lasts} s`]] },
      { icon: 'tribute', name: tr('Pilhagem', 'Plunder'), text: tr(`Derrube casas inimigas e leve a prata de drakkar. Quanto mais cheio, mais lento, até ${pct(PLUNDER.slow)}. Afundado, a prata boia por ${PLUNDER.float} s para quem pegar.`, `Tear down enemy houses and carry the silver off by longship. The fuller it is, the slower it sails, by up to ${pct(PLUNDER.slow)}. If it sinks, the silver floats for ${PLUNDER.float} s for anyone to grab.`), stats: [[tr('Por casa', 'Per house'), tr(`até ${PLUNDER.bag} prata`, `up to ${PLUNDER.bag} silver`)], [tr('Drakkar cheio', 'Full longship'), tr(`${PLUNDER.hold} prata`, `${PLUNDER.hold} silver`)]] },
      ...Object.values(WEATHER).filter((s) => s !== WEATHER.clear).map((s) => ({ icon: s.icon, name: s.name, text: tr(`Para todos os clãs: ${s.hint}.`, `For every clan: ${s.hint}.`) })),
      { icon: 'town', name: tr('Cidadãos', 'Citizens'), text: tr('Trabalham em volta das cidades. A renda depende de quantos estão trabalhando, e eles se escondem com inimigos por perto.', 'They work around the towns. Income depends on how many are working, and they hide when enemies are near.') },
      { icon: 'war', name: tr('Guerra', 'War'), text: tr(`Declarada, começa em ${WARN} s e não custa honra. Com honra baixa, ninguém aceita pacto.`, `Once declared, it starts in ${WARN} s and costs no honor. With low honor, nobody accepts a pact.`), stats: [[tr('Atacar sem aviso', 'Attacking without warning'), tr(`-${SURPRISE} de honra`, `-${SURPRISE} honor`)], [tr('Romper pacto', 'Breaking a pact'), tr(`-${BETRAY} de honra`, `-${BETRAY} honor`)]] },
      { icon: 'pact', name: tr('Pacto', 'Pact'), text: tr('Não agressão entre dois clãs. Rende prata aos dois.', 'Non-aggression between two clans. Earns silver for both.') },
      { icon: 'ally', name: tr('Aliança', 'Alliance'), text: tr('Pacto em que cada um entra nas guerras do outro. Só um aliado por clã.', 'A pact in which each side joins the wars of the other. Only one ally per clan.') },
      { icon: 'tribute', name: tr('Tributo', 'Tribute'), text: tr('Melhora a opinião de um clã sobre você.', 'Improves the opinion a clan has of you.'), stats: [[tr('Custo', 'Cost'), cost({ silver: TRIBUTE })]] },
      { icon: 'truce', name: tr('Trégua', 'Truce'), text: tr('Guerra parada por um tempo, entre dois clãs. Vem do Danegeld ou do holmgang. Quando acaba, os dois ficam neutros.', 'A war stopped for a while, between two clans. It comes from Danegeld or from a holmgang. When it ends, both are neutral.'), stats: [['Danegeld', `${GELD.truce / 60} min`], ['Holmgang', `${DUEL.truce} s`], [tr('Romper a trégua', 'Breaking the truce'), tr(`-${BETRAY} de honra`, `-${BETRAY} honor`)]] },
      { icon: 'danegeld', name: 'Danegeld', text: tr(`Prata que compra uma trégua de ${GELD.truce / 60} minutos em uma guerra. Pague ao inimigo ou cobre dele: só aceita pagar quem está perdendo. Cada pagamento encarece o próximo do mesmo clã em ${pct(GELD.grow - 1)}. No Ragnarök não existe, nem com o dono de um Grande Salão.`, `Silver that buys a ${GELD.truce / 60}-minute truce in a war. Pay the enemy or demand it from them: only a losing clan agrees to pay. Each payment makes the next one by the same clan ${pct(GELD.grow - 1)} dearer. It does not exist during Ragnarök, nor with the owner of a Great Hall.`), stats: [[tr('Primeiro', 'First one'), cost({ silver: GELD.cost })], [tr('Romper a trégua', 'Breaking the truce'), tr(`-${BETRAY} de honra`, `-${BETRAY} honor`)]] },
      { icon: 'holmgang', name: 'Holmgang', text: tr(`Duelo entre os jarls de dois clãs em guerra, com a partida parada. Cada um tem ${DUEL.shields} escudos, o desafiado bate primeiro e os golpes se alternam, no alto ou embaixo. Escudo no lado certo segura o golpe; no errado, quebra. Sem escudos, o próximo erro é o primeiro sangue, e o duelo acaba. Cada jarl rival tem um lado preferido, e percebe quem repete o golpe. O perdedor entrega até ${DUEL.silver} de prata e ${pct(DUEL.share)} do ferro, da madeira e da comida, e o jarl dele fica com ${pct(DUEL.wound)} da vida. Os dois clãs ganham uma trégua, que não vale para os aliados. Clã muito mais forte costuma recusar. Com o dono de um Grande Salão não há duelo.`, `A duel between the jarls of two clans at war, with the match stopped. Each has ${DUEL.shields} shields, the challenged one strikes first and strikes alternate, high or low. A shield on the right side blocks the strike; on the wrong side it breaks. With no shields left, the next miss is first blood, and the duel ends. Every rival jarl has a favorite side, and notices anyone who repeats a strike. The loser hands over up to ${DUEL.silver} silver and ${pct(DUEL.share)} of their iron, timber and food, and their jarl is left with ${pct(DUEL.wound)} health. Both clans get a truce, which does not cover their allies. A much stronger clan usually refuses. There is no duel with the owner of a Great Hall.`), stats: [[tr('Trégua', 'Truce'), `${DUEL.truce} s`], [tr('Vencer', 'Winning'), tr(`+${DUEL.honor} de honra`, `+${DUEL.honor} honor`)], [tr('Recusar ou não responder', 'Refusing or not answering'), tr(`-${DUEL.refuse} de honra`, `-${DUEL.refuse} honor`)], [tr('Romper a trégua', 'Breaking the truce'), tr(`-${BETRAY} de honra`, `-${BETRAY} honor`)], [tr('Desafiar o mesmo clã', 'Challenging the same clan'), tr(`a cada ${DUEL.rest / 60} min`, `every ${DUEL.rest / 60} min`)]] },
      { icon: 'holmgang', name: tr('Holmgang no Ragnarök', 'Holmgang during Ragnarök'), text: tr(`Não há trégua: a guerra continua. O jarl que perde morre, e o clã dele perde ${DUEL.maim} espaços do limite de tropas para sempre, a cada derrota, até sobrarem ${DUEL.floor}. O vencedor leva o mesmo prêmio. Recusar custa também ${pct(DUEL.toll)} do ferro, da madeira e da comida, que vão para quem desafiou.`, `There is no truce: the war goes on. The losing jarl dies, and their clan loses ${DUEL.maim} spaces of its troop limit forever, with every defeat, down to ${DUEL.floor}. The winner takes the same prize. Refusing also costs ${pct(DUEL.toll)} of your iron, timber and food, which go to the challenger.`) },
      { icon: 'time', name: 'Ragnarök', text: tr(`Aos ${RAGNAROK / 60} minutos os pactos caem, todos entram em guerra, as muralhas enfraquecem e o limite de tropas encolhe. No Viking, guerras e muralhas fracas valem desde o começo; as pazes com todos os rivais o encerram por ${RAGNAROK / 60} minutos, e o próximo é definitivo. No definitivo, só há acordos enquanto existir um Grande Salão, e nunca com o dono dele.`, `At ${RAGNAROK / 60} minutes pacts collapse, everyone goes to war, walls weaken and the troop limit shrinks. On Viking, the wars and weak walls apply from the start; making peace with every rival ends it for ${RAGNAROK / 60} minutes, and the next one is final. In the final one, deals exist only while a Great Hall stands, and never with its owner.`) },
    ],
  },
  {
    get name() { return `${tr('Ilhas', 'Islands')} ${found.size}/${Object.keys(RARE).length}`; }, icon: 'chart',
    get entries() { return Object.entries(RARE).map(([id, r]) => (found.has(id) ? { isle: id, name: r.name, text: r.story } : { isle: '', name: '?', text: tr('Ainda não avistada.', 'Not sighted yet.') })); },
  },
];
