import type { CSSProperties } from 'react'
import { num, tr } from '../i18n'
import { VELOCIDADES } from '../velocidade.js'

// Slider com paradas de 0,25x a 10x. O valor do input é o índice da parada.
export const vezes = (v: number) => `${num(v, 2).replace(/([.,]\d*?)0+$/, '$1').replace(/[.,]$/, '')}x`

export function Velocidade({ valor, aoMudar }: { valor: number; aoMudar: (v: number) => void }) {
  const ultimo = VELOCIDADES.length - 1
  // um link pode trazer um valor fora das paradas: marca a mais próxima
  const i = VELOCIDADES.reduce((m, v, k) => (Math.abs(v - valor) < Math.abs(VELOCIDADES[m] - valor) ? k : m), 0)
  return (
    <label className="velocidade">
      <span>{tr('Velocidade', 'Speed')}</span>
      <input
        type="range"
        min={0}
        max={ultimo}
        step={1}
        value={i}
        aria-valuetext={vezes(valor)}
        style={{ '--p': `${(i / ultimo) * 100}%` } as CSSProperties}
        onChange={(e) => aoMudar(VELOCIDADES[e.currentTarget.valueAsNumber])}
      />
      <span className="velocidade-valor" aria-hidden="true">
        {vezes(valor)}
      </span>
    </label>
  )
}
