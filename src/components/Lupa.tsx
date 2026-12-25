import { useEffect, useRef, useState } from 'react'
import { Shuffle, Video } from 'lucide-react'
import { num, tr } from '../i18n'
import type { Camada, Leitura, Lupa as TLupa } from '../lupa'
import type { Params } from '../useSimulador'
import './Lupa.css'

// Painel da lupa: um boid ampliado, com o que ele vê e as setas de cada regra.
type Props = {
  lupa: TLupa; p: Params; pronto: string; usarLupa: (cv: HTMLCanvasElement | null) => void
  outro: () => void; seguindo: boolean; seguir: (v: boolean) => void
}

const frase = (l: Leitura): string => ({
  sozinho: () => tr('Não vê ninguém por perto e segue reto.', 'It sees nobody nearby and goes straight.'),
  calmo: () => tr('Está em equilíbrio: quase nada o faz mudar de rumo.', 'It is in balance: almost nothing makes it change course.'),
  sep: () => tr('Está desviando: tem alguém perto demais.', 'It is dodging: someone is too close.'),
  ali: () => tr('Está virando para a mesma direção das vizinhas.', 'It is turning to face the same way as its neighbors.'),
  coe: () => tr('Está voltando para o meio das vizinhas.', 'It is going back to the middle of its neighbors.'),
  medo: () => tr('Está reagindo ao predador ou ao seu cursor.', 'It is reacting to the predator or to your cursor.'),
  lugar: () => tr('Está virando por causa da borda ou do abrigo.', 'It is turning because of the edge or the shelter.'),
})[l.dominante]()

export function Lupa({ lupa, p, pronto, usarLupa, outro, seguindo, seguir }: Props) {
  const lente = useRef<HTMLCanvasElement>(null), marcas = useRef<HTMLCanvasElement>(null)
  const [l, setL] = useState<Leitura | null>(null)
  const [, redesenhar] = useState(0)
  useEffect(() => {
    lupa.marcas = marcas.current
    lupa.aoLer = setL
    usarLupa(lente.current)
    return () => { lupa.marcas = null; lupa.aoLer = null; usarLupa(null) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lupa, pronto])

  const forcas = [
    ['sep', tr('Separação', 'Separation')], ['ali', tr('Alinhamento', 'Alignment')], ['coe', tr('Coesão', 'Cohesion')],
    ['medo', tr('Predador e cursor', 'Predator and cursor')], ['lugar', tr('Borda e abrigo', 'Edge and shelter')],
  ] as const
  const camadas: [Camada, string][] = [
    ['regras', tr('Setas das regras', 'Rule arrows')], ['total', tr('Seta do resultado', 'Result arrow')],
    ['vizinhas', tr('Linhas até as vizinhas', 'Lines to the neighbors')], ['visao', tr('Campo de visão', 'Field of view')], ['mapa', tr('Mostrar também na cena', 'Show in the scene too')],
  ]
  return (
    <div className="lupa">
      <div className="lupa-quadro">
        <canvas ref={lente} key={pronto} role="img" aria-label={l ? `${tr('{n} vizinhas à vista', '{n} neighbors in view', { n: l.vizinhas })}. ${frase(l)}` : tr('Animal ampliado', 'Magnified animal')} />
        <canvas ref={marcas} className="lupa-marcas" aria-hidden="true" />
      </div>
      <p className="lupa-frase">{l ? frase(l) : tr('Escolhendo um animal…', 'Choosing an animal…')}</p>
      <dl className="lupa-dados">
        <div><dt>{tr('Vizinhas à vista', 'Neighbors in view')}</dt><dd>{l ? num(l.vizinhas) : '–'}</dd></div>
        <div><dt>{tr('Velocidade', 'Speed')}</dt><dd>{l ? `${num(l.velocidade * 100)}%` : '–'}</dd></div>
      </dl>
      <ul className="lupa-forcas">
        {forcas.map(([k, nome]) => {
          const v = l ? Math.min(1, l.partes[k]) : 0
          return (
            <li key={k} className={`f-${k}`}>
              <span className="cor" aria-hidden="true" />
              <span>{nome}</span>
              <span className="lupa-barra" aria-hidden="true"><i style={{ transform: `scaleX(${v})` }} /></span>
              <span className="num">{num(v * 100)}%</span>
            </li>
          )
        })}
        <li className="f-total"><span className="cor" aria-hidden="true" /><span>{tr('Resultado: para onde ele vai virar', 'Result: where it will turn')}</span></li>
      </ul>
      <div className="lupa-acoes">
        <button type="button" className="btn btn-fantasma" onClick={outro}><Shuffle className="ico" aria-hidden="true" />{tr('Outro animal', 'Another animal')}</button>
        <button type="button" className="btn btn-fantasma" aria-pressed={seguindo} onClick={() => seguir(!seguindo)}><Video className="ico" aria-hidden="true" />{tr('Seguir', 'Follow')}</button>
      </div>
      <div className="lupa-camadas" role="group" aria-label={tr('O que mostrar', 'What to show')}>
        {camadas.map(([k, nome]) => (
          <button key={k} type="button" role="switch" className="chave" aria-checked={lupa.camadas[k]} onClick={() => { lupa.alternar(k); redesenhar((n) => n + 1) }}>
            {nome}<span className="trilho" aria-hidden="true" />
          </button>
        ))}
      </div>
      {p.velocidade >= 1 && !p.paused && <p className="sim-dica">{tr('Dica: em 0,25x fica mais fácil acompanhar.', 'Tip: at 0.25x it is easier to follow.')}</p>}
    </div>
  )
}
