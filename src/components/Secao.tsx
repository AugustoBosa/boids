import { useId, useState, type ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'
import './Secao.css'

// Seção colapsável do painel. `chave` identifica a seção no localStorage (o título muda com o idioma).
type Props = {
  titulo: string
  chave: string
  aberta?: boolean
  children: ReactNode
}

const nomeChave = (chave: string) => `boids.secao.${chave}`

function lembrada(chave: string, padrao: boolean): boolean {
  try {
    const v = localStorage.getItem(nomeChave(chave))
    return v === null ? padrao : v === '1'
  } catch {
    return padrao
  }
}

function lembrar(chave: string, aberta: boolean) {
  try {
    localStorage.setItem(nomeChave(chave), aberta ? '1' : '0')
  } catch {
    /* sem storage: vale só até recarregar */
  }
}

export function Secao({ titulo, chave, aberta: padrao = true, children }: Props) {
  const [aberta, setAberta] = useState(() => lembrada(chave, padrao))
  const corpo = useId()

  const alternar = () => {
    const nova = !aberta
    setAberta(nova)
    lembrar(chave, nova)
  }

  return (
    <section className="secao">
      <h2 className="secao-titulo">
        <button
          type="button"
          className="secao-cabeca"
          aria-expanded={aberta}
          aria-controls={aberta ? corpo : undefined}
          onClick={alternar}
        >
          <span>{titulo}</span>
          <ChevronDown className="ico secao-seta" aria-hidden="true" />
        </button>
      </h2>
      {aberta && (
        <div id={corpo} className="secao-corpo">
          {children}
        </div>
      )}
    </section>
  )
}
