import { useEffect, useRef, useState, type RefObject } from 'react'
import { num, tr } from '../i18n'
import type { Medida } from '../useSimulador'

// "Ordem" do bando ao vivo: 100% = todos na mesma direção. Guarda a própria leitura para não redesenhar o painel inteiro.
export const estadoDoBando = (m: { ordem: number; giro: number }) =>
  m.giro > 0.6 && m.ordem < 0.6 ? tr('Girando em roda', 'Circling in a mill') : m.ordem > 0.75 ? tr('Quase todos na mesma direção', 'Almost everyone in the same direction') : m.ordem > 0.4 ? tr('Vários rumos ao mesmo tempo', 'Several directions at once') : tr('Cada um para um lado', 'Everyone going their own way')

const PONTOS = 60
export function Placar({ ouvir }: { ouvir: RefObject<((m: Medida) => void) | null> }) {
  const [m, setM] = useState<Medida | null>(null)
  const hist = useRef<number[]>([])
  useEffect(() => {
    ouvir.current = (x) => { hist.current = [...hist.current, x.ordem].slice(-PONTOS); setM(x) }
    return () => { ouvir.current = null }
  }, [ouvir])
  const h = hist.current, linha = h.map((v, k) => `${((PONTOS - h.length + k) / (PONTOS - 1)) * 100},${(1 - v) * 32 + 2}`).join(' ')
  return (
    <div className="placar">
      <p><span>{tr('Ordem do bando', 'Group order')}</span><strong className="num">{m ? `${num(m.ordem * 100)}%` : '–'}</strong></p>
      <svg viewBox="0 0 100 36" preserveAspectRatio="none" aria-hidden="true">
        <line x1="0" x2="100" y1="2" y2="2" /><line x1="0" x2="100" y1="34" y2="34" />
        {h.length > 1 && <polyline points={linha} />}
      </svg>
      <p className="placar-nota">{m ? estadoDoBando(m) : '…'}</p>
      {!!m?.atrasada && <p className="placar-nota">{tr('Este aparelho está rodando mais devagar que o pedido. Diminua a quantidade.', 'This device is running slower than requested. Lower the amount.')}</p>}
    </div>
  )
}
