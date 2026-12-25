import { useEffect, useRef } from 'react'
import { ANIMAIS } from '../animais.js'
import { acesso, coresForcas } from '../acesso'
import { criarEstado, forcasDe, medidas, medir, passo, quemVe } from '../boids.js'
import { prepararCanvas } from '../tela'
import { criarRitmo } from '../velocidade.js'
import { PADRAO } from '../params.js'
import { marcarCaptura, envelhecer } from '../caca'
import { CACA, ajustarPredadores, moverPredadores, registrar, tamanhoPredador, zerarCaca } from '../predadores.js'
import type { Caca, NomeAnimal, Params } from '../useSimulador'

// Simulação pequena em 2D, na CPU e em canvas 2D: a mesma física do simulador, para o Guia e os cartões. Para fora da tela.
type Regras = Partial<Pick<Params, 'separacao' | 'alinhamento' | 'coesao' | 'raio' | 'angulo' | 'ruido' | 'abrigo' | 'volta' | 'roda'>>
type Props = {
  regras?: Regras; animal?: NomeAnimal; count?: number; tamanho?: number; velocidade?: number; pausado?: boolean; label?: string
  predador?: boolean // o cursor (ou um passeio automático) é um predador
  cacar?: Partial<Caca> // um predador de verdade, com estas regras
  marcar?: 'sep' | 'ali' | 'coe' | 'visao' | 'tudo' // destaca um boid e mostra a regra dele
  aoMedir?: (m: { ordem: number; giro: number; capturas: number }) => void
}
export const FUNDOS = ['linear-gradient(#2a7f8c, #06283f 70%)', 'linear-gradient(#2b3468, #b8606a 70%, #f39a5b)', 'linear-gradient(#0b1030, #433b6e)', 'linear-gradient(#4d93a8, #c9c98c)', 'linear-gradient(#17273d, #0a1320)']
const TINTA: Record<NomeAnimal, string> = { peixe: '#cfeaf2', estorninho: '#140f22', morcego: '#d9a78a', abelha: '#2c1a08', dardo: '#eaf1fb' }
const ASA: Partial<Record<NomeAnimal, string>> = { abelha: 'rgba(255,255,255,.75)' }

// silhuetas com 1 de comprimento, olhando para a direita
const corpo = new Path2D('M.5 0C.3-.13-.05-.14-.32-.03L-.5-.16-.43 0-.5.16-.32.03C-.05.14.3.13.5 0Z')
const ave = new Path2D('M.5 0C.35-.1.1-.1-.2-.05L-.5-.1V.1L-.2.05C.1.1.35.1.5 0Z')
const asas = new Path2D('M.2 0 .05-.8-.22-.45-.1 0-.22.45.05.8Z')
const seta = new Path2D('M.5 0-.5-.28-.32 0-.5.28Z')

