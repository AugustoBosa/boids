import { useEffect, useRef, useState, type KeyboardEvent } from 'react'

// Menu suspenso: fecha ao tocar fora ou com Esc, que devolve o foco ao botão.
export function useMenu() {
  const [aberto, setAberto] = useState(false)
  const raiz = useRef<HTMLDivElement>(null)
  const botao = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!aberto) return
    const fora = (e: PointerEvent) => !raiz.current?.contains(e.target as Node) && setAberto(false)
    addEventListener('pointerdown', fora)
    return () => removeEventListener('pointerdown', fora)
  }, [aberto])
  const onKeyDown = (e: KeyboardEvent) => { if (e.key === 'Escape' && aberto) { setAberto(false); botao.current?.focus() } }
  return { aberto, setAberto, botao, caixa: { ref: raiz, onKeyDown } }
}
