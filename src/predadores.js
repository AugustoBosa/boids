import { FISICA, volta } from './boids.js';

// Predadores: poucos, então andam na CPU nos dois motores. Cada um escolhe uma presa numa amostra do bando, investe
// e, depois de passar por ela (ou de cansar), plana um pouco antes de escolher outra. Ninguém é comido.
export const MAX_PREDADORES = 8;

export function ajustarPredadores(lista, quantos, dims, W) {
  while (lista.length > quantos) lista.pop();
  while (lista.length < quantos) {
    const a = lista.length * 2.4 + 0.7, v = dims === 3 ? [Math.cos(a), 0, Math.sin(a)] : [Math.cos(a), Math.sin(a), 0];
    lista.push({ pos: W.map((w, d) => (d < dims ? w * (0.5 - v[d] * 0.4) : 0)), vel: v.map((x) => x * 0.1), fase: a, rolo: 0, presa: null, tempo: 1 });
  }
}

export function moverPredadores(lista, amostra, m, dims, W, daVolta) {
  const dt = FISICA.DT;
  const cruz = m.v0 * 1.45;
  for (const o of lista) {
    o.tempo -= dt;
    const delta = (q) => [0, 1, 2].map((d) => (d >= dims ? 0 : daVolta ? volta(q[d] - o.pos[d], W[d]) : q[d] - o.pos[d]));
    if (o.tempo <= 0) {
      // alterna: investida atrás da presa mais perto entre 24 sorteadas, depois um planeio
      if (o.presa || !amostra?.n) { o.presa = null; o.tempo = 0.8 + Math.random(); } else {
        let menor = Infinity;
        for (let k = 0; k < 24; k++) {
          const i = Math.floor(Math.random() * amostra.n), q = amostra.pos.subarray(i * 4, i * 4 + 3), d = Math.hypot(...delta(q));
          if (d < menor) { menor = d; o.presa = i; }
        }
        o.tempo = 3 + Math.random() * 2;
      }
    }
    const a = [0, 0, 0];
    if (o.presa !== null && o.presa < amostra.n) {
      const d = delta(amostra.pos.subarray(o.presa * 4, o.presa * 4 + 3)), L = Math.hypot(...d) || 1;
      if (L < m.corpo * 2) o.tempo = 0;
      for (let k = 0; k < dims; k++) a[k] += (d[k] / L) * cruz * 2.6 - o.vel[k] * 1.6;
    }
    if (!daVolta) for (let d = 0; d < dims; d++) {
      const x = (o.pos[d] * 2) / W[d] - 1;
      if (Math.abs(x) > 0.75) a[d] -= Math.sign(x) * (Math.abs(x) - 0.75) * cruz * 24;
    }
    if (dims === 3) a[1] -= o.vel[1] * 1.2;
    for (let d = 0; d < dims; d++) o.vel[d] += a[d] * dt;
    const v = Math.hypot(...o.vel) || 1e-9, alvo = v + (cruz * (o.presa === null ? 0.75 : 1) - v) * Math.min(1, 2 * dt);
    const lado = dims === 3 ? (-o.vel[2] * a[0] + o.vel[0] * a[2]) / v : (o.vel[1] * a[0] - o.vel[0] * a[1]) / v;
    o.rolo += (Math.max(-1, Math.min(1, lado / (cruz * 3))) - o.rolo) * 4 * dt;
    for (let d = 0; d < dims; d++) {
      o.vel[d] *= alvo / v;
      o.pos[d] += o.vel[d] * dt;
      if (daVolta) o.pos[d] -= Math.floor(o.pos[d] / W[d]) * W[d];
      else o.pos[d] = Math.max(0, Math.min(W[d], o.pos[d]));
    }
    o.fase = (o.fase + dt) % 6.2831853;
  }
}
