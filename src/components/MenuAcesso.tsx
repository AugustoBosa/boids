import { Accessibility } from 'lucide-react'
import { OPCOES, acesso, definirAcesso, type Opcao } from '../acesso'
import { tr } from '../i18n'
import { Chave } from './Chave'
import { useMenu } from './useMenu'
import './MenuAcesso.css'

// Acessibilidade ao lado do idioma, em todas as telas: vale no app inteiro e fica salvo.
const TEXTO: Record<Opcao, () => [string, string]> = {
  cores: () => [tr('Modo daltônico', 'Color blind mode'), tr('Cores que se diferenciam também pelo claro e escuro', 'Colors that also differ in light and dark')],
  contraste: () => [tr('Mais contraste', 'More contrast'), tr('Painéis opacos e contornos fortes', 'Opaque panels and strong outlines')],
  movimento: () => [tr('Menos movimento', 'Less motion'), tr('Simulações começam pausadas', 'Simulations start paused')],
}

export function MenuAcesso() {
  const { aberto, setAberto, botao, caixa } = useMenu()
  const nome = tr('Acessibilidade', 'Accessibility')
  return (
    <div className="acesso" {...caixa}>
      <button ref={botao} type="button" className="idioma-botao" aria-expanded={aberto} aria-label={nome} title={nome} onClick={() => setAberto(!aberto)}>
        <Accessibility className="ico" aria-hidden="true" />
      </button>
      {aberto && (
        <div className="acesso-lista" role="group" aria-label={nome}>
          {OPCOES.map((k) => {
            const [titulo, dica] = TEXTO[k]()
            return <Chave key={k} ligada={acesso[k]} dica={dica} aoMudar={() => definirAcesso(k, !acesso[k])}>{titulo}</Chave>
          })}
        </div>
      )}
    </div>
  )
}
