import assert from 'node:assert/strict'
import { test } from 'node:test'
import { FISICA, criarEstado, forcasDe, medidas, medir, passo, quemVe } from './boids.js'
import { CACA, ajustarPredadores, moverPredadores, registrar, zerarCaca } from './predadores.js'
import { FORMACOES, LIMITES, PADRAO, cacaPadrao, decode, encode } from './params.js'
import { ANIMAIS, NOMES_ANIMAIS, malha } from './animais.js'
import { criarGuarda, estimar, medirCapacidade } from './capacidade.js'

const W = { 2: [1.6, 1, 1], 3: [1.6, 0.95, 1.6] }
const params = (x = {}) => ({ ...PADRAO, animal: 'peixe', caca: cacaPadrao(), mortos: new Set(), eventos: [], capturas: 0, ruido: 0, tamanho: 1, predadores: [], ponteiro: null, ...x })
const dois = (a, va, b, vb) => ({ pos: Float32Array.of(...a, 0, ...b, 0), vel: Float32Array.of(...va, 0, ...vb, 0) })
const forcas = (e, p, n = 400) => forcasDe(e.pos, e.vel, 0, p, medidas(p, n, 2, W[2]), 2, W[2])

test('as três regras apontam para o lado certo', () => {
  const v0 = medidas(params(), 400, 2, W[2]).v0
  const perto = dois([0.8, 0.5, 0], [v0, 0, 0], [0.81, 0.505, 0], [v0, 0, 0])
  assert.ok(forcas(perto, params()).sep[0] < 0 && forcas(perto, params()).sep[1] < 0, 'separação afasta')
  const lado = dois([0.8, 0.5, 0], [v0, 0, 0], [0.82, 0.57, 0], [0, v0, 0])
  assert.ok(forcas(lado, params()).coe[1] > 0, 'coesão aproxima')
  assert.ok(forcas(lado, params()).ali[1] > 0, 'alinhamento segue a direção da vizinha')
})

test('ponto cego: não reage a quem está atrás; com 360° reage', () => {
  const v0 = medidas(params(), 400, 2, W[2]).v0, e = dois([0.8, 0.5, 0], [v0, 0, 0], [0.75, 0.5, 0], [v0, 0, 0])
  const ve = (angulo) => quemVe(e.pos, e.vel, 0, params({ angulo }), medidas(params({ angulo }), 400, 2, W[2]), 2, W[2]).length
  assert.equal(ve(270), 0)
  assert.equal(ve(360), 1)
})

test('a grade dá o mesmo que olhar todos os pares', () => {
  for (const dims of [2, 3]) {
    const n = 300, p = params({ volta: true }), e = criarEstado(n, dims, W[dims], 4), m = medidas(p, n, dims, W[dims])
    const antes = { pos: e.pos.slice(), vel: e.vel.slice() }
    passo(e, p)
    for (let i = 0; i < n; i += 17) {
      const f = forcasDe(antes.pos, antes.vel, i, p, m, dims, W[dims])
      // compara a direção: o módulo ainda é puxado para a velocidade de cruzeiro
      const v = [0, 1, 2].map((d) => antes.vel[i * 4 + d] + f.total[d] * FISICA.DT), s = Math.hypot(...v), u = [...e.vel.subarray(i * 4, i * 4 + 3)], t = Math.hypot(...u)
      for (const d of [0, 1, 2]) assert.ok(Math.abs(v[d] / s - u[d] / t) < 1e-4, `${dims}D boid ${i} eixo ${d}: ${v[d] / s} × ${u[d] / t}`)
    }
  }
})

test('formações: a roda gira, a migração se alinha, cada um por si não', () => {
  const rodar = (f, dims, n, passos) => {
    const e = criarEstado(n, dims, W[dims], 3, FORMACOES[f].roda), p = params(FORMACOES[f])
    for (let k = 0; k < passos; k++) passo(e, p)
    for (const v of e.pos) assert.ok(Number.isFinite(v))
    return medir(e.pos, e.vel, n)
  }
  assert.ok(rodar('roda', 2, 400, 900).giro > 0.7)
  assert.ok(rodar('roda', 3, 700, 500).giro > 0.7)
  assert.ok(rodar('migracao', 2, 400, 900).ordem > 0.8)
  assert.ok(rodar('solto', 2, 400, 300).ordem < 0.2)
  assert.ok(rodar('enxame', 2, 400, 500).ordem < 0.35)
})

function cacar(regras, segundos, quantos = 3, nPred = 3) {
  const p = params(regras), e = criarEstado(quantos, 2, W[2], 2), m = medidas(p, quantos, 2, W[2])
  e.aoCapturar = (k, id, pos) => registrar(p, k, id, pos)
  ajustarPredadores(p.predadores, nPred, 2, W[2])
  for (let k = 0; k < segundos * 60; k++) {
    passo(e, p)
    moverPredadores(p, { n: quantos, pos: e.pos, vel: e.vel, base: 0, passo: k, lida: k, visto: Infinity }, m, 2, W[2])
  }
  return { p, e, m }
}

