// Opções de acessibilidade, iguais em todas as telas. Sem escolha salva, contraste e movimento seguem o sistema.
// Cada uma ligada vira data-<nome> no <html>, para o CSS e para os motores.
const CHAVE = 'boids.acesso'
const SISTEMA = { cores: '', contraste: '(prefers-contrast: more)', movimento: '(prefers-reduced-motion: reduce)' }
export type Opcao = keyof typeof SISTEMA
export const OPCOES = Object.keys(SISTEMA) as Opcao[]

let salvas: Partial<Record<Opcao, boolean>> = {}
try {
  const v = JSON.parse(localStorage.getItem(CHAVE) ?? '{}')
  for (const k of OPCOES) if (typeof v?.[k] === 'boolean') salvas[k] = v[k]
} catch { /* sem storage: segue o sistema */ }

export let acesso = {} as Record<Opcao, boolean>
const ouvintes = new Set<() => void>()
function aplicar() {
  acesso = Object.fromEntries(OPCOES.map((k) => [k, salvas[k] ?? (SISTEMA[k] ? matchMedia(SISTEMA[k]).matches : false)])) as typeof acesso
  for (const k of OPCOES) document.documentElement.toggleAttribute(`data-${k}`, acesso[k])
}
aplicar()

export function definirAcesso(k: Opcao, v: boolean) {
  salvas = { ...salvas, [k]: v }
  try { localStorage.setItem(CHAVE, JSON.stringify(salvas)) } catch { /* vale até recarregar */ }
  aplicar()
  ouvintes.forEach((f) => f())
}
export const ouvirAcesso = (f: () => void) => {
  ouvintes.add(f)
  return () => void ouvintes.delete(f)
}

export const coresForcas = () => acesso.cores
  ? { sep: '#FF9F1C', ali: '#5AA9FF', coe: '#FFF3A3', medo: '#D782FF', lugar: '#A7B4C2', total: '#FFFFFF' }
  : { sep: '#FF7A8F', ali: '#62C6FF', coe: '#7FE39A', medo: '#C9A2FF', lugar: '#A7B4C2', total: '#FFFFFF' }
