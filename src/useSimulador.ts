import { useEffect, useReducer, useRef, useState, type RefObject } from 'react'
import { acesso } from './acesso'
import { FISICA, medidas, medir } from './boids.js'
import { MAX_AUTO, MIN_AUTO, criarGuarda, medirCapacidade } from './capacidade.js'
import { createGpuMotor, iniciarGpu } from './gpu/index.js'
import { criarLupa, type Vetor } from './lupa'
import { FORMACOES, LIMITES, MAX_CPU, MAX_GPU, PADRAO, cacaPadrao, encode } from './params.js'
import { ajustarPredadores, zerarCaca } from './predadores.js'
import { PASSO_MS, criarRitmo } from './velocidade.js'
import { larguraDoPainel, type createCamera } from './camera.js'

export type NomeFormacao = keyof typeof FORMACOES
export type NomeAnimal = 'peixe' | 'estorninho' | 'morcego' | 'abelha' | 'dardo'
export type Dims = 2 | 3
export type Alvo = 'perto' | 'isolada' | 'qualquer'
export type Caca = { velocidade: number; agilidade: number; visao: number; folego: number; descanso: number; confusao: number; alvo: Alvo }
type Predador = { pos: number[]; vel: number[]; fase: number; rolo: number; presa: number | null; investidas: number; capturas: number }
type Teste = { id: number; formacao: NomeFormacao | null; separacao: number; alinhamento: number; coesao: number; porMinuto: number }
export type Params = {
  animal: NomeAnimal; formacao: NomeFormacao | null
  separacao: number; alinhamento: number; coesao: number; raio: number; angulo: number; ruido: number; abrigo: number
  volta: boolean; roda: boolean; nPred: number; tamanho: number; count: number; velocidade: number; corRumo: boolean
  auto: boolean // a quantidade se ajusta ao aparelho
  paused: boolean
  tocar: boolean // 3D: arrastar atrai ou assusta em vez de girar a câmera
  inverte: boolean // o toque simples assusta em vez de atrair
  ponteiro: { pos: Vetor; sinal: number; raio: number; oculto?: boolean } | null
  predadores: Predador[]
  caca: Caca[] // regras de cada predador, pela ordem
  predSel: number // predador escolhido no painel; −1: todos
  manter: boolean // trocar de formação não muda o número de predadores
  mortos: Set<number>; capturas: number; eventos: { pos: number[]; idade: number }[]
  inicioTeste: { passos: number; capturas: number }; testes: Teste[] // comparação entre configurações do bando
  passos: number; sel: number; atraso: number; daltonico: boolean
}
type Amostra = { n: number; pos: Float32Array; vel: Float32Array; base: number; passo: number; lida: number; visto: number }
export type Motor = {
  gpu: boolean; ms: number; amostra: Amostra; cam: ReturnType<typeof createCamera>
  reset(p: Params, semente?: number): void
  reduzir(n: number): Promise<Set<number> | undefined> // ids já capturados, na nova contagem
  frame(p: Params, passos: number, foco: object | null, forcar?: boolean): boolean
  esperar(): Promise<unknown>
  capturar(p: Params, id: number): Promise<{ P: Float32Array; V: Float32Array } | null>
  ler(): Promise<{ pos: Float32Array; vel: Float32Array }>
  usarLupa(cv: HTMLCanvasElement | null): void
  dispose(): void
}
export type Medida = { ordem: number; giro: number; fps: number; atrasada: number }

