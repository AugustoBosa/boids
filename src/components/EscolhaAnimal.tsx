import { ANIMAIS, NOMES_ANIMAIS } from '../animais.js'
import { tr } from '../i18n'
import { ANIMAL } from '../textos'
import type { NomeAnimal } from '../useSimulador'
import { FUNDOS } from './MiniSim'
import { Modelo } from './Modelo'

export function EscolhaAnimal({ atual, aoEscolher, className }: { atual: NomeAnimal; aoEscolher: (a: NomeAnimal) => void; className?: string }) {
  return (
    <div className={className} role="group" aria-label={tr('Animais', 'Animals')}>
      {(NOMES_ANIMAIS as NomeAnimal[]).map((a) => (
        <button key={a} type="button" aria-pressed={atual === a} onClick={() => aoEscolher(a)}>
          <span className="cartao-vista" style={{ background: FUNDOS[ANIMAIS[a].ambiente] }}><Modelo animal={a} /></span>
          {ANIMAL[a]().nome}
        </button>
      ))}
    </div>
  )
}
