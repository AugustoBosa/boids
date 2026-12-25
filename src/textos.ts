import { tr } from './i18n'
import type { NomeAnimal, NomeFormacao } from './useSimulador'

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
