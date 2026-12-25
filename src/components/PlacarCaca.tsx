import { useEffect, useReducer } from 'react'
import { num, tr } from '../i18n'
import { FORMACAO, REGRA } from '../textos'
import { medirCaca, type Params } from '../useSimulador'

// Resultado da caça ao vivo, e o das configurações já testadas com os mesmos predadores.
export function PlacarCaca({ p }: { p: Params }) {
  const [, ler] = useReducer((n: number) => n + 1, 0)
  useEffect(() => { const t = setInterval(ler, 500); return () => clearInterval(t) }, [])
  const { minutos, porMinuto } = medirCaca(p), taxa = (v: number) => num(v, 1), acerto = (a: number, b: number) => (b ? `${num((a / b) * 100)}%` : '–')
  const botes = p.predadores.reduce((s, o) => s + o.investidas, 0), certos = p.predadores.reduce((s, o) => s + o.capturas, 0)
  return (
    <div className="caca">
      <dl className="lupa-dados">
        <div><dt>{tr('Capturados', 'Caught')}</dt><dd>{num(p.capturas)}</dd></div>
        <div><dt>{tr('Restam no bando', 'Left in the group')}</dt><dd>{num(p.count - p.mortos.size)}</dd></div>
        <div><dt>{tr('Capturas por minuto', 'Catches per minute')}</dt><dd>{minutos < 0.1 ? '…' : taxa(porMinuto)}</dd></div>
        <div><dt>{tr('Investidas que deram certo', 'Successful chases')}</dt><dd>{acerto(certos, botes)}</dd></div>
      </dl>
      {p.predadores.length > 1 && (
        <ul className="caca-lista">
          {p.predadores.map((o, k) => <li key={k}><span>{tr('Predador {n}', 'Predator {n}', { n: k + 1 })}</span><span className="num">{tr('{a} de {b} investidas', '{a} of {b} chases', { a: num(o.capturas), b: num(o.investidas) })}</span></li>)}
        </ul>
      )}
      <h3>{tr('Comparar configurações do bando', 'Compare group settings')}</h3>
      {p.testes.length > 0 && (
        <ol className="caca-lista">
          {[...p.testes].sort((a, b) => a.porMinuto - b.porMinuto).map((t) => (
            <li key={t.id}>
              <span>{t.formacao ? FORMACAO[t.formacao]()[0] : (['separacao', 'alinhamento', 'coesao'] as const).map((k) => `${REGRA[k]()[0]} ${num(t[k], 2)}`).join(' · ')}</span>
              <span className="num">{tr('{n} por minuto', '{n} per minute', { n: taxa(t.porMinuto) })}</span>
            </li>
          ))}
        </ol>
      )}
      <p className="sim-dica">{tr('Deixe rodar 1 minuto da simulação e mude a formação ou as regras do bando: o resultado entra nesta lista. Menos capturas, melhor defesa. Mudar os predadores ou a quantidade limpa a lista.', 'Let it run for 1 simulation minute and change the formation or the group rules: the result goes into this list. Fewer catches, better defense. Changing the predators or the amount clears the list.')}</p>
    </div>
  )
}
