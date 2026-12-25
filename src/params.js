import { NOMES_ANIMAIS } from './animais.js';
import { ALVOS, CACA, LIMITES_CACA, MAX_PREDADORES } from './predadores.js';

export const MAX_CPU = 5_000, MAX_GPU = 1_000_000;

// [mínimo, máximo, passo] de cada ajuste; o link compartilhado respeita os mesmos limites
export const LIMITES = {
  separacao: [0, 3, 0.05], alinhamento: [0, 3, 0.05], coesao: [0, 3, 0.05],
  raio: [0.04, 0.2, 0.005], angulo: [60, 360, 10], ruido: [0, 1, 0.02], abrigo: [0, 1, 0.05], tamanho: [0.5, 2.5, 0.1],
  nPred: [0, MAX_PREDADORES, 1], count: [100, MAX_GPU, 1], velocidade: [0.25, 10, 0.25],
};
export const PADRAO = { separacao: 1, alinhamento: 1.8, coesao: 0.6, raio: 0.1, angulo: 270, ruido: 0.1, abrigo: 0, volta: false, roda: false, nPred: 0 };

// Formações: só as regras mudam, o animal continua o escolhido. Os nomes e as frases ficam em textos.ts.
export const FORMACOES = {
  bando: { ...PADRAO, abrigo: 0.1 },
  murmuracao: { ...PADRAO, alinhamento: 2.6, raio: 0.12, angulo: 320, ruido: 0.06, abrigo: 0.15, nPred: 1 },
  roda: { ...PADRAO, alinhamento: 1.2, coesao: 0.8, angulo: 300, ruido: 0.05, roda: true },
  enxame: { ...PADRAO, alinhamento: 0, coesao: 1.6, ruido: 0.3, abrigo: 0.35, angulo: 360 },
  migracao: { ...PADRAO, alinhamento: 3, raio: 0.16, ruido: 0.02, volta: true },
  grupos: { ...PADRAO, coesao: 1.1, alinhamento: 2, raio: 0.06, ruido: 0.04, volta: true },
  filas: { ...PADRAO, alinhamento: 0.15, coesao: 1.8, angulo: 80, ruido: 0.02, volta: true },
  solto: { ...PADRAO, alinhamento: 0, coesao: 0, ruido: 0.5, volta: true },
  panico: { ...PADRAO, alinhamento: 1.2, coesao: 1.4, abrigo: 0.2, nPred: 5 },
};
export const NOMES_FORMACOES = Object.keys(FORMACOES);

const CURTO = { separacao: 's', alinhamento: 'a', coesao: 'c', raio: 'r', angulo: 'g', ruido: 'z', abrigo: 'b', tamanho: 't', nPred: 'p', count: 'n', velocidade: 'v' };
const CHAVES = { volta: 'w', roda: 'o', corRumo: 'k' };

export function encode(p) {
  const q = new URLSearchParams({ e: p.animal });
  if (p.formacao) q.set('f', p.formacao);
  for (const k in CURTO) q.set(CURTO[k], String(+p[k].toFixed(3)));
  for (const k in CHAVES) q.set(CHAVES[k], p[k] ? '1' : '0');
  // regras de cada predador ativo, só se alguma foi mudada: valores separados por '_', predadores por '!'
  const texto = (c) => [...Object.keys(LIMITES_CACA).map((k) => +c[k].toFixed(2)), c.alvo].join('_'), cacas = (p.caca ?? []).slice(0, p.nPred).map(texto);
  if (cacas.some((c) => c !== texto(CACA))) q.set('x', cacas.join('!'));
  return q.toString();
}
export const cacaPadrao = () => Array.from({ length: MAX_PREDADORES }, () => ({ ...CACA }));

// Lê a configuração de #/sim?…; ignora o que for inválido e limita o resto (o link vem de qualquer pessoa).
// f=nome aplica uma formação; as outras chaves valem por cima.
export function decode(hash) {
  const q = new URLSearchParams(String(hash).split('?')[1] ?? ''), out = {};
  const f = q.get('f');
  if (f && Object.hasOwn(FORMACOES, f)) Object.assign(out, FORMACOES[f], { formacao: f });
  if (NOMES_ANIMAIS.includes(q.get('e'))) out.animal = q.get('e');
  for (const k in CURTO) {
    const t = q.get(CURTO[k]), v = Number(t);
    if (t === null || t === '' || !Number.isFinite(v)) continue;
    const [lo, hi] = LIMITES[k];
    out[k] = Math.max(lo, Math.min(hi, k === 'count' || k === 'nPred' ? Math.round(v) : v));
  }
  if (q.get('x')) {
    out.caca = cacaPadrao();
    q.get('x').split('!').slice(0, MAX_PREDADORES).forEach((t, i) => {
      const v = t.split('_');
      Object.entries(LIMITES_CACA).forEach(([k, [lo, hi]], j) => { if (v[j] && Number.isFinite(+v[j])) out.caca[i][k] = Math.max(lo, Math.min(hi, +v[j])); });
      if (ALVOS.includes(v[6])) out.caca[i].alvo = v[6];
    });
  }
  for (const k in CHAVES) if (['0', '1'].includes(q.get(CHAVES[k]))) out[k] = q.get(CHAVES[k]) === '1';
  return out;
}
