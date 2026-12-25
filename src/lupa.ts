import { coresForcas } from './acesso'
import { FISICA, forcasDe, medidas, quemVe } from './boids.js'
import type { Motor, Params } from './useSimulador'

// Modo Lupa: escolhe um boid, pede ao motor quem está ao alcance dele e refaz a conta das regras na CPU, com a mesma
// função que move os boids. O animal ampliado é desenhado pelo motor; aqui ficam só as marcas e setas por cima.
export type Vetor = [number, number, number]
type Forcas = Record<'sep' | 'ali' | 'coe' | 'fuga' | 'mouse' | 'lugar' | 'total', number[]> & { n: number; panico: number }
type Analise = { P: Float32Array; V: Float32Array; f: Forcas; ve: number[]; R: number; g: number; passo: number }
export type Leitura = { vizinhas: number; velocidade: number; dominante: 'sozinho' | 'sep' | 'ali' | 'coe' | 'medo' | 'lugar' | 'calmo'; partes: Record<'sep' | 'ali' | 'coe' | 'medo' | 'lugar', number>; id: number }
const PADRAO = { regras: true, total: true, vizinhas: true, visao: true, mapa: true }
export type Camada = keyof typeof PADRAO

const CHAVE = 'boids.lupa'
function salvas() {
  const c = { ...PADRAO }
  try {
    const v = JSON.parse(localStorage.getItem(CHAVE) ?? '{}')
    for (const k in c) if (typeof v?.[k] === 'boolean') c[k as Camada] = v[k]
  } catch { /* padrão */ }
  return c
}
const modulo = (v: number[]) => Math.hypot(v[0], v[1], v[2])

