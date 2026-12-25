import { num, tr } from './i18n'
import type { Alvo, NomeAnimal, NomeFormacao } from './useSimulador'

// Nomes e frases que aparecem em mais de uma tela.
export const ANIMAL: Record<NomeAnimal, () => { nome: string; predador: string }> = {
  peixe: () => ({ nome: tr('Sardinhas', 'Sardines'), predador: tr('Tubarões', 'Sharks') }),
  estorninho: () => ({ nome: tr('Estorninhos', 'Starlings'), predador: tr('Falcões', 'Falcons') }),
  morcego: () => ({ nome: tr('Morcegos', 'Bats'), predador: tr('Falcões', 'Falcons') }),
  abelha: () => ({ nome: tr('Abelhas', 'Bees'), predador: tr('Pássaros', 'Birds') }),
  dardo: () => ({ nome: tr('Setas', 'Arrows'), predador: tr('Setas vermelhas', 'Red arrows') }),
}
export const FORMACAO: Record<NomeFormacao, () => [string, string]> = {
  bando: () => [tr('Bando', 'Group'), tr('As três regras em equilíbrio', 'The three rules in balance')],
  murmuracao: () => [tr('Murmuração', 'Murmuration'), tr('Uma nuvem que se dobra e foge', 'A cloud that folds and flees')],
  roda: () => [tr('Roda', 'Mill'), tr('Todos giram em volta de um vazio', 'Everyone circles an empty center')],
  enxame: () => [tr('Enxame', 'Swarm'), tr('Juntos, mas sem direção comum', 'Together, with no shared direction')],
  migracao: () => [tr('Migração', 'Migration'), tr('Todos na mesma direção', 'Everyone in the same direction')],
  grupos: () => [tr('Grupinhos', 'Small groups'), tr('Enxerga pouco: vários grupos', 'Short sight: many groups')],
  filas: () => [tr('Filas', 'Lines'), tr('Só vê à frente: um segue o outro', 'Sees only ahead: one follows another')],
  solto: () => [tr('Cada um por si', 'On their own'), tr('Só a separação: nada se forma', 'Separation only: nothing forms')],
  panico: () => [tr('Pânico', 'Panic'), tr('Cinco predadores dividem o bando', 'Five predators split the group')],
}
export const REGRA = {
  separacao: () => [tr('Separação', 'Separation'), tr('Afasta de quem está perto demais', 'Move away from anyone too close')],
  alinhamento: () => [tr('Alinhamento', 'Alignment'), tr('Segue a direção das vizinhas', 'Match the direction of the neighbors')],
  coesao: () => [tr('Coesão', 'Cohesion'), tr('Vai para o meio das vizinhas', 'Move toward the middle of the neighbors')],
} as const
// regras dos predadores: nome, frase e formato do valor
const vezes = (v: number) => `${num(v, 2)}x`, seg = (v: number) => `${num(v, 1)} s`
export const CACA = {
  velocidade: () => [tr('Velocidade do predador', 'Predator speed'), tr('Em relação à velocidade normal do bando. Em pânico, o bando chega a 1,9x', 'Compared to the normal speed of the group. In panic, the group reaches 1.9x'), vezes],
  agilidade: () => [tr('Agilidade', 'Agility'), tr('Quanto mais ágil, mais fechada a curva', 'The more agile, the tighter the turn'), vezes],
  visao: () => [tr('Visão do predador', 'Predator sight'), tr('Só escolhe presas até esta distância', 'Only picks prey up to this distance'), (v: number) => num(v, 2)],
  folego: () => [tr('Fôlego', 'Stamina'), tr('Quanto tempo persegue antes de desistir', 'How long it chases before giving up'), seg],
  descanso: () => [tr('Descanso', 'Rest'), tr('Pausa depois de capturar ou desistir', 'Break after catching or giving up'), seg],
  confusao: () => [tr('Confusão', 'Confusion'), tr('Quanto as vizinhas da presa atrapalham o bote. Em 0%, encostou, capturou', 'How much the neighbors of the prey spoil the strike. At 0%, every touch is a catch'), (v: number) => `${num(v * 100)}%`],
} satisfies Record<string, () => [string, string, (v: number) => string]>
export const ALVO: Record<Alvo, () => string> = {
  perto: () => tr('A mais perto', 'The closest'),
  isolada: () => tr('A mais isolada', 'The most isolated'),
  qualquer: () => tr('Qualquer uma', 'Any of them'),
}
