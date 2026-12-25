import { DENSIDADE_REF } from './boids.js';

// Adapta a quantidade ao aparelho: um teste rápido ao abrir e um vigia depois.
const ALVO_MS = 11; // por quadro com 1 passo; o resto dos 16,7 ms fica para o navegador
const LIMITE_MS = 15;
export const MIN_AUTO = 300;
export const MAX_AUTO = { 2: 20_000, 3: 100_000 }; // acima disso os animais viram pontinhos

// custo relativo dos boids: até a referência as vizinhas crescem junto (n²); acima, a densidade é constante (n)
const custo = (n, dims) => (n <= DENSIDADE_REF[dims] ? (n / DENSIDADE_REF[dims]) ** 2 : n / DENSIDADE_REF[dims]);

// quantos boids cabem em ALVO_MS, com 2 algarismos. `leve`: medida anterior, abaixo do alvo; com ela, o custo fixo da cena
// (céu, fundo) sai da conta. Sem ela, supõe que tudo é custo dos boids.
export function estimar(n, ms, dims, max, leve = { n: 0, ms: 0 }) {
  const c0 = custo(leve.n, dims), c = c0 + ((custo(n, dims) - c0) * (ALVO_MS - leve.ms)) / Math.max(ms - leve.ms, 0.01);
  const cabe = DENSIDADE_REF[dims] * (c < 1 ? Math.sqrt(c) : c), casa = 10 ** (Math.floor(Math.log10(cabe)) - 1);
  return Math.max(MIN_AUTO, Math.min(max, Math.floor(cabe / casa) * casa));
}

// `quadro(n, novo)`: roda 1 passo com n boids (recriando o bando se `novo`) e devolve os ms.
// Cresce ×4 até passar do alvo; a resposta fica entre as duas últimas medidas.
export async function medirCapacidade(quadro, inicio, dims, max, agora = () => performance.now()) {
  await quadro(inicio, true); // compila: pode levar mais que o teste inteiro, por isso o relógio começa depois
  const comeco = agora(), fim = comeco + 1200;
  while (agora() - comeco < 200) await quadro(inicio, false); // a placa sai da economia de energia
  let leve;
  for (let n = inicio; ; n = Math.min(max, n * 4)) {
    await quadro(n, true); // aloca
    const t = [];
    for (let k = 0; k < 5; k++) t.push(await quadro(n, false));
    const ms = t.sort((a, b) => a - b)[2];
    if (ms > ALVO_MS) return estimar(n, ms, dims, max, leve);
    if (n >= max) return max;
    if (agora() > fim) return estimar(n, ms, dims, max);
    leve = { n, ms };
  }
}

// true = pesado por uns 40 quadros seguidos, hora de diminuir. Quanto mais lento, menos quadros espera. Cada quadro bom desconta.
export function criarGuarda() {
  let acima = 0;
  return (ms) => {
    acima = Math.max(0, acima + (ms > LIMITE_MS ? Math.min(5, ms / LIMITE_MS) : -1));
    if (acima < 40) return false;
    acima = 0;
    return true;
  };
}