export const paramsIniciais = (extra: Partial<Params> = {}): Params => ({
  // regras vindas do link sem o nome da formação: nenhuma fica marcada
  ...PADRAO, ...FORMACOES.bando, animal: 'peixe', formacao: Object.keys(extra).some((k) => k in PADRAO) ? null : 'bando', tamanho: 1, count: 0, velocidade: 1, corRumo: false, auto: extra.count === undefined,
  paused: acesso.movimento, tocar: false, inverte: false, ponteiro: null, predadores: [], caca: cacaPadrao() as Caca[], predSel: -1, manter: !!extra.caca || (!!extra.nPred && extra.nPred !== FORMACOES[extra.formacao ?? 'bando'].nPred), mortos: new Set(), capturas: 0, eventos: [], inicioTeste: { passos: 0, capturas: 0 }, testes: [], passos: 0, sel: -1, atraso: 0, daltonico: acesso.cores, ...extra,
})
// desde a última mudança de configuração, em minutos da simulação
export function medirCaca(p: Params) {
  const minutos = (p.passos - p.inicioTeste.passos) / 3600
  return { minutos, porMinuto: minutos ? (p.capturas - p.inicioTeste.capturas) / minutos : 0 }
}
// guarda o resultado da configuração que está saindo (se rodou 1 minuto) e recomeça a conta
function novoTeste(p: Params, limpar = false) {
  const { minutos, porMinuto } = medirCaca(p)
  if (limpar) p.testes = []
  else if (p.nPred && minutos >= 1) p.testes = [{ id: Date.now(), formacao: p.formacao, separacao: p.separacao, alinhamento: p.alinhamento, coesao: p.coesao, porMinuto }, ...p.testes].slice(0, 5)
  p.inicioTeste = { passos: p.passos, capturas: p.capturas }
}
// um animal que ainda está no bando; −1: não sobrou nenhum
function sortearVivo(p: Params) {
  const n = p.count, inicio = Math.floor(Math.random() * n)
  for (let k = 0; k < n; k++) if (!p.mortos.has((inicio + k) % n)) return (inicio + k) % n
  return -1
}
const MUNDO3: [number, number, number] = [1.6, 0.95, 1.6]
const NO_INICIO = { 2: 2_500, 3: 12_000 } // cena decorativa: leve, sem teste

// quantos boids este aparelho aguenta; medido uma vez por visita
const chaveCap = (dims: Dims, gpu: boolean) => `boids.capacidade.${dims}.${gpu ? 'gpu' : 'cpu'}`
const lerCap = (k: string) => { try { return Number(sessionStorage.getItem(k)) } catch { return 0 } }
const salvarCap = (k: string, n: number) => { try { sessionStorage.setItem(k, String(n)) } catch { /* sem storage: mede de novo a cada abertura */ } }

type Opcoes = {
  canvas: RefObject<HTMLCanvasElement | null>
  inicial: Params // lido só na montagem
  dims: Dims
  mira?: RefObject<HTMLElement | null>
  aoMedir?: (m: Medida) => void
  decorativo?: boolean // Início: sem teste do aparelho; o cursor assusta só de passar
}

