import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { Camera, ChevronDown, Hand, Link2, Move3d, PanelRightClose, PanelRightOpen, Rotate3d, RotateCcw, Search, Shuffle, StepForward } from 'lucide-react'
import { acesso } from '../acesso'
import { DENSIDADE_REF } from '../boids.js'
import { num, tr } from '../i18n'
import { BotaoPausa } from '../components/BotaoPausa'
import { Chave } from '../components/Chave'
import { EscolhaAnimal } from '../components/EscolhaAnimal'
import { Lupa } from '../components/Lupa'
import { Placar } from '../components/Placar'
import { PlacarCaca } from '../components/PlacarCaca'
import { Secao } from '../components/Secao'
import { Velocidade } from '../components/Velocidade'
import { LIMITES, MAX_CPU, MAX_GPU, NOMES_FORMACOES, decode } from '../params.js'
import { LIMITES_CACA } from '../predadores.js'
import { ALVO, ANIMAL, CACA, FORMACAO, REGRA } from '../textos'
import { MAX_AUTO } from '../capacidade.js'
import { paramsIniciais, useSimulador, type Alvo, type Dims, type Medida, type NomeAnimal, type NomeFormacao, type Params } from '../useSimulador'
import './Simulador.css'

// 2 algarismos significativos: 12.345 → 12.000
const redondo = (v: number) => { const e = 10 ** Math.max(0, Math.floor(Math.log10(v)) - 1); return Math.round(v / e) * e }

// Slider. Com `aoSoltar`, mostra o rascunho enquanto arrasta e aplica só ao soltar. `log`: escala logarítmica.
type AjusteProps = { nome: string; dica?: string; valor: number; faixa: number[]; formato: (v: number) => string; aoMudar?: (v: number) => void; aoSoltar?: (v: number) => void; log?: boolean; cor?: string }
function Ajuste({ nome, dica, valor, faixa: [min, max, step], formato, aoMudar, aoSoltar, log, cor }: AjusteProps) {
  const [rascunho, setRascunho] = useState<number | null>(null)
  const mostrado = rascunho ?? valor
  const de = (x: number) => (log ? Math.max(min, Math.min(max, redondo(10 ** x))) : x), para = (v: number) => (log ? Math.log10(v) : v)
  const [lo, hi] = [para(min), para(max)]
  const soltar = () => { setRascunho(null); if (rascunho !== null && rascunho !== valor) aoSoltar?.(rascunho) } // sem rascunho: só passou por aqui
  return (
    <label className="sim-ajuste" style={cor ? ({ '--accent': cor } as CSSProperties) : undefined}>
      <span className="sim-ajuste-topo">
        <span>{nome}</span>
        <span className="num" aria-hidden="true">{formato(mostrado)}</span>
      </span>
      {dica && <small>{dica}</small>}
      <input
        type="range" min={lo} max={hi} step={log ? 0.01 : step} value={para(mostrado)} aria-valuetext={formato(mostrado)}
        style={{ '--p': `${((para(mostrado) - lo) / (hi - lo)) * 100}%` } as CSSProperties}
        onChange={(e) => { const v = de(e.currentTarget.valueAsNumber); if (aoSoltar) setRascunho(v); else aoMudar?.(v) }}
        onPointerUp={soltar} onPointerCancel={soltar} onKeyUp={soltar}
      />
    </label>
  )
}

// atalhos de letras e números podem disparar com comandos de voz: dá para desligar
const CHAVE_ATALHOS = 'boids.atalhos'
const atalhosSalvos = () => { try { return localStorage.getItem(CHAVE_ATALHOS) !== '0' } catch { return true } }

