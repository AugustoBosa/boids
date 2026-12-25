import { acesso, coresForcas } from './acesso'
import { onde } from './predadores.js'
import type { Motor, Params } from './useSimulador'

// Marcas da caça sobre a cena: número de cada predador, para onde vai o escolhido no painel e o sinal de cada captura.
const DURA = 1.4 // segundos na tela
const ESCURO = 'rgba(4,10,20,.8)'

// anel que se abre, raios, ✕ e "−1": forma e texto, além da cor. Com Menos movimento, só aparece e some.
export function marcarCaptura(ctx: CanvasRenderingContext2D, x: number, y: number, idade: number, cor: string) {
  const t = idade / DURA, k = acesso.movimento ? 0.5 : 1 - (1 - t) ** 3, r = 11 + 22 * k
  ctx.globalAlpha = 1 - t * t
  for (const [c, g] of [[ESCURO, 5], [cor, 2.5]] as const) {
    ctx.strokeStyle = c; ctx.lineWidth = g
    ctx.beginPath(); ctx.arc(x, y, r, 0, 6.2832)
    for (let i = 0; i < 8; i++) { const a = i * 0.7854, u = Math.cos(a), v = Math.sin(a); ctx.moveTo(x + u * (r + 4), y + v * (r + 4)); ctx.lineTo(x + u * (r + 10), y + v * (r + 10)) }
    ctx.moveTo(x - 5, y - 5); ctx.lineTo(x + 5, y + 5); ctx.moveTo(x + 5, y - 5); ctx.lineTo(x - 5, y + 5)
    ctx.stroke()
  }
  texto(ctx, '−1', x, y - r - 20, 16, '#FFFFFF')
  ctx.globalAlpha = 1
}
function texto(ctx: CanvasRenderingContext2D, s: string, x: number, y: number, px: number, cor: string) {
  ctx.font = `700 ${px}px 'Inter Variable', Inter, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round'
  ctx.strokeStyle = ESCURO; ctx.lineWidth = 4; ctx.strokeText(s, x, y)
  ctx.fillStyle = cor; ctx.fillText(s, x, y)
}

// envelhece as marcas e tira as vencidas; em pausa elas ficam
export function envelhecer(p: Pick<Params, 'eventos'>, dt: number) {
  for (const e of p.eventos) e.idade += dt
  while (p.eventos[0]?.idade >= DURA) p.eventos.shift()
}

export function desenharCaca(ctx: CanvasRenderingContext2D, motor: Motor, p: Params) {
  const cam = motor.cam, c = coresForcas()
  p.predadores.forEach((o, k) => {
    const q = cam.paraTela(o.pos)
    if (!q) return
    if (p.predSel === k) {
      ctx.strokeStyle = c.medo; ctx.lineWidth = 2
      ctx.setLineDash([3, 7]); ctx.beginPath(); ctx.arc(q[0], q[1], p.caca[k].visao * cam.escala(o.pos), 0, 6.2832); ctx.stroke(); ctx.setLineDash([])
      const presa = o.presa === null ? null : onde(motor.amostra, o.presa), a = presa && Math.hypot(...presa.map((x: number, d: number) => x - o.pos[d])) < p.caca[k].visao * 1.5 ? cam.paraTela(presa) : null
      if (a) {
        ctx.beginPath(); ctx.moveTo(q[0], q[1]); ctx.lineTo(a[0], a[1]); ctx.stroke()
        ctx.beginPath(); ctx.arc(a[0], a[1], 9, 0, 6.2832); ctx.stroke()
      }
    }
    texto(ctx, String(k + 1), q[0], q[1] - 24, p.predSel === k ? 17 : 13, o.presa === null ? '#A7B4C2' : c.medo)
  })
  for (const e of p.eventos) { const q = cam.paraTela(e.pos); if (q) marcarCaptura(ctx, q[0], q[1], e.idade, c.medo) }
}