// Simulação principal presa a um <canvas>: WebGPU quando há, senão CPU + WebGL.
// `params` é mutável e lido a cada passo; toda ação chama `atualizar()` para a tela redesenhar.
export function useSimulador({ canvas, inicial, dims, mira, aoMedir, decorativo }: Opcoes) {
  const params = useRef(inicial)
  const motor = useRef<Motor | null>(null)
  const mundo = useRef<number[]>(MUNDO3)
  const lupaRef = useRef<ReturnType<typeof criarLupa>>(null)
  const ritmo = useRef(criarRitmo())
  const medidor = useRef(aoMedir)
  medidor.current = aoMedir
  const aoTocar = useRef<(sinal: number) => void>(() => {}) // teclado: 1 atrai, −1 assusta, 0 parou
  const [estado, setEstado] = useState<'abrindo' | 'gpu' | 'cpu' | 'erro'>('abrindo')
  const capacidade = useRef(Infinity)
  const [, atualizar] = useReducer((n: number) => n + 1, 0)
  // o objeto da lupa guarda a referência de `mundo`: no 2D, o tamanho só é conhecido quando o canvas aparece
  if (!lupaRef.current) {
    if (dims === 2) mundo.current = [1.6, 1, 1]
    lupaRef.current = criarLupa(dims, mundo.current)
  }
  const lupa = lupaRef.current

  useEffect(() => {
    const p = params.current, cv = canvas.current!
    if (dims === 2) mundo.current[0] = Math.max(0.55, Math.min(2.6, (cv.clientWidth - larguraDoPainel(cv.clientWidth)) / Math.max(1, cv.clientHeight)))
    const W = mundo.current
    let cancelado = false, raf = 0, antes = performance.now(), desde = antes, quadros = 0, passosDesde = 0, atrasos = 0, trocando = false, bando = { ordem: 0, giro: 0 }
    const pesou = criarGuarda()

    const quadro = (agora: number) => {
      raf = requestAnimationFrame(quadro)
      const m = motor.current!
      if (trocando) return void (antes = agora)
      const { passos, fracao } = ritmo.current.quadro(agora - antes, p.velocidade, p.paused)
      antes = agora
      p.atraso = (1 - fracao) * FISICA.DT // câmera lenta: mostra a posição entre dois passos
      p.daltonico = acesso.cores
      p.sel = lupa.id
      const foco = lupa.ativa ? lupa.foco(p) : null
      if (foco && m.cam.seguindo) m.cam.seguir(foco.pos)
      if (m.frame(p, passos, foco)) {
        quadros++
        if (p.mortos.size < p.count) p.passos += passos // sem bando, o placar da caça para
        if (lupa.ativa && p.mortos.has(lupa.id)) { m.cam.seguir(null); lupa.escolher(sortearVivo(p)); atualizar() }
        passosDesde += passos
        ritmo.current.feito(passos, p.velocidade)
        lupa.pedir(m, p)
      }
      lupa.desenhar(m, p)
      // pesado por muito tempo: segue com menos, sem reiniciar
      if (passos && p.auto && !lupa.ativa && p.count > MIN_AUTO && pesou(m.ms)) {
        trocando = true
        p.count = capacidade.current = Math.max(MIN_AUTO, Math.round(p.count * 0.75))
        if (!decorativo) salvarCap(chaveCap(dims, m.gpu), p.count)
        m.reduzir(p.count).then((mortos) => { if (mortos) p.mortos = mortos; novoTeste(p, true); trocando = false; atualizar() })
      }
      if (agora - desde >= 500) {
        const real = (passosDesde * PASSO_MS) / (agora - desde)
        atrasos = !p.paused && real < 0.88 * p.velocidade ? atrasos + 1 : 0
        if (m.amostra.n) bando = medir(m.amostra.pos, m.amostra.vel, m.amostra.n) // a amostra chega depois; o FPS não espera por ela
        medidor.current?.({ ...bando, fps: Math.round((quadros * 1000) / (agora - desde)), atrasada: atrasos > 2 ? real : 0 })
        quadros = passosDesde = 0
        desde = agora
      }
    }

    // o motor não abriu, ou a placa parou de responder
    const falhar = (motivo: unknown) => {
      if (cancelado) return
      console.error(motivo)
      cancelado = true
      cancelAnimationFrame(raf)
      cv.style.visibility = 'hidden'
      setEstado('erro')
    }
    iniciarGpu().then(async (device) => {
      if (cancelado) return device?.destroy()
      device?.lost.then(falhar)
      // o canvas só aceita um tipo de contexto: o motor é escolhido uma vez. O de reserva só é baixado se precisar.
      const m = (device ? createGpuMotor(device, cv, dims, W) : (await import('./motorCpu.js')).createCpuMotor(cv, dims, W)) as unknown as Motor
      if (cancelado) return m.dispose()
      const max = m.gpu ? MAX_GPU : MAX_CPU
      if (decorativo) { p.count = m.gpu ? NO_INICIO[dims] : 1500; m.cam.decorar() }
      else {
        const chave = chaveCap(dims, m.gpu), teste = { ...p, ...PADRAO, tamanho: 1, predadores: [], ponteiro: null, denso: true }
        cv.style.visibility = 'hidden'
        capacidade.current = lerCap(chave) || await medirCapacidade(async (n: number, novo: boolean) => {
          teste.count = n
          if (novo) m.reset(teste)
          // na placa, 4 quadros por vez: um a um, a espera pela tela entraria na conta
          const t0 = performance.now(), lote = m.gpu && !novo ? 4 : 1
          for (let k = 0; k < lote; k++) m.frame(teste, 1, null, true)
          await m.esperar()
          return m.gpu ? (performance.now() - t0) / lote : m.ms
        }, m.gpu ? 1_500 : 300, dims, max)
        if (cancelado) return m.dispose() // sem canvas na tela a medida sai alta demais: não guarda
        cv.style.visibility = ''
        salvarCap(chave, capacidade.current)
        p.count = Math.min(max, p.count || Math.min(MAX_AUTO[dims], capacidade.current))
      }
      if (cancelado) return m.dispose()
      motor.current = m
      ajustarPredadores(p.predadores, p.nPred, dims, W)
      zerarCaca(p)
      m.reset(p, 1 + Math.floor(Math.random() * 1e6))
      if (import.meta.env.DEV) Object.assign(window, { __sim: { motor: m, params: p, lupa, W, dims } })
      setEstado(m.gpu ? 'gpu' : 'cpu')
      antes = performance.now()
      raf = requestAnimationFrame(quadro)
    }).catch(falhar)

    // ---- ponteiro: 2D sempre; 3D com Shift ou com o modo Tocar. Esquerdo atrai, direito assusta.
    let ativo = -1, sinal = 1, clique: { id: number; x: number; y: number } | null = null
    const raioPonteiro = () => (dims === 3 ? 0.3 : 0.2) / Math.sqrt(dims === 2 ? motor.current!.cam.zoom : 1)
    const mover = (x: number, y: number, oculto = false) => { p.ponteiro = { pos: motor.current!.cam.paraMundo(x, y) as Vetor, sinal, raio: raioPonteiro(), oculto } }
    const soltar = () => { ativo = -1; p.ponteiro = null; motor.current?.cam.travar(false) }
    const escolher = async (x: number, y: number) => {
      const m = motor.current!, { pos } = await m.ler()
      if (m !== motor.current || !lupa.ativa) return
      const id = m.cam.escolher(x, y, pos, medidas(p, p.count, dims, W).corpo * 0.8)
      if (id >= 0) { lupa.escolher(id); atualizar() }
    }
    // dois dedos aproximam no 2D e no modo Tocar (no 3D com Girar, o OrbitControls já faz)
    const dedos = new Map<number, [number, number]>()
    const abertura = () => { const [a, b] = [...dedos.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]) }
    const descer = (e: PointerEvent) => {
      if (!motor.current || decorativo) return
      if ((dims === 2 || (p.tocar && !lupa.ativa)) && e.pointerType === 'touch') {
        dedos.set(e.pointerId, [e.clientX, e.clientY])
        if (dedos.size === 2) { clique = null; soltar(); return motor.current.cam.travar(true) }
      }
      if (lupa.ativa && !e.shiftKey) { if (e.button === 0) clique = { id: e.pointerId, x: e.clientX, y: e.clientY }; return }
      if (ativo !== -1 || (dims === 3 && !e.shiftKey && !p.tocar)) return
      ativo = e.pointerId
      sinal = (e.button === 2 ? -1 : 1) * (p.inverte ? -1 : 1)
      cv.setPointerCapture(e.pointerId)
      motor.current.cam.travar(true)
      mover(e.clientX, e.clientY)
    }
    const arrastar = (e: PointerEvent) => {
      if (!motor.current) return
      if (dedos.has(e.pointerId)) {
        const antes = dedos.size === 2 ? abertura() : 0
        dedos.set(e.pointerId, [e.clientX, e.clientY])
        if (antes) { const [a, b] = [...dedos.values()]; return motor.current.cam.aproximar(antes / Math.max(1, abertura()), (a[0] + b[0]) / 2, (a[1] + b[1]) / 2) }
      }
      if (decorativo) { sinal = -1; mover(e.clientX, e.clientY, true) } else if (e.pointerId === ativo) mover(e.clientX, e.clientY)
    }
    const subir = (e: PointerEvent) => {
      if (dedos.delete(e.pointerId) && !dedos.size) motor.current?.cam.travar(false)
      if (e.pointerId === clique?.id) {
        if (e.type !== 'pointercancel' && Math.hypot(e.clientX - clique.x, e.clientY - clique.y) < 6) escolher(e.clientX, e.clientY)
        clique = null
      }
      if (e.pointerId === ativo) soltar()
    }
    const sair = () => { if (decorativo) p.ponteiro = null }
    const rolar = (e: WheelEvent) => {
      if (dims !== 2 || decorativo || !motor.current) return
      e.preventDefault()
      motor.current.cam.aproximar(Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * 0.004), e.clientX, e.clientY)
    }
    const semMenu = (e: Event) => e.preventDefault()

    // ---- teclado, com o foco na cena: setas movem a mira; Enter atrai (Shift+Enter assusta) ou escolhe na lupa.
    const TECLADO = -2, alvo = { x: -1, y: 0 }
    const apontar = (dx: number, dy: number) => {
      alvo.x = Math.max(0, Math.min(cv.clientWidth, alvo.x + dx))
      alvo.y = Math.max(0, Math.min(cv.clientHeight, alvo.y + dy))
      if (mira?.current) mira.current.style.transform = `translate(${alvo.x}px, ${alvo.y}px)`
      if (ativo === TECLADO) mover(alvo.x, alvo.y)
    }
    const focar = () => (alvo.x >= 0 ? apontar(0, 0) : apontar((motor.current?.cam.livre ?? cv.clientWidth) / 2 + 1, cv.clientHeight / 2))
    const pararTeclado = () => { if (ativo === TECLADO) { soltar(); aoTocar.current(0) } }
    const teclar = (e: KeyboardEvent) => {
      const m = motor.current
      if (!m || decorativo || e.ctrlKey || e.metaKey || e.altKey) return
      const seta = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]
      const zoom = { '+': 0.88, '=': 0.88, '-': 1.14, '−': 1.14 }[e.key]
      if (seta) {
        e.preventDefault()
        if (dims === 3 && e.shiftKey) { m.cam.travar(true); m.cam.travar(false); return } // o OrbitControls gira; o giro automático para
        e.stopImmediatePropagation()
        const k = e.shiftKey ? 4 : 20
        apontar(seta[0] * k, seta[1] * k)
      } else if (e.key === 'Enter') {
        e.preventDefault()
        if (e.repeat) return
        if (lupa.ativa) return void escolher(alvo.x, alvo.y)
        const novo = (e.shiftKey ? -1 : 1) * (p.inverte ? -1 : 1)
        if (ativo === TECLADO && sinal === novo) return pararTeclado()
        if (ativo >= 0) return
        ativo = TECLADO; sinal = novo
        mover(alvo.x, alvo.y)
        aoTocar.current(sinal)
      } else if (e.key === 'Escape' && ativo === TECLADO) { e.stopPropagation(); pararTeclado() } else if (zoom) m.cam.aproximar(zoom)
    }
    // clicar na cena não tira as setas dos atalhos
    const semFoco = (e: MouseEvent) => { if (decorativo) return; e.preventDefault(); if (document.activeElement !== cv) (document.activeElement as HTMLElement | null)?.blur() }

    const eventos: [string, EventListener, AddEventListenerOptions?][] = [
      ['mousedown', semFoco as EventListener], ['focus', focar], ['blur', pararTeclado], ['keydown', teclar as EventListener],
      ['pointerdown', descer as EventListener, { capture: true }], // antes do OrbitControls, que então vê a câmera travada
      ['pointermove', arrastar as EventListener], ['pointerup', subir as EventListener], ['pointercancel', subir as EventListener],
      ['pointerleave', sair], ['wheel', rolar as EventListener, { passive: false }], ['contextmenu', semMenu],
    ]
    for (const [nome, f, o] of eventos) cv.addEventListener(nome, f, o)
    return () => {
      cancelado = true
      cancelAnimationFrame(raf)
      for (const [nome, f, o] of eventos) cv.removeEventListener(nome, f, o)
      motor.current?.dispose()
      motor.current = null
    }
  }, [canvas, dims, lupa, mira, decorativo])

  const p = params.current
  const reiniciar = () => {
    zerarCaca(p)
    p.inicioTeste.capturas = 0
    motor.current?.reset(p, 1 + Math.floor(Math.random() * 1e6))
    motor.current?.cam.seguir(null)
    lupa.escolher(lupa.ativa ? sortearVivo(p) : -1)
  }
  const acoes = {
    reset() { novoTeste(p); reiniciar(); atualizar() },
    definir<K extends keyof Params>(k: K, v: Params[K]) {
      if (k in PADRAO || k === 'count' || k === 'animal' || k === 'tamanho') novoTeste(p, !(k in PADRAO) || k === 'nPred')
      p[k] = v
      if (k in PADRAO && k !== 'nPred') p.formacao = null
      if (k === 'nPred') { p.manter = p.nPred > 0; if (p.predSel >= p.nPred) p.predSel = -1; ajustarPredadores(p.predadores, p.nPred, dims, mundo.current) }
      if (k === 'count') { p.auto = false; reiniciar() }
      atualizar()
    },
    // muda uma regra do predador escolhido, ou de todos
    definirCaca<K extends keyof Caca>(k: K, v: Caca[K]) {
      novoTeste(p, true)
      p.manter = true
      p.caca = p.caca.map((c, i) => (p.predSel < 0 || p.predSel === i ? { ...c, [k]: v } : c))
      atualizar()
    },
    formacao(nome: NomeFormacao) {
      const antes = p.roda, { nPred } = p
      novoTeste(p, !p.manter && FORMACOES[nome].nPred !== nPred)
      Object.assign(p, FORMACOES[nome], { formacao: nome })
      if (p.manter) p.nPred = nPred
      if (p.predSel >= p.nPred) p.predSel = -1
      ajustarPredadores(p.predadores, p.nPred, dims, mundo.current)
      if (p.roda || antes) reiniciar() // a roda começa girando; as outras surgem do bando que já está na tela
      atualizar()
    },
    sortear() {
      novoTeste(p)
      const s = (k: keyof typeof LIMITES, lo = 0, hi = 1) => { const [a, b, passo] = LIMITES[k]; return Math.round((a + (lo + Math.random() * (hi - lo)) * (b - a)) / passo) * passo }
      Object.assign(p, { separacao: s('separacao', 0.15, 0.6), alinhamento: s('alinhamento', 0, 0.8), coesao: s('coesao', 0, 0.8), raio: s('raio', 0.15, 0.7), angulo: s('angulo', 0.1), ruido: s('ruido', 0, 0.4), abrigo: s('abrigo', 0, 0.4), volta: Math.random() < 0.5, roda: false, formacao: null })
      atualizar()
    },
    automatico(sim: boolean) {
      p.auto = sim
      const n = Number.isFinite(capacidade.current) ? Math.min(capacidade.current, MAX_AUTO[dims]) : 0 // 0: ainda medindo
      if (sim && n !== p.count) { novoTeste(p, true); p.count = n; reiniciar() }
      atualizar()
    },
    alternarPausa() { p.paused = !p.paused; atualizar() },
    passo() {
      p.paused = true
      ritmo.current.completar()
      const m = motor.current
      if (m) {
        m.frame(p, 1, null, true)
        p.passos++
      }
      atualizar()
    },
    ampliar(sim: boolean) {
      lupa.ativa = sim
      if (!sim) { lupa.escolher(-1); motor.current?.cam.seguir(null) } else if (lupa.id < 0) lupa.escolher(sortearVivo(p))
      atualizar()
    },
    outro() { motor.current?.cam.seguir(null); lupa.escolher(sortearVivo(p)); atualizar() },
    seguir(sim: boolean) {
      const f = lupa.foco(p)
      if (!sim) motor.current?.cam.reset()
      else if (f) motor.current?.cam.seguir(f.pos, f.R * 3.2)
      atualizar()
    },
    get seguindo() { return !!motor.current?.cam.seguindo },
    usarLupa: (cv: HTMLCanvasElement | null) => motor.current?.usarLupa(cv),
    resetarCamera() { motor.current?.cam.reset(); atualizar() },
    captura() {
      motor.current?.frame(p, 0, null, true) // desenha e lê na mesma tarefa
      canvas.current?.toBlob((b) => {
        if (!b) return
        const a = document.createElement('a')
        a.href = URL.createObjectURL(b)
        a.download = `boids-${p.animal}-${dims}d.png`
        a.click()
        URL.revokeObjectURL(a.href)
      })
    },
    // no automático o link não leva a quantidade: cada aparelho escolhe a sua
    link(d: Dims = dims) {
      const q = new URLSearchParams(encode(p))
      if (p.auto) q.delete('n')
      return `#/sim?d=${d}&${q}`
    },
    async compartilhar() {
      history.replaceState(null, '', acoes.link())
      try { await navigator.clipboard.writeText(location.href); return true } catch { return false }
    },
  }
  return { params: p, acoes, estado, capacidade: capacidade.current, lupa, aoTocar }
}
