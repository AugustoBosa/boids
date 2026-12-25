// Ajusta um canvas 2D ao tamanho na página e à densidade da tela, e limpa. Medidas em pixels CSS.
export function prepararCanvas(cv: HTMLCanvasElement) {
  const d = Math.min(devicePixelRatio || 1, 2), w = cv.clientWidth, h = cv.clientHeight
  if (cv.width !== Math.round(w * d) || cv.height !== Math.round(h * d)) { cv.width = Math.round(w * d); cv.height = Math.round(h * d) }
  const ctx = cv.getContext('2d')!
  ctx.setTransform(d, 0, 0, d, 0, 0)
  ctx.clearRect(0, 0, w, h)
  return { ctx, d, w, h }
}
