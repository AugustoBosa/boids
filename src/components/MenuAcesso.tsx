import { useEffect, useRef, useState } from 'react'
import { Accessibility } from 'lucide-react'
import { OPCOES, acesso, definirAcesso, type Opcao } from '../acesso'
import { tr } from '../i18n'
import './MenuAcesso.css'

// Acessibilidade ao lado do idioma, em todas as telas: vale no app inteiro e fica salvo.
const TEXTO: Record<Opcao, () => [string, string]> = {
  cores: () => [tr('Modo daltônico', 'Color blind mode'), tr('Cores que se diferenciam também pelo claro e escuro', 'Colors that also differ in light and dark')],
  contraste: () => [tr('Mais contraste', 'More contrast'), tr('Painéis opacos e contornos fortes', 'Opaque panels and strong outlines')],
  movimento: () => [tr('Menos movimento', 'Less motion'), tr('Simulações começam pausadas', 'Simulations start paused')],
}

export function MenuAcesso() {
  const [aberto, setAberto] = useState(false)
  const raiz = useRef<HTMLDivElement>(null)
  const botao = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!aberto) return
    const fora = (e: PointerEvent) => !raiz.current?.contains(e.target as Node) && setAberto(false)
    addEventListener('pointerdown', fora)
    return () => removeEventListener('pointerdown', fora)
  }, [aberto])
  const nome = tr('Acessibilidade', 'Accessibility')
  return (
    <div className="acesso" ref={raiz} onKeyDown={(e) => { if (e.key === 'Escape' && aberto) { setAberto(false); botao.current?.focus() } }}>
      <button ref={botao} type="button" className="idioma-botao" aria-expanded={aberto} aria-label={nome} title={nome} onClick={() => setAberto(!aberto)}>
        <Accessibility className="ico" aria-hidden="true" />
      </button>
      {aberto && (
        <div className="acesso-lista" role="group" aria-label={nome}>
          {OPCOES.map((k) => {
            const [titulo, dica] = TEXTO[k]()
            return (
              <button key={k} type="button" role="switch" aria-checked={acesso[k]} className="chave" onClick={() => definirAcesso(k, !acesso[k])}>
                <span>{titulo}<small>{dica}</small></span>
                <span className="trilho" aria-hidden="true" />
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