test('predadores ficam no mundo e os boids fogem deles', () => {
  const { p, m } = cacar({}, 10, 300)
  assert.equal(p.predadores.length, 3)
  for (const q of p.predadores) for (const d of [0, 1]) assert.ok(q.pos[d] >= 0 && q.pos[d] <= W[2][d], `predador em ${q.pos}`)
  const um = dois([0.8, 0.5, 0], [0, m.v0, 0], [0.1, 0.1, 0], [m.v0, 0, 0])
  assert.ok(forcas(um, params({ predadores: [{ pos: [0.85, 0.5, 0], vel: [0, 0, 0] }] })).fuga[0] < 0)
})

test('captura: o animal sai do bando, uma vez só, e as contas batem', () => {
  const { p, e } = cacar({}, 25, 300)
  const fora = [...Array(300).keys()].filter((i) => e.pos[i * 4 + 3] < 0)
  assert.ok(p.capturas > 3, `${p.capturas} capturas`)
  assert.deepEqual(fora, [...p.mortos].sort((a, b) => a - b))
  assert.equal(p.predadores.reduce((s, o) => s + o.capturas, 0), p.capturas)
  assert.ok(p.predadores.every((o) => o.capturas <= o.investidas), 'no máximo uma por investida')
  registrar(p, 0, fora[0], [0, 0, 0]) // a placa repete o aviso
  assert.equal(p.capturas, fora.length)
  zerarCaca(p)
  assert.equal(p.mortos.size + p.capturas + p.predadores[0].capturas, 0)
})

test('cada predador segue as próprias regras', () => {
  const caca = cacaPadrao()
  caca[0] = { ...CACA, velocidade: 2.5, agilidade: 2, confusao: 0 }
  caca[1] = { ...CACA, visao: 0 } // não enxerga: nunca investe
  const { p } = cacar({ caca }, 25, 300, 2)
  assert.ok(p.predadores[0].capturas > 2)
  assert.equal(p.predadores[1].investidas, 0)
})

test('bando todo capturado: nada quebra', () => {
  const { p, e } = cacar({ caca: cacaPadrao().map((c) => ({ ...c, velocidade: 3, agilidade: 3, visao: 1.6, descanso: 0.5, confusao: 0 })) }, 60, 6)
  assert.equal(p.mortos.size, 6)
  assert.deepEqual(medir(e.pos, e.vel, 6), { ordem: 0, giro: 0 })
})

test('link: ida e volta, limites e lixo', () => {
  const p = { ...PADRAO, ...FORMACOES.panico, formacao: 'panico', animal: 'abelha', tamanho: 1.5, count: 5000, velocidade: 2, corRumo: true }
  const lido = decode(`#/sim?${encode(p)}`)
  assert.deepEqual(lido, p)
  assert.equal(decode(`#/sim?${encode({ ...p, formacao: null })}`).formacao, undefined)
  const caca = cacaPadrao()
  assert.equal(decode(`#/sim?${encode({ ...p, caca })}`).caca, undefined, 'regras padrão não vão no link')
  caca[1] = { ...CACA, velocidade: 2.2, visao: 0.35, alvo: 'isolada' }
  assert.deepEqual(decode(`#/sim?${encode({ ...p, caca })}`).caca, caca)
  assert.deepEqual(decode('#/sim?x=99_abc__-3!lixo').caca[0], { ...CACA, velocidade: 3, folego: 1 })
  const ruim = decode('#/sim?e=__proto__&f=constructor&s=1e999&a=-5&n=99999999&p=3.7&g=abc&w=sim')
  assert.deepEqual(ruim, { alinhamento: 0, count: LIMITES.count[1], nPred: 4 })
})

test('animais: 7 modelos com 3 níveis válidos', () => {
  for (const a of NOMES_ANIMAIS) for (const m of [ANIMAIS[a].modelo, ANIMAIS[a].predador.modelo]) for (const nivel of [0, 1, 2]) {
    const { v, i } = malha(m, nivel)
    assert.ok(i.length % 3 === 0 && i.length >= 24, `${m} ${nivel}`)
    assert.ok(Math.max(...i) < v.length / 10)
    assert.ok(v.every(Number.isFinite))
  }
})

test('capacidade: o teste ignora a placa fria e dá mais a quem é mais rápido', async () => {
  const medir = (k) => { // máquina de mentira: 5 ms de cena + k ms com 8 mil, 10× mais lenta nos primeiros 150 ms
    let t = 0
    return medirCapacidade(async (n) => { const ms = (5 + k * (n > 8000 ? n / 8000 : (n / 8000) ** 2)) * (t < 150 ? 10 : 1); t += ms; return ms }, 1500, 3, 1e6, () => t)
  }
  const [lenta, media, rapida] = await Promise.all([medir(20), medir(2), medir(0.2)])
  assert.ok(lenta < 8000 && media >= 23000 && media <= 24000 && rapida >= 230000 && rapida <= 240000, `${lenta} ${media} ${rapida}`)
})

test('guarda: reage a lentidão contínua, ignora engasgos', () => {
  const g = criarGuarda()
  let n = 0
  for (let i = 0; i < 600; i++) if (g(i % 10 ? 8 : 80)) n++
  assert.equal(n, 0)
  for (let i = 0; i < 40; i++) if (g(25)) n++
  assert.equal(n, 1)
})

test('capacidade: mais lento cabe menos, sempre dentro dos limites', () => {
  assert.ok(estimar(5000, 20, 3, 1e6) < estimar(5000, 5, 3, 1e6))
  assert.equal(estimar(5000, 0, 3, 1e6), 1e6)
  assert.equal(estimar(5000, 1e6, 3, 1e6), 300)
})
