import { useEffect, useRef } from 'react'
import { ANIMAIS, malha } from '../animais.js'
import { menosMovimento } from '../movimento.js'
import type { NomeAnimal } from '../useSimulador'

// O modelo 3D do animal num canvas 2D: ordena os triângulos do fundo para a frente e pinta. Leve o bastante para vários na
// tela, sem gastar um contexto WebGL em cada um. `gira`: roda devagar e bate as asas.
type Props = { animal: NomeAnimal; predador?: boolean; gira?: boolean; className?: string; label?: string }

export function Modelo({ animal, predador, gira, className = '', label }: Props) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const cv = ref.current!, a = predador ? ANIMAIS[animal].predador : ANIMAIS[animal], { v, i } = malha(a.modelo, 0), n = v.length / 10
    const cor = (a as { cor?: number[] }).cor, X = new Float32Array(n * 3), tri = Array.from({ length: i.length / 3 }, (_, k) => k), fundo = new Float32Array(tri.length)
    let raf = 0, visivel = true
    const pintar = (t: number) => {
      const d = Math.min(devicePixelRatio || 1, 2), w = cv.clientWidth, h = cv.clientHeight
      if (!w) return
      if (cv.width !== Math.round(w * d) || cv.height !== Math.round(h * d)) { cv.width = Math.round(w * d); cv.height = Math.round(h * d) }
      const ctx = cv.getContext('2d')!, ang = gira ? t * 0.5 - 0.6 : -0.62, inc = 0.5, [cy, sy, cx, sx] = [Math.cos(ang), Math.sin(ang), Math.cos(inc), Math.sin(inc)]
      ctx.setTransform(d, 0, 0, d, 0, 0)
      ctx.clearRect(0, 0, w, h)
      const larga = a.anim[1] > 0, k = Math.min(w, h * 1.5) * (a.modelo === 'dardo' ? 0.7 : larga ? (a.modelo === 'abelha' ? 0.68 : 0.52) : 0.86), bate = gira ? Math.sin(t * Math.min(a.anim[2], 9)) * a.anim[1] * 0.6 : 0.14
      for (let q = 0; q < n; q++) {
        let x = v[q * 10], y = v[q * 10 + 1], z = v[q * 10 + 2]
        if (v[q * 10 + 3]) { const r = Math.abs(z); y += r * Math.sin(bate); z = Math.sign(z) * r * Math.cos(bate) } else if (gira) z += a.anim[0] * Math.sin(t * 5 + x * a.anim[3]) * (0.08 + (0.5 - x) ** 2)
        const x1 = x * cy + z * sy, z1 = -x * sy + z * cy
        X[q * 3] = x1; X[q * 3 + 1] = y * cx - z1 * sx; X[q * 3 + 2] = y * sx + z1 * cx
      }
      for (let q = 0; q < tri.length; q++) fundo[q] = X[i[q * 3] * 3 + 2] + X[i[q * 3 + 1] * 3 + 2] + X[i[q * 3 + 2] * 3 + 2]
      tri.sort((p, q) => fundo[p] - fundo[q])
      for (const q of tri) {
        const [A, B, C] = [i[q * 3] * 3, i[q * 3 + 1] * 3, i[q * 3 + 2] * 3]
        const ux = X[B] - X[A], uy = X[B + 1] - X[A + 1], uz = X[B + 2] - X[A + 2], wx = X[C] - X[A], wy = X[C + 1] - X[A + 1], wz = X[C + 2] - X[A + 2]
        let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx
        const m = (Math.hypot(nx, ny, nz) || 1) * (nz < 0 ? -1 : 1)
        nx /= m; ny /= m; nz /= m
        const L = 0.5 + 0.62 * Math.max(0, nx * -0.35 + ny * 0.72 + nz * 0.6), c = (A / 3) * 10 + 7
        const rgb = cor ? cor : [v[c], v[c + 1], v[c + 2]]
        ctx.fillStyle = ctx.strokeStyle = `rgb(${rgb.map((u) => Math.min(255, Math.round((u * L + 0.05) * 255))).join()})`
        ctx.lineWidth = 0.6
        ctx.beginPath()
        for (const P of [A, B, C]) ctx.lineTo(w / 2 + X[P] * k, h / 2 - X[P + 1] * k)
        ctx.closePath(); ctx.fill(); ctx.stroke()
      }
    }
    pintar(0)
    const tamanho = new ResizeObserver(() => pintar(0))
    tamanho.observe(cv)
    if (!gira || menosMovimento()) return () => tamanho.disconnect()
    const olho = new IntersectionObserver(([e]) => { visivel = e.isIntersecting })
    olho.observe(cv)
    const quadro = (t: number) => { raf = requestAnimationFrame(quadro); if (visivel) pintar(t / 1000) }
    raf = requestAnimationFrame(quadro)
    return () => { cancelAnimationFrame(raf); olho.disconnect(); tamanho.disconnect() }
  }, [animal, predador, gira])
  return <canvas ref={ref} className={`modelo ${className}`} {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })} />
}
