import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { acesso, ouvirAcesso } from './acesso'
import { tr } from './i18n'
import { MenuAcesso } from './components/MenuAcesso'
import { SeletorIdioma } from './components/SeletorIdioma'
import { Inicio } from './screens/Inicio'
import { Guia } from './screens/Guia'
import { Simulador } from './screens/Simulador'

type Tela = 'inicio' | 'guia' | 'sim'

// Rotas por hash (funciona em qualquer hospedagem estática): #/ início, #/guia, #/sim?…
const telaDoHash = (h: string): Tela => (h.startsWith('#/guia') ? 'guia' : h.startsWith('#/sim') ? 'sim' : 'inicio')

export function App() {
  const [hash, setHash] = useState(location.hash)
  const tela = telaDoHash(hash)
  useSyncExternalStore(ouvirAcesso, () => acesso) // trocar uma opção redesenha a tela

  useEffect(() => {
    const mudou = () => { setHash(location.hash); scrollTo(0, 0) }
    addEventListener('hashchange', mudou)
    return () => removeEventListener('hashchange', mudou)
  }, [])

  // ao trocar de tela, o foco vai para o conteúdo novo (no carregamento, não)
  const conteudo = useRef<HTMLElement>(null)
  const telaFocada = useRef(tela)
  useEffect(() => {
    if (telaFocada.current !== tela) conteudo.current?.focus()
    telaFocada.current = tela
  }, [tela])

  const links: [Tela, string, string][] = [
    ['inicio', '#/', tr('Início', 'Home')],
    ['guia', '#/guia', tr('Como funciona', 'How it works')],
    ['sim', '#/sim', tr('Simulador', 'Simulator')],
  ]
  const nome = links.find(([t]) => t === tela)![2]
  useEffect(() => { document.title = tela === 'inicio' ? 'Boids' : `${nome} · Boids` }, [tela, nome])

  return (
    <>
      {/* o hash é a rota: o link só move o foco */}
      <a className="pular btn btn-primario" href="#conteudo" onClick={(e) => { e.preventDefault(); conteudo.current?.focus() }}>
        {tr('Pular para o conteúdo', 'Skip to content')}
      </a>
      <header className="nav">
        <a className="marca" href="#/">
          <svg className="ico" viewBox="4 5 26 23" fill="currentColor" aria-hidden="true"><path d="M27 7 12 10l5 3 1 6z" /><path d="M17 17 5 19l4 2.5 1 5z" opacity=".75" /><path d="M27 20l-9 1.5 3 2 .8 4z" opacity=".5" /></svg>
          Boids
        </a>
        <nav className="links" aria-label={tr('Principal', 'Main')}>
          {links.map(([t, href, n]) => <a key={t} href={href} aria-current={tela === t ? 'page' : undefined}>{n}</a>)}
        </nav>
        <div className="nav-ferramentas">
          <MenuAcesso />
          <SeletorIdioma />
        </div>
      </header>
      <main id="conteudo" ref={conteudo} tabIndex={-1} aria-label={nome}>
        {tela === 'inicio' && <Inicio />}
        {tela === 'guia' && <Guia />}
        {tela === 'sim' && <Simulador key={hash} hash={hash} />}
      </main>
    </>
  )
}
