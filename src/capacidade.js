import { DENSIDADE_REF } from './boids.js';

// Adapta a quantidade ao aparelho: um teste rápido ao abrir e um vigia depois.
const ALVO_MS = 9; // por quadro com 1 passo; o resto dos 16,7 ms fica para o navegador
const LIMITE_MS = 15;
export const MIN_AUTO = 300;

// custo relativo: até a referência as vizinhas crescem junto (n²); acima, a densidade é constante (n)
export function estimar(n, ms, dims, max) {
  const ref = DENSIDADE_REF[dims], custo = n <= ref ? (n / ref) ** 2 : n / ref, c = (custo * ALVO_MS) / Math.max(ms, 0.01);
  const cabe = ref * (c < 1 ? Math.sqrt(c) : c), casa = 10 ** (Math.floor(Math.log10(cabe)) - 1);
  return Math.max(MIN_AUTO, Math.min(max, Math.floor(cabe / casa) * casa));
}

// `quadro(n)`: roda 1 passo com n boids e devolve os ms. Cresce ×4 até pesar, para uma placa rápida não ser julgada por um teste leve.
export async function medirCapacidade(quadro, inicio, dims, max) {
  const fim = performance.now() + 700;
  for (let n = inicio; ; n = Math.min(max, n * 4)) {
    const t = [];
    for (let k = 0; k < 7; k++) t.push(await quadro(n, k === 0));
    const ms = t.slice(2).sort((a, b) => a - b)[2], r = estimar(n, ms, dims, max);
    if (ms > ALVO_MS / 2 || n >= max || performance.now() > fim) return r;
  }
}

// true = pesado por uns 40 quadros seguidos, hora de diminuir. Cada quadro bom desconta um ruim.
export function criarGuarda() {
  let acima = 0;
  return (ms) => {
    acima = Math.max(0, acima + (ms > LIMITE_MS ? 1 : -1));
    if (acima < 40) return false;
    acima = 0;
    return true;
  };
}
