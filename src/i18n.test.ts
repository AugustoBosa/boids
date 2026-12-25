import { afterEach, expect, test, vi } from 'vitest'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.resetModules()
})

test('detecta idioma: salvo > navegador (só prefixo) > inglês com destaque', async () => {
  const { detectar } = await import('./i18n')
  expect(detectar('de', ['fr'])).toEqual({ idioma: 'de', naoSuportado: false })
  expect(detectar('xx', ['fr-CA', 'en'])).toEqual({ idioma: 'fr', naoSuportado: false })
  expect(detectar(null, ['ja', 'pt-PT'])).toEqual({ idioma: 'pt', naoSuportado: false })
  expect(detectar(null, ['ja', 'zh-CN'])).toEqual({ idioma: 'en', naoSuportado: true })
})

test('catálogos cobrem todas as frases de tr() e mantêm os marcadores', async () => {
  const { CATALOGOS, IDIOMAS } = await import('./i18n')
  const { chaves } = await import('../scripts/tr-scan.mjs')
  const todas = [...(chaves(new URL('.', import.meta.url).pathname.replace(/^\/(\w:)/, '$1')) as Map<string, string>).keys()]
  expect(todas.length).toBeGreaterThan(20)
  const marcadores = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join()
  for (const { codigo } of IDIOMAS.filter((i) => i.codigo !== 'pt' && i.codigo !== 'en')) {
    const cat = CATALOGOS[codigo]!
    expect(todas.filter((k) => !(k in cat)), `${codigo}: faltam`).toEqual([])
    for (const [k, v] of Object.entries(cat)) expect(marcadores(v), `${codigo}: ${k}`).toBe(marcadores(k))
  }
})

test('em espanhol, tr usa o catálogo e preenche os marcadores', async () => {
  vi.stubGlobal('window', {})
  vi.stubGlobal('localStorage', { getItem: () => 'es', setItem: () => {} })
  const { tr, CATALOGOS } = await import('./i18n')
  const k = 'Formation: {f}'
  expect(tr('Formação: {f}', k, { f: 'x' })).toBe(CATALOGOS.es![k].replace('{f}', 'x'))
  expect(tr('só pt', 'sem tradução')).toBe('sem tradução')
})