export function criarLupa(dims: 2 | 3, W: number[]) {
  let analise: Analise | null = null, pendente = false, versao = 0, lidoEm = 0
  const lupa = {
    ativa: false,
    id: -1,
    camadas: salvas(),
    mapa: null as HTMLCanvasElement | null, // setas sobre a cena
    marcas: null as HTMLCanvasElement | null, // setas sobre o quadro ampliado
    aoLer: null as ((l: Leitura | null) => void) | null,
    escolher(id: number) { lupa.id = id; analise = null; versao++; lidoEm = 0; if (id < 0) lupa.aoLer?.(null) },
    alternar(k: Camada) {
      lupa.camadas[k] = !lupa.camadas[k]
      try { localStorage.setItem(CHAVE, JSON.stringify(lupa.camadas)) } catch { /* vale até recarregar */ }
    },
    // onde o boid está agora: a captura chega um ou dois passos depois, então soma o que ele andou
    foco(p: Params): { pos: Vetor; R: number } | null {
      if (!analise) return null
      const t = (p.passos - analise.passo) * FISICA.DT - p.atraso
      return { pos: [0, 1, 2].map((d) => analise!.P[d] + analise!.V[d] * t) as Vetor, R: analise.R }
    },
    pedir(motor: Motor, p: Params) {
      if (!lupa.ativa || lupa.id < 0 || pendente) return
      const v = versao, passo = p.passos
      pendente = true
      motor.capturar(p, lupa.id).then((c) => {
        pendente = false
        if (!c || v !== versao) return
        const m = medidas(p, p.count, dims, W)
        analise = { ...c, f: forcasDe(c.P, c.V, 0, p, m, dims, W), ve: quemVe(c.P, c.V, 0, p, m, dims, W), R: m.R, g: m.v0 * FISICA.K, passo }
        if (performance.now() - lidoEm < 220) return
        lidoEm = performance.now()
        lupa.aoLer?.(ler(analise, m.v0))
      }, () => { pendente = false })
    },
    desenhar(motor: Motor, p: Params) {
      const cam = motor.cam, foco = lupa.ativa ? lupa.foco(p) : null
      if (lupa.mapa) {
        const { ctx, w, h } = preparar(lupa.mapa)
        if (p.ponteiro && !p.ponteiro.oculto) {
          const o = cam.paraTela(p.ponteiro.pos), r = p.ponteiro.raio * cam.escala(p.ponteiro.pos), c = coresForcas()
          if (o) {
            ctx.strokeStyle = p.ponteiro.sinal > 0 ? c.coe : c.sep
            ctx.lineWidth = 2
            ctx.setLineDash(p.ponteiro.sinal > 0 ? [] : [8, 6])
            ctx.beginPath(); ctx.arc(o[0], o[1], r, 0, 6.2832); ctx.stroke()
            ctx.setLineDash([])
          }
        }
        if (foco && analise) {
          const o = cam.paraTela(foco.pos), R = foco.R * cam.escala(foco.pos)
          if (o) {
            ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 2
            ctx.beginPath(); ctx.arc(o[0], o[1], Math.max(10, Math.min(R * 0.42, 60)), 0, 6.2832); ctx.stroke()
          }
          if (lupa.camadas.mapa) marcar(ctx, analise, foco, (q) => cam.paraTela(q, cam.camera, w, h), Math.max(46, Math.min(130, R)), 2)
        }
      }
      if (lupa.marcas) {
        const { ctx, w, h } = preparar(lupa.marcas)
        if (foco && analise && w) marcar(ctx, analise, foco, (q) => cam.paraTela(q, cam.lupa, w, h), Math.min(w, h) * 0.36, 3)
      }
    },
  }

  function preparar(cv: HTMLCanvasElement) {
    const d = Math.min(devicePixelRatio || 1, 2), w = cv.clientWidth, h = cv.clientHeight
    if (cv.width !== Math.round(w * d) || cv.height !== Math.round(h * d)) { cv.width = Math.round(w * d); cv.height = Math.round(h * d) }
    const ctx = cv.getContext('2d')!
    ctx.setTransform(d, 0, 0, d, 0, 0)
    ctx.clearRect(0, 0, w, h)
    return { ctx, w, h }
  }

  // campo de visão, linhas até as vizinhas e as setas das regras
  function marcar(ctx: CanvasRenderingContext2D, a: Analise, foco: { pos: Vetor; R: number }, tela: (p: number[]) => number[] | null, comp: number, grossa: number) {
    const o = tela(foco.pos)
    if (!o) return
    const { P, V, f, ve, R, g } = a, vm = modulo([V[0], V[1], V[2]]) || 1, frente = [V[0] / vm, V[1] / vm, V[2] / vm], h = Math.hypot(frente[0], frente[2]) || 1
    const lado = dims === 3 ? [-frente[2] / h, 0, frente[0] / h] : [frente[1], -frente[0], 0]
    const soma = (v: ArrayLike<number>, k: number) => [0, 1, 2].map((d) => foco.pos[d] + v[d] * k)
    if (lupa.camadas.visao) {
      const meio = (ultimo.angulo * Math.PI) / 360
      ctx.beginPath()
      if (meio < 3.13) ctx.moveTo(o[0], o[1])
      for (let k = 0; k <= 40; k++) {
        const t = -meio + (k / 40) * 2 * meio, q = tela([0, 1, 2].map((d) => foco.pos[d] + (frente[d] * Math.cos(t) + lado[d] * Math.sin(t)) * R))
        if (q) ctx.lineTo(q[0], q[1])
      }
      ctx.closePath()
      ctx.fillStyle = 'rgba(255,255,255,.07)'; ctx.fill()
      ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.lineWidth = 1; ctx.stroke()
    }
    if (lupa.camadas.vizinhas) {
      ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 1
      ctx.globalAlpha = Math.max(0.12, Math.min(0.55, 5 / (ve.length + 1)))
      for (const i of ve) {
        const d = [0, 1, 2].map((k) => { const x = P[i * 4 + k] - P[k]; return Math.abs(x) > W[k] / 2 ? x - Math.sign(x) * W[k] : x }), q = tela(soma(d, 1))
        if (q) { ctx.beginPath(); ctx.moveTo(o[0], o[1]); ctx.lineTo(q[0], q[1]); ctx.stroke() }
      }
      ctx.globalAlpha = 1
    }
    // direção na tela × força (com limite: uma fuga não pode sair do quadro)
    const folga = grossa * 5 // as setas saem da beira do animal, sem cobri-lo
    const seta = (v: number[], cor: string, k: number) => {
      const m = modulo(v)
      if (m < g * 0.02) return
      const q = tela(soma(v, (R * 0.5) / m))
      if (!q) return
      const L = comp * Math.min(1, Math.sqrt(m / (g * 2))) , dx = q[0] - o[0], dy = q[1] - o[1], n = Math.hypot(dx, dy), px = Math.min(1, n / (comp * 0.3)) * L
      if (px < 5 || !n) return
      const ux = dx / n, uy = dy / n, x0 = o[0] + ux * folga, y0 = o[1] + uy * folga, xf = x0 + ux * px, yf = y0 + uy * px, b = Math.min(px * 0.6, 5 + k * 2.4)
      for (const [c, extra] of [['rgba(4,10,20,.75)', 2.5], [cor, 0]] as const) { // contorno escuro: legível sobre qualquer céu
        ctx.strokeStyle = ctx.fillStyle = c
        ctx.lineWidth = k + extra
        ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(xf - ux * b * 0.8, yf - uy * b * 0.8); ctx.stroke()
        const e = extra * 0.8
        ctx.beginPath(); ctx.moveTo(xf + ux * e, yf + uy * e)
        ctx.lineTo(xf - ux * b - uy * (b * 0.5 + e), yf - uy * b + ux * (b * 0.5 + e))
        ctx.lineTo(xf - ux * b + uy * (b * 0.5 + e), yf - uy * b - ux * (b * 0.5 + e)); ctx.fill()
      }
    }
    const c = coresForcas()
    if (lupa.camadas.total) seta(f.total, c.total, grossa * 1.7)
    if (lupa.camadas.regras) {
      seta(f.sep, c.sep, grossa); seta(f.ali, c.ali, grossa); seta(f.coe, c.coe, grossa)
      seta(f.fuga.map((x, d) => x + f.mouse[d]), c.medo, grossa); seta(f.lugar, c.lugar, grossa * 0.7)
    }
  }
  const ultimo = { angulo: 270 }

  function ler(a: Analise, v0: number): Leitura {
    const { f, g, ve } = a
    const v3 = { sep: f.sep, ali: f.ali, coe: f.coe, medo: f.fuga.map((x, d) => x + f.mouse[d]), lugar: f.lugar }
    const partes = Object.fromEntries(Object.entries(v3).map(([k, v]) => [k, modulo(v) / g])) as Leitura['partes']
    // quem manda é quem mais empurra na direção do resultado: separação e coesão costumam se anular
    const t = modulo(f.total) || 1, puxa = (v: number[]) => (v[0] * f.total[0] + v[1] * f.total[1] + v[2] * f.total[2]) / t
    const k = Object.entries(v3).sort((x, y) => puxa(y[1]) - puxa(x[1]))[0][0], v = modulo(f.total) / g
    return { partes, vizinhas: ve.length, id: lupa.id, velocidade: modulo([a.V[0], a.V[1], a.V[2]]) / v0, dominante: v < 0.12 ? (ve.length ? 'calmo' : 'sozinho') : (k as keyof typeof partes) }
  }
  return Object.assign(lupa, { ultimo })
}
export type Lupa = ReturnType<typeof criarLupa>