export function MiniSim({ regras, animal = 'peixe', count = 160, tamanho = 1.5, velocidade = 1, pausado, label, predador, cacar, marcar, aoMedir }: Props) {
  const ref = useRef<HTMLCanvasElement>(null)
  const vivas = useRef({ regras, velocidade, pausado, aoMedir, animal, marcar, cacar })
  vivas.current = { regras, velocidade, pausado, aoMedir, animal, marcar, cacar }
  useEffect(() => {
    const cv = ref.current!, ritmo = criarRitmo()
    const W = [Math.max(0.4, Math.min(3.2, cv.clientWidth / Math.max(1, cv.clientHeight))), 1, 1]
    const caca = !!vivas.current.cacar
    const p = { ...PADRAO, tamanho, animal: vivas.current.animal, predadores: [] as Params['predadores'], caca: [{ ...CACA, ...cacar }], mortos: new Set<number>(), eventos: [] as Params['eventos'], capturas: 0, ponteiro: null as { pos: number[]; raio: number; sinal: number } | null, ...regras }
    let e = criarEstado(count, 2, W, count + 7, p.roda), raf = 0, antes = 0, visivel = false, t = 0, lido = 0, mao = false, roda = p.roda
    // depois de perder metade do bando, recomeça
    const comecar = () => {
      e = criarEstado(count, 2, W, count + 7, p.roda)
      Object.assign(e, { aoCapturar: (k: number, id: number, pos: number[]) => registrar(p, k, id, pos) })
      zerarCaca(p)
    }
    if (caca) { ajustarPredadores(p.predadores, 1, 2, W); comecar() }
    const avancar = (n: number) => {
      const m = medidas(p, count, 2, W)
      for (let q = 0; q < n; q++) {
        passo(e, p)
        if (caca) moverPredadores(p, { n: count, pos: e.pos, vel: e.vel, base: 0, passo: 0, lida: 0, visto: Infinity }, m, 2, W)
      }
      if (p.mortos.size > count / 2) comecar()
    }
    const desenhar = () => {
      const { animal, marcar } = vivas.current, { ctx, d, w, h } = prepararCanvas(cv), k = h
      const m = medidas(p, count, 2, W), L = m.corpo * k * ANIMAIS[animal].corpo, ox = (w - W[0] * k) / 2
      const c = coresForcas(), tela = (x: number, y: number) => [ox + x * k, h - y * k] as const
      let ve: number[] = []
      if (marcar) {
        ve = quemVe(e.pos, e.vel, 0, p, m, 2, W)
        const [x, y] = tela(e.pos[0], e.pos[1]), a = -Math.atan2(e.vel[1], e.vel[0]), meio = (p.angulo * Math.PI) / 360
        ctx.beginPath()
        if (meio < 3.13) ctx.moveTo(x, y)
        ctx.arc(x, y, m.R * k, a - meio, a + meio)
        ctx.closePath()
        ctx.fillStyle = 'rgba(255,255,255,.12)'; ctx.fill()
        ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = 1.5; ctx.stroke()
      }
      const vistos = new Set(ve), comAsa = ANIMAIS[animal].anim[1] > 0, forma = animal === 'dardo' ? seta : comAsa ? ave : corpo
      for (let i = 0; i < count; i++) {
        if (e.pos[i * 4 + 3] < 0) continue
        const [x, y] = tela(e.pos[i * 4], e.pos[i * 4 + 1]), vx = e.vel[i * 4], vy = e.vel[i * 4 + 1], v = Math.hypot(vx, vy) || 1, s = L * (marcar && i === 0 ? 1.5 : 1), co = (vx / v) * s, se = (-vy / v) * s
        ctx.globalAlpha = marcar && i && !vistos.has(i) ? 0.45 : 1
        ctx.setTransform(co * d, se * d, -se * d, co * d, x * d, y * d)
        ctx.fillStyle = marcar && i === 0 ? '#FFB85C' : TINTA[animal]
        if (comAsa) {
          const abre = 0.35 + 0.65 * Math.abs(Math.cos(e.pos[i * 4 + 3] * 5 + i))
          ctx.transform(1, 0, 0, abre, 0, 0)
          const f = ctx.fillStyle
          if (ASA[animal]) ctx.fillStyle = ASA[animal]
          ctx.fill(asas)
          ctx.fillStyle = f
          ctx.transform(1, 0, 0, 1 / abre, 0, 0)
        }
        ctx.fill(forma)
      }
      ctx.globalAlpha = 1
      for (const o of p.predadores) {
        const [x, y] = tela(o.pos[0], o.pos[1]), v = Math.hypot(o.vel[0], o.vel[1]) || 1, s = tamanhoPredador(p, m) * k, co = (o.vel[0] / v) * s, se = (-o.vel[1] / v) * s
        ctx.setTransform(co * d, se * d, -se * d, co * d, x * d, y * d)
        ctx.fillStyle = c.medo; ctx.fill(corpo)
      }
      ctx.setTransform(d, 0, 0, d, 0, 0)
      for (const v of p.eventos) marcarCaptura(ctx, ...tela(v.pos[0], v.pos[1]), v.idade, c.medo)
      if (p.ponteiro) {
        const [x, y] = tela(p.ponteiro.pos[0], p.ponteiro.pos[1])
        ctx.strokeStyle = c.medo; ctx.lineWidth = 2; ctx.setLineDash([6, 5])
        ctx.beginPath(); ctx.arc(x, y, p.ponteiro.raio * k, 0, 7); ctx.stroke(); ctx.setLineDash([])
        ctx.fillStyle = c.medo; ctx.beginPath(); ctx.arc(x, y, 6, 0, 7); ctx.fill()
      }
      if (marcar && marcar !== 'visao') {
        const f = forcasDe(e.pos, e.vel, 0, p, m, 2, W), [x, y] = tela(e.pos[0], e.pos[1])
        for (const q of marcar === 'tudo' ? (['sep', 'ali', 'coe'] as const) : [marcar]) {
          const [fx, fy] = f[q], M = Math.hypot(fx, fy), G = m.v0 * 4
          if (M < G * 0.03) continue
          const n = m.R * k * Math.min(1, Math.sqrt(M / G)), ux = fx / M, uy = -fy / M, x0 = x + ux * L * 0.7, y0 = y + uy * L * 0.7, X = x0 + ux * n, Y = y0 + uy * n, b = Math.min(10, n * 0.5)
          for (const [cor, g] of [['rgba(4,10,20,.7)', 7], [c[q], 4]] as const) {
            ctx.strokeStyle = ctx.fillStyle = cor; ctx.lineWidth = g; ctx.lineJoin = 'round'
            ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(X - ux * b, Y - uy * b); ctx.stroke()
            ctx.beginPath(); ctx.moveTo(X, Y); ctx.lineTo(X - ux * b - uy * b * 0.6, Y - uy * b + ux * b * 0.6); ctx.lineTo(X - ux * b + uy * b * 0.6, Y - uy * b - ux * b * 0.6); ctx.closePath(); ctx.fill()
            if (g === 7) { ctx.lineWidth = 3; ctx.stroke() }
          }
        }
      }
    }
    const quadro = (agora: number) => {
      raf = requestAnimationFrame(quadro)
      if (!visivel) return void (antes = agora)
      const v = vivas.current
      Object.assign(p, v.regras)
      Object.assign(p.caca[0], v.cacar)
      if (p.roda !== roda) { roda = p.roda; e = criarEstado(count, 2, W, count + 7, roda) }
      const { passos } = ritmo.quadro(agora - (antes || agora), v.velocidade, !!v.pausado)
      envelhecer(p, v.pausado ? 0 : Math.min(0.1, (agora - (antes || agora)) / 1000))
      antes = agora
      if (predador && !mao) {
        t += passos / 60
        p.ponteiro = { pos: [W[0] * (0.5 + 0.36 * Math.sin(t * 0.55)), 0.5 + 0.3 * Math.sin(t * 0.83), 0], raio: 0.22, sinal: -1 }
      }
      avancar(passos)
      ritmo.feito(passos, v.velocidade)
      desenhar()
      if (v.aoMedir && agora - lido > 250) { lido = agora; v.aoMedir({ ...medir(e.pos, e.vel, count), capturas: p.capturas }) }
    }
    const olho = new IntersectionObserver(([x]) => { visivel = x.isIntersecting })
    olho.observe(cv)
    // começa com o bando já formado: parado também mostra o efeito
    avancar(acesso.movimento ? 240 : 60)
    desenhar()
    raf = requestAnimationFrame(quadro)
    const mover = (x: PointerEvent) => { const r = cv.getBoundingClientRect(); mao = true; p.ponteiro = { pos: [(x.clientX - r.left - (r.width - W[0] * r.height) / 2) / r.height, 1 - (x.clientY - r.top) / r.height, 0], raio: 0.22, sinal: -1 } }
    const sair = () => { mao = false }
    if (predador) { cv.addEventListener('pointermove', mover); cv.addEventListener('pointerleave', sair) }
    return () => { cancelAnimationFrame(raf); olho.disconnect(); cv.removeEventListener('pointermove', mover); cv.removeEventListener('pointerleave', sair) }
    // as regras mudam na simulação viva; só a quantidade recria
  }, [count, tamanho, predador])
  return <canvas ref={ref} className="mini-sim" style={{ background: FUNDOS[ANIMAIS[animal].ambiente] }} {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })} />
}
