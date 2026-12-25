import { capturadosEm, criarEstado, medidas } from '../boids.js';
import { moverPredadores, registrar } from '../predadores.js';
import { createGpuSim } from './sim.js';
import { createGpuRenderer } from './render.js';

// placa WebGPU, ou null (sem suporte, ou ?cpu na URL para forçar a CPU)
export async function iniciarGpu() {
  if (!navigator.gpu || new URLSearchParams(location.search).has('cpu')) return null;
  try {
    const adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
    if (!adapter || adapter.info?.isFallbackAdapter) return null; // emulada por software: a CPU se sai melhor
    const { maxStorageBufferBindingSize, maxBufferSize } = adapter.limits;
    return await adapter.requestDevice({ requiredLimits: { maxStorageBufferBindingSize, maxBufferSize } });
  } catch {
    return null;
  }
}

// Simulação + desenho na placa. A CPU só manda parâmetros e recebe uma amostra pequena do bando.
export function createGpuMotor(device, canvas, dims, W) {
  const sim = createGpuSim(device, dims, W), render = createGpuRenderer(device, canvas, dims, W, sim);
  let ocupada = false, ms = 0, quadro = 0;
  return {
    gpu: true,
    cam: render.cam,
    get ms() { return ms; },
    get amostra() { return sim.amostra; },
    reset(p, semente) { sim.reset(p.count, criarEstado(p.count, dims, W, semente, p.roda)); },
    // fica com um a cada tantos, espalhados pelo bando inteiro
    async reduzir(n) {
      const origem = sim.buf, { pos, vel } = await sim.ler();
      if (sim.buf !== origem) return; // a pessoa recomeçou enquanto a placa respondia
      const k = pos.length / 4, e = { pos: new Float32Array(n * 4), vel: new Float32Array(n * 4) };
      for (let i = 0; i < n; i++) {
        const j = Math.floor((i * k) / n) * 4;
        e.pos.set(pos.subarray(j, j + 4), i * 4); e.vel.set(vel.subarray(j, j + 4), i * 4);
      }
      sim.reset(n, e);
      return capturadosEm(e.pos);
    },
    // false = pulado: a placa ainda não terminou o quadro anterior
    frame(p, passos, foco, forcar = false) {
      if (ocupada && !forcar) return false;
      const t0 = performance.now();
      const m = medidas(p, sim.count, dims, W);
      for (let k = 0; k < passos; k++) { sim.passo(p); moverPredadores(p, sim.amostra, m, dims, W); }
      sim.verCapturas((k, id, pos) => registrar(p, k, id, pos));
      if (quadro++ % 6 === 0) sim.amostrar(p, 1 - p.mortos.size / sim.count);
      render.draw(p, foco);
      ocupada = true;
      device.queue.onSubmittedWorkDone().then(() => { ocupada = false; if (passos) ms = (performance.now() - t0) / Math.max(1, passos); }, () => {});
      return true;
    },
    esperar: () => device.queue.onSubmittedWorkDone(),
    capturar: (p, id) => sim.capturar(p, id),
    ler: () => sim.ler(),
    usarLupa: render.usarLupa,
    dispose() { render.dispose(); sim.dispose(); device.destroy(); },
  };
}
