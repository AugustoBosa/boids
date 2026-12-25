import type { ReactNode } from 'react'

// Liga/desliga, igual em todas as telas.
export function Chave({ ligada, aoMudar, dica, children, disabled, className = '' }: { ligada: boolean; aoMudar: () => void; dica?: string; children: ReactNode; disabled?: boolean; className?: string }) {
  return (
    <button type="button" role="switch" aria-checked={ligada} className={`chave ${className}`} disabled={disabled} onClick={aoMudar}>
      <span>{children}{dica && <small>{dica}</small>}</span>
      <span className="trilho" aria-hidden="true" />
    </button>
  )
}
