import { useRef, useState } from 'react'
import { ArrowRight } from 'lucide-react'
import { ANIMAIS, NOMES_ANIMAIS } from '../animais.js'
import { tr } from '../i18n'
import { menosMovimento } from '../movimento.js'
import { BotaoPausa } from '../components/BotaoPausa'
import { FUNDOS, MiniSim } from '../components/MiniSim'
import { Modelo } from '../components/Modelo'
import { FORMACOES } from '../params.js'
import { ANIMAL, FORMACAO, REGRA } from '../textos'
import { paramsIniciais, useSimulador, type NomeAnimal, type NomeFormacao } from '../useSimulador'
import './Inicio.css'

const VITRINE: [NomeFormacao, NomeAnimal, number][] = [['roda', 'peixe', 220], ['migracao', 'estorninho', 160], ['enxame', 'abelha', 120], ['grupos', 'morcego', 160]]
const REGRAS = [['separacao', 'sep'], ['alinhamento', 'ali'], ['coesao', 'coe']] as const

export function Inicio() {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [inicial] = useState(() => paramsIniciais({ ...FORMACOES.murmuracao, animal: 'estorninho', formacao: 'murmuracao' }))
  const { params: p, acoes } = useSimulador({ canvas, inicial, dims: 3, decorativo: true })
  const [parado, setParado] = useState(menosMovimento)

  return (
    <div className="inicio">
      <section className="heroi" aria-label={tr('Início', 'Home')}>
        <canvas ref={canvas} className="heroi-sim" aria-hidden="true" />
        <div className="heroi-texto">
          <h1>{tr('Ninguém lidera o bando', 'Nobody leads the flock')}</h1>
          <p>
            {tr(
              'Cardumes, revoadas e enxames surgem quando cada animal segue três regras simples, olhando só para quem está perto.',
              'Schools, flocks and swarms appear when each animal follows three simple rules, looking only at those nearby.',
            )}
          </p>
          <div className="heroi-acoes">
            <a className="btn btn-primario" href={acoes.link()}>{tr('Abrir simulador', 'Open simulator')}<ArrowRight className="ico" aria-hidden="true" /></a>
            <a className="btn btn-fantasma" href="#/guia">{tr('Como funciona?', 'How does it work?')}</a>
          </div>
        </div>
        <div className="heroi-escolha">
          <div role="group" aria-label={tr('Animais', 'Animals')}>
            {(NOMES_ANIMAIS as NomeAnimal[]).map((a) => (
              <button key={a} type="button" aria-pressed={p.animal === a} onClick={() => acoes.definir('animal', a)}>
                <span className="cartao-vista" style={{ background: FUNDOS[ANIMAIS[a].ambiente] }}><Modelo animal={a} /></span>
                {ANIMAL[a]().nome}
              </button>
            ))}
          </div>
          <BotaoPausa pausado={p.paused} aoMudar={acoes.alternarPausa} />
        </div>
      </section>

      <section className="faixa">
        <h2>{tr('Três regras, e só', 'Three rules, that is all')}</h2>
        <ul className="regras">
          {REGRAS.map(([k, m]) => {
            const [nome, frase] = REGRA[k]()
            return (
              <li key={k}>
                <div className="regras-vista"><MiniSim marcar={m} count={45} tamanho={1.9} velocidade={0.5} pausado={parado} regras={{ volta: true, raio: 0.2 }} /></div>
                <h3 className={`c-${m}`}>{nome}</h3>
                <p>{frase}.</p>
              </li>
            )
          })}
        </ul>
      </section>

      <section className="faixa">
        <h2>{tr('Mude as regras, mude o bando', 'Change the rules, change the flock')}</h2>
        <ul className="vitrine">
          {VITRINE.map(([f, a, n]) => {
            const [nome, frase] = FORMACAO[f]()
            return (
              <li key={f}>
                <a href={`#/sim?f=${f}&e=${a}`}>
                  <span className="vitrine-vista"><MiniSim animal={a} count={n} regras={FORMACOES[f]} pausado={parado} /></span>
                  <strong>{nome}</strong>
                  <span>{frase}</span>
                </a>
              </li>
            )
          })}
        </ul>
        <BotaoPausa pausado={parado} aoMudar={setParado} />
      </section>
    </div>
  )
}