export function Simulador({ hash }: { hash: string }) {
  const dims: Dims = /[?&]d=2(&|$)/.test(hash) ? 2 : 3
  const inicial = useMemo(() => paramsIniciais(decode(hash) as Partial<Params>), [hash])
  const canvas = useRef<HTMLCanvasElement>(null), mira = useRef<HTMLDivElement>(null), fps = useRef<HTMLSpanElement>(null), vivos = useRef<HTMLSpanElement>(null)
  const placar = useRef<((m: Medida) => void) | null>(null)
  const { params: p, acoes, estado, capacidade, lupa, aoTocar } = useSimulador({
    canvas, inicial, dims, mira,
    aoMedir: (m) => { placar.current?.(m); if (fps.current) fps.current.textContent = `${m.fps} FPS`; if (vivos.current) vivos.current.textContent = num(p.count - p.mortos.size) },
  })
  const [atalhos, setAtalhos] = useState(atalhosSalvos)
  const [anuncio, setAnuncio] = useState({ texto: '', vez: 0 }) // leitor de tela; a vez alterna um espaço para repetir a frase
  const anunciar = (texto: string) => setAnuncio((a) => ({ texto, vez: a.vez + 1 }))
  const [aviso, setAviso] = useState('')
  const [gaveta, setGaveta] = useState(false) // celular: gaveta inferior
  const [recolhido, setRecolhido] = useState(false) // desktop: painel escondido à direita
  const timer = useRef(0)
  const aoMapa = useCallback((cv: HTMLCanvasElement | null) => { lupa.mapa = cv }, [lupa])
  const cacador = p.caca[Math.max(0, p.predSel)]
  const animal = ANIMAL[p.animal](), pronto = estado === 'gpu' || estado === 'cpu'

  const avisar = (texto: string, ms = 2500) => {
    setAviso(texto)
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setAviso(''), ms)
  }
  const formar = (n: NomeFormacao) => { acoes.formacao(n); anunciar(tr('Formação: {f}', 'Formation: {f}', { f: FORMACAO[n]()[0] })) }
  const trocar = (a: NomeAnimal) => { acoes.definir('animal', a); anunciar(ANIMAL[a]().nome) }
  const sortear = () => { acoes.sortear(); anunciar(tr('Regras sorteadas', 'Rules shuffled')) }
  const pausar = () => { acoes.alternarPausa(); anunciar(p.paused ? tr('Pausado', 'Paused') : tr('Rodando', 'Running')) }
  const passo = () => { acoes.passo(); anunciar(tr('Avançou um passo', 'Advanced one step')) }
  const resetar = () => { acoes.reset(); anunciar(tr('Recomeçou do zero', 'Started over')) }
  const ampliar = (sim: boolean) => {
    acoes.ampliar(sim)
    anunciar(sim ? tr('Lupa ligada', 'Magnifier on') : tr('Lupa desligada', 'Magnifier off'))
    if (sim) { setRecolhido(false); setGaveta(true) } // o quadro da lupa fica no painel
  }
  const copiar = async () => avisar((await acoes.compartilhar()) ? tr('Link copiado', 'Link copied') : tr('Link na barra de endereço', 'Link in the address bar'))
  aoTocar.current = (s) => anunciar(s > 0 ? tr('Atraindo', 'Attracting') : s < 0 ? tr('Assustando', 'Scaring') : tr('Parou', 'Stopped'))

  useEffect(() => {
    if (acesso.movimento) avisar(tr('Começou pausado: a opção Menos movimento está ligada', 'Started paused: the Less motion option is on'), 6000)
    return () => clearTimeout(timer.current)
  }, [])

  // atalhos no window; a função é trocada a cada render, então o ouvinte lê sempre as ações atuais
  const atalho = useRef<(e: KeyboardEvent) => void>(() => {})
  atalho.current = (e) => {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || !pronto) return
    const k = e.key.toLowerCase(), alvo = e.target as HTMLElement | null
    if (!atalhos && /^[a-z0-9]$/.test(k)) return
    if (alvo?.closest('input, textarea, select')) return
    if (k === ' ' && alvo?.closest('button, a')) return // espaço num botão já é o clique dele
    if (k === 'escape' && lupa.ativa) ampliar(false)
    else if (k === 'l') ampliar(!lupa.ativa)
    else if (k === ' ') { e.preventDefault(); pausar() }
    else if (k === 'arrowright') { e.preventDefault(); passo() }
    else if (k === 'r') resetar()
    else if (k === 'm') sortear()
    else if (k === 'f' && lupa.ativa) acoes.seguir(!acoes.seguindo)
    else if (/^[1-9]$/.test(k) && NOMES_FORMACOES[+k - 1]) formar(NOMES_FORMACOES[+k - 1] as NomeFormacao)
  }
  useEffect(() => {
    const ouvir = (e: KeyboardEvent) => atalho.current(e)
    addEventListener('keydown', ouvir)
    return () => removeEventListener('keydown', ouvir)
  }, [])

  const dedo = matchMedia('(pointer: coarse)').matches
  const dica = lupa.ativa
    ? tr('Clique num animal para ampliar', 'Click an animal to magnify it')
    : dedo ? (dims === 2 || p.tocar ? tr('Arraste o dedo para atrair · pinça aproxima', 'Drag your finger to attract · pinch to zoom') : tr('Arraste para girar · pinça aproxima · o botão Girar troca para Tocar', 'Drag to rotate · pinch to zoom · the Rotate button switches to Touch'))
    : dims === 2 ? tr('Arraste para atrair · botão direito assusta · role para aproximar', 'Drag to attract · right button scares · scroll to zoom')
    : p.tocar ? tr('Arraste para atrair · botão direito assusta', 'Drag to attract · right button scares')
    : tr('Arraste para girar · role para aproximar · Shift+arrastar atrai', 'Drag to rotate · scroll to zoom · Shift+drag attracts')
  const descricao = [
    !pronto ? estado === 'abrindo' && tr('Preparando', 'Getting ready') : `${num(p.count - p.mortos.size)} · ${animal.nome} · ${dims}D`,
    p.paused ? tr('Pausado', 'Paused') : tr('Rodando', 'Running'),
    p.formacao && tr('Formação: {f}', 'Formation: {f}', { f: FORMACAO[p.formacao]().join('. ') }),
    p.nPred > 0 && `${animal.predador}: ${p.nPred}. ${tr('Capturados', 'Caught')}: ${num(p.capturas)}`,
    lupa.ativa ? tr('Setas movem a mira. Enter escolhe o animal', 'Arrows move the crosshair. Enter chooses the animal') : tr('Setas movem a mira. Enter atrai, Shift+Enter assusta, Esc para', 'Arrows move the crosshair. Enter attracts, Shift+Enter scares, Esc stops'),
    tr('Mais e menos aproximam e afastam', 'Plus and minus zoom in and out'),
    dims === 3 && tr('Shift+setas giram a câmera', 'Shift+arrows rotate the camera'),
  ].filter(Boolean).join('. ')

  const x = (v: number) => num(v, 2), pct = (v: number) => `${num(v * 100)}%`
  const regra = (k: 'separacao' | 'alinhamento' | 'coesao', cor: string) => {
    const [nome, d] = REGRA[k]()
    return <Ajuste nome={nome} dica={d} cor={`var(--${cor})`} valor={p[k]} faixa={LIMITES[k]} formato={x} aoMudar={(v) => acoes.definir(k, v)} />
  }
  const soCpu = new URLSearchParams(location.search).has('cpu'), semGpu = !('gpu' in navigator) || (!soCpu && estado === 'cpu')
  const tecla = (nome: string, ...ks: string[]) => <li key={nome}>{nome}<span className="sim-teclas">{ks.map((k) => <kbd key={k}>{k}</kbd>)}</span></li>

  return (
    <section className="sim" aria-label={tr('Simulador', 'Simulator')}>
      <h1 className="sr">{tr('Simulador', 'Simulator')}</h1>
      {/* application: o leitor de tela entrega as setas e o Enter à cena */}
      <canvas ref={canvas} className="sim-canvas" role="application" tabIndex={0} aria-label={tr('Cena da simulação', 'Simulation scene')} aria-describedby="sim-descricao" />
      <p id="sim-descricao" className="sr">{descricao}</p>
      <p className="sr" role="status">{anuncio.texto + (anuncio.vez % 2 ? '\u00a0' : '')}</p>
      <canvas ref={aoMapa} className="sim-vetores" aria-hidden="true" />
      <div ref={mira} className="sim-mira" aria-hidden="true" />
      {estado === 'erro' && <p className="sim-abrindo" role="alert">{tr('A simulação parou ou não abriu neste navegador. Recarregue a página.', 'The simulation stopped or did not open in this browser. Reload the page.')}</p>}
      {estado === 'abrindo' && <p className="sim-abrindo" role="status">{tr('Medindo o que este aparelho aguenta…', 'Measuring what this device can handle…')}</p>}

      <nav className="sim-modo" aria-label={tr('Modo de visualização', 'View mode')}>
        {([2, 3] as const).map((d) => <a key={d} href={acoes.link(d)} aria-current={dims === d ? 'page' : undefined}>{d}D</a>)}
      </nav>
      <button type="button" className={`btn btn-fantasma sim-recolher${recolhido ? ' recolhido' : ''}`} aria-expanded={!recolhido} aria-controls="sim-painel"
        aria-label={recolhido ? tr('Mostrar painel', 'Show panel') : tr('Esconder painel', 'Hide panel')} title={recolhido ? tr('Mostrar painel', 'Show panel') : tr('Esconder painel', 'Hide panel')} onClick={() => setRecolhido(!recolhido)}>
        {recolhido ? <PanelRightOpen className="ico" aria-hidden="true" /> : <PanelRightClose className="ico" aria-hidden="true" />}
      </button>

      <div className="sim-barra">
        <p className="sim-fala">{dica}</p>
        <div className="sim-camera">
          <BotaoPausa pausado={p.paused} aoMudar={pausar} />
          <button type="button" className="btn btn-fantasma" aria-pressed={lupa.ativa} onClick={() => ampliar(!lupa.ativa)}><Search className="ico" aria-hidden="true" /><span>{tr('Lupa', 'Magnifier')}</span></button>
          {dims === 3 && (
            <button type="button" className="btn btn-fantasma" aria-pressed={p.tocar} onClick={() => acoes.definir('tocar', !p.tocar)}>
              {p.tocar ? <Hand className="ico" aria-hidden="true" /> : <Rotate3d className="ico" aria-hidden="true" />}<span>{p.tocar ? tr('Tocar', 'Touch') : tr('Girar', 'Rotate')}</span>
            </button>
          )}
          <button type="button" className="btn btn-fantasma" onClick={() => acoes.resetarCamera()}><Move3d className="ico" aria-hidden="true" /><span>{tr('Ver tudo', 'View all')}</span></button>
        </div>
        <p className="sim-contador">{!pronto ? '…' : <><span ref={vivos}>{num(p.count - p.mortos.size)}</span>{` · ${animal.nome} · ${dims}D`}</>} · <span ref={fps}>– FPS</span></p>
      </div>
      <div className={`aviso${aviso ? ' on' : ''}`} role="status">{aviso}</div>

      <aside id="sim-painel" className={`sim-painel${gaveta ? ' aberta' : ''}${recolhido ? ' recolhido' : ''}`} inert={recolhido || undefined} aria-label={tr('Controles do simulador', 'Simulator controls')}>
        <button type="button" className="sim-alca" aria-expanded={gaveta} aria-controls="sim-corpo" onClick={() => setGaveta(!gaveta)}>
          <span className="sim-alca-grip" aria-hidden="true" />
          <span>{tr('Controles', 'Controls')}</span>
          <ChevronDown className="ico" aria-hidden="true" />
        </button>
        <div className="sim-painel-corpo" id="sim-corpo">
          {lupa.ativa && (
            <Secao chave="lupa" titulo={tr('Lupa', 'Magnifier')}>
              <Lupa lupa={lupa} p={p} pronto={estado} usarLupa={acoes.usarLupa} outro={acoes.outro} seguindo={acoes.seguindo} seguir={acoes.seguir} />
            </Secao>
          )}
          <Secao chave="animais" titulo={tr('Animais', 'Animals')}>
            <EscolhaAnimal className="sim-animais" atual={p.animal} aoEscolher={trocar} />
          </Secao>
          <Secao chave="formacoes" titulo={tr('Formações', 'Formations')}>
            <div className="sim-formacoes" role="group" aria-label={tr('Formações', 'Formations')}>
              {(NOMES_FORMACOES as NomeFormacao[]).map((n) => {
                const [nome, d] = FORMACAO[n]()
                return <button key={n} type="button" aria-pressed={p.formacao === n} onClick={() => formar(n)}><strong>{nome}</strong><small>{d}</small></button>
              })}
            </div>
          </Secao>
          <Secao chave="regras" titulo={tr('As três regras', 'The three rules')}>
            {regra('separacao', 'sep')}{regra('alinhamento', 'ali')}{regra('coesao', 'coe')}
            <Placar ouvir={placar} />
          </Secao>
          <Secao chave="predadores" titulo={tr('Predadores', 'Predators')}>
            <Ajuste nome={animal.predador} dica={tr('Cada um escolhe uma presa, persegue e captura quem encostar na boca. O capturado sai do bando.', 'Each one picks a prey, chases it and catches whoever touches its mouth. The caught animal leaves the group.')} valor={p.nPred} faixa={LIMITES.nPred} formato={(v) => num(v)} aoMudar={(v) => acoes.definir('nPred', v)} />
            {p.nPred > 0 && <>
              <PlacarCaca p={p} />
              <Chave ligada={p.manter} aoMudar={() => acoes.definir('manter', !p.manter)} dica={tr('Para comparar formações com os mesmos predadores', 'To compare formations with the same predators')}>{tr('Manter ao trocar de formação', 'Keep when changing formation')}</Chave>
              <h3 id="caca-quem">{tr('Regras de caça', 'Hunting rules')}</h3>
              <div className="caca-quem" role="group" aria-labelledby="caca-quem">
                {[-1, ...p.predadores.keys()].map((k) => <button key={k} type="button" aria-pressed={p.predSel === k} aria-label={k < 0 ? undefined : tr('Predador {n}', 'Predator {n}', { n: k + 1 })} onClick={() => acoes.definir('predSel', k)}>{k < 0 ? tr('Todos', 'All') : k + 1}</button>)}
              </div>
              <p className="sim-dica">{p.predSel < 0 ? tr('Os ajustes valem para todos. Escolha um número para dar regras só a ele.', 'The settings apply to all. Choose a number to give rules to that one only.') : tr('Só o predador {n}. Na cena, o círculo é a visão dele e a linha vai até a presa.', 'Predator {n} only. In the scene, the circle is its sight and the line goes to its prey.', { n: p.predSel + 1 })}</p>
              <p className="caca-alvo-nome" id="caca-alvo">{tr('Quem ele persegue', 'Whom it chases')}</p>
              <div className="sim-formacoes caca-alvo" role="group" aria-labelledby="caca-alvo">
                {(Object.keys(ALVO) as Alvo[]).map((a) => <button key={a} type="button" aria-pressed={cacador.alvo === a} onClick={() => acoes.definirCaca('alvo', a)}><strong>{ALVO[a]()}</strong></button>)}
              </div>
              {(Object.keys(CACA) as (keyof typeof CACA)[]).map((k) => {
                const [nome, d, formato] = CACA[k]()
                return <Ajuste key={k} nome={nome} dica={d} cor="var(--medo)" valor={cacador[k]} faixa={LIMITES_CACA[k]} formato={formato} aoMudar={(v) => acoes.definirCaca(k, v)} />
              })}
            </>}
          </Secao>
          <Secao chave="controles" titulo={tr('Controles', 'Controls')}>
            <div className="sim-acoes">
              <button type="button" className="btn btn-fantasma sim-acao" onClick={passo}><StepForward className="ico" aria-hidden="true" /><span>{tr('Passo', 'Step')}</span></button>
              <button type="button" className="btn btn-fantasma sim-acao" onClick={resetar}><RotateCcw className="ico" aria-hidden="true" /><span>{tr('Recomeçar', 'Restart')}</span></button>
              <button type="button" className="btn btn-fantasma sim-acao" onClick={sortear}><Shuffle className="ico" aria-hidden="true" /><span>{tr('Sortear', 'Shuffle')}</span></button>
            </div>
            <Velocidade valor={p.velocidade} aoMudar={(v) => acoes.definir('velocidade', v)} />
            <Ajuste nome={tr('Quantidade', 'Amount')} valor={Math.max(LIMITES.count[0], p.count)} faixa={[LIMITES.count[0], estado === 'gpu' ? MAX_GPU : MAX_CPU, 1]} log formato={(v) => num(v)} aoSoltar={(v) => acoes.definir('count', v)} />
            {p.count > capacidade && <p className="sim-dica">{tr('Acima de {n} pode ficar lento neste aparelho.', 'Above {n} it may run slowly on this device.', { n: num(capacidade) })}</p>}
            {p.count > DENSIDADE_REF[dims] * 4 && <p className="sim-dica">{tr('Com muitos animais, cada um fica menor e enxerga mais perto: surgem vários grupos.', 'With many animals, each one gets smaller and sees less far: several groups appear.')}</p>}
            <Chave ligada={p.auto} aoMudar={() => acoes.automatico(!p.auto)} dica={!Number.isFinite(capacidade) ? tr('Escolhe um número que roda bem neste aparelho', 'Picks a number that runs well on this device')
              : capacidade > MAX_AUTO[dims] ? tr('Este aparelho aguenta cerca de {n}. O automático usa {m}, para cada animal continuar visível.', 'This device can handle about {n}. Automatic uses {m}, so each animal stays visible.', { n: num(capacidade), m: num(MAX_AUTO[dims]) })
                : tr('Este aparelho aguenta cerca de {n}', 'This device can handle about {n}', { n: num(capacidade) })}>{tr('Quantidade automática', 'Automatic amount')}</Chave>
            <div className="sim-par">
              <button type="button" className="btn btn-fantasma" onClick={copiar}><Link2 className="ico" aria-hidden="true" /><span>{tr('Copiar link', 'Copy link')}</span></button>
              <button type="button" className="btn btn-fantasma" onClick={() => acoes.captura()}><Camera className="ico" aria-hidden="true" /><span>{tr('Salvar imagem', 'Save image')}</span></button>
            </div>
          </Secao>
          <Secao chave="ajustes" titulo={tr('Ajustes finos', 'Fine tuning')} aberta={false}>
            <Ajuste nome={tr('Alcance da visão', 'Sight distance')} dica={tr('Até onde cada um enxerga', 'How far each one sees')} valor={p.raio} faixa={LIMITES.raio} formato={(v) => num(v, 3)} aoMudar={(v) => acoes.definir('raio', v)} />
            <Ajuste nome={tr('Campo de visão', 'Field of view')} dica={tr('Em 360° ele vê até atrás', 'At 360° it even sees behind')} valor={p.angulo} faixa={LIMITES.angulo} formato={(v) => `${num(v)}°`} aoMudar={(v) => acoes.definir('angulo', v)} />
            <Ajuste nome={tr('Acaso', 'Randomness')} dica={tr('Desvios sem motivo: muito acaso desfaz o bando', 'Turns for no reason: too much randomness breaks up the group')} valor={p.ruido} faixa={LIMITES.ruido} formato={pct} aoMudar={(v) => acoes.definir('ruido', v)} />
            <Ajuste nome={tr('Abrigo', 'Shelter')} dica={tr('Vontade de ficar perto do centro', 'Desire to stay near the center')} valor={p.abrigo} faixa={LIMITES.abrigo} formato={pct} aoMudar={(v) => acoes.definir('abrigo', v)} />
            <Ajuste nome={tr('Tamanho dos animais', 'Animal size')} valor={p.tamanho} faixa={LIMITES.tamanho} formato={(v) => `${num(v, 1)}x`} aoMudar={(v) => acoes.definir('tamanho', v)} />
            <Chave ligada={p.corRumo} aoMudar={() => acoes.definir('corRumo', !p.corRumo)} dica={tr('Quem vai para o mesmo lado tem a mesma cor', 'Those going the same way share a color')}>{tr('Cor pela direção', 'Color by direction')}</Chave>
            <Chave ligada={p.volta} aoMudar={() => acoes.definir('volta', !p.volta)} dica={tr('Quem sai de um lado entra pelo outro', 'Whoever leaves one side comes in on the other')}>{tr('Mundo sem bordas', 'World without edges')}</Chave>
            <Chave ligada={p.inverte} aoMudar={() => acoes.definir('inverte', !p.inverte)} dica={tr('Útil em telas de toque', 'Useful on touch screens')}>{tr('Tocar assusta em vez de atrair', 'Touch scares instead of attracting')}</Chave>
            {/* o canvas só aceita um tipo de desenho: trocar recarrega a página */}
            <Chave ligada={!soCpu && !semGpu} disabled={semGpu} aoMudar={() => { location.href = `${location.pathname}${soCpu ? '' : '?cpu'}${acoes.link()}` }}
              dica={semGpu ? tr('Este navegador não dá acesso à placa de vídeo', 'This browser does not give access to the graphics card') : tr('Até {n} animais com a placa, {m} sem ela', 'Up to {n} animals with the card, {m} without it', { n: num(MAX_GPU), m: num(MAX_CPU) })}>
              {tr('Usar a placa de vídeo', 'Use the graphics card')}
            </Chave>
          </Secao>
          <Secao chave="atalhos" titulo={tr('Atalhos', 'Shortcuts')} aberta={false}>
            <Chave ligada={atalhos} dica={tr('Desligue se usar comandos de voz', 'Turn off if you use voice control')} aoMudar={() => {
              setAtalhos(!atalhos)
              try { localStorage.setItem(CHAVE_ATALHOS, atalhos ? '0' : '1') } catch { /* vale só até recarregar */ }
            }}>{tr('Atalhos de letras e números', 'Letter and number shortcuts')}</Chave>
            <p className="sim-dica">{tr('Sem mouse: chegue à cena com Tab e mova a mira com as setas.', 'Without a mouse: reach the scene with Tab and move the crosshair with the arrows.')}</p>
            <ul className="sim-atalhos">
              {tecla(tr('Pausar / continuar', 'Pause / resume'), tr('Espaço', 'Space'))}
              {tecla(tr('Passo', 'Step'), '→')}
              {tecla(tr('Recomeçar', 'Restart'), 'R')}
              {tecla(tr('Sortear', 'Shuffle'), 'M')}
              {tecla(tr('Lupa', 'Magnifier'), 'L')}
              {tecla(tr('Seguir o animal da lupa', 'Follow the magnified animal'), 'F')}
              {tecla(tr('Formações', 'Formations'), '1 – 9')}
              {tecla(tr('Atrair', 'Attract'), 'Enter')}
              {tecla(tr('Assustar', 'Scare'), 'Shift+Enter')}
              {tecla(tr('Aproximar e afastar', 'Zoom in and out'), '+ −')}
              {dims === 3 && tecla(tr('Girar a câmera', 'Rotate the camera'), 'Shift+←→↑↓')}
            </ul>
          </Secao>
        </div>
      </aside>
    </section>
  )
}
