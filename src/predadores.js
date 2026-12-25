import { ANIMAIS } from './animais.js';
import { FISICA, volta } from './boids.js';

// Predadores: poucos, então andam na CPU nos dois motores. Cada um segue as próprias regras (p.caca[k]):
//   procurar  escolhe uma presa entre as que enxerga
//   perseguir vai atrás dela até o fôlego acabar; a boca pega quem encostar, não só a presa escolhida
//   descansar depois de capturar ou desistir, plana sem caçar
// Quem encosta na boca é conferido no passo dos boids (boids.js e gpu/sim.js), que avisa por `registrar`.
export const MAX_PREDADORES = 8;
export const ALVOS = ['perto', 'isolada', 'qualquer'];
// velocidade: em velocidades de cruzeiro do bando. visao: em alturas do mundo. folego e descanso: segundos.
// confusao: quanto cada vizinha da presa atrapalha o bote (chance por passo = 1 / (1 + 5 × confusao × vizinhas))
export const CACA = { velocidade: 2, agilidade: 1, visao: 0.6, folego: 4, descanso: 3, confusao: 0.2, alvo: 'perto' };
export const LIMITES_CACA = { velocidade: [1, 3, 0.05], agilidade: [0.3, 3, 0.1], visao: [0.1, 1.6, 0.05], folego: [1, 15, 0.5], descanso: [0.5, 15, 0.5], confusao: [0, 1, 0.05] };

export const tamanhoPredador = (p, m) => Math.max(m.corpo / p.tamanho, 0.011) * ANIMAIS[p.animal].predador.corpo;

export function ajustarPredadores(lista, quantos, dims, W) {
  while (lista.length > quantos) lista.pop();
  while (lista.length < quantos) {
    const a = lista.length * 2.4 + 0.7, v = dims === 3 ? [Math.cos(a), 0, Math.sin(a)] : [Math.cos(a), Math.sin(a), 0];
    lista.push({ pos: W.map((w, d) => (d < dims ? w * (0.5 - v[d] * 0.4) : 0)), vel: v.map((x) => x * 0.1), fase: a, rolo: 0, presa: null, tempo: 1, boca: { pos: [0, 0, 0], raio: 0 }, limpar: true, fim: 0, investidas: 0, capturas: 0 });
  }
}

// o bando voltou inteiro
export function zerarCaca(p) {
  p.mortos.clear(); p.eventos.length = 0; p.capturas = 0;
  for (const o of p.predadores) { o.presa = null; o.tempo = 1; o.boca.raio = 0; o.limpar = true; o.investidas = o.capturas = 0; }
}

function descansar(o, segundos) { o.presa = null; o.tempo = segundos; o.boca.raio = 0; }

// o predador k capturou o boid `id`. A placa pode avisar a mesma captura mais de uma vez.
export function registrar(p, k, id, pos) {
  if (p.mortos.has(id)) return;
  p.mortos.add(id);
  p.capturas++;
  p.eventos.push({ pos: [...pos], idade: 0 });
  if (p.eventos.length > 32) p.eventos.shift();
  const o = p.predadores[k];
  if (o) { o.capturas++; descansar(o, p.caca[k].descanso); }
}

// amostra: { n, pos, vel, base, passo, lida, visto }. O boid `id` está em id − base; pos.w < 0: capturado.
// Foi lida no passo `lida`; as capturas até o passo `visto` já foram avisadas.
export function onde(amostra, id) {
  const i = id - amostra.base, { pos, vel } = amostra;
  if (i < 0 || i >= amostra.n || pos[i * 4 + 3] < 0) return null;
  const t = (amostra.passo - amostra.lida) * FISICA.DT;
  return [0, 1, 2].map((d) => pos[i * 4 + d] + vel[i * 4 + d] * t);
}

function escolher(amostra, c, delta) {
  const vistas = [];
  // no máximo 1.024 candidatas, espalhadas pela amostra
  for (let i = 0, salto = Math.ceil(amostra.n / 1024); i < amostra.n; i += salto) {
    const q = onde(amostra, amostra.base + i), v = q && delta(q), d = v && Math.hypot(...v);
    if (v && d < c.visao) vistas.push({ id: amostra.base + i, v, d });
  }
  if (!vistas.length) return null;
  if (c.alvo === 'qualquer') return vistas[Math.floor(Math.random() * vistas.length)].id;
  if (c.alvo === 'isolada') { // a que tem menos companhia, entre 32 sorteadas
    const r = c.visao * 0.25;
    let melhor = null, menos = Infinity;
    for (let k = 0; k < 32; k++) {
      const a = vistas[Math.floor(Math.random() * vistas.length)];
      const nota = vistas.reduce((s, b) => s + (Math.hypot(a.v[0] - b.v[0], a.v[1] - b.v[1], a.v[2] - b.v[2]) < r ? 1 : 0), a.d / c.visao);
      if (nota < menos) { menos = nota; melhor = a.id; }
    }
    return melhor;
  }
  return vistas.reduce((a, b) => (b.d < a.d ? b : a)).id;
}

export function moverPredadores(p, amostra, m, dims, W) {
  const dt = FISICA.DT, daVolta = p.volta, L = tamanhoPredador(p, m);
  p.predadores.forEach((o, k) => {
    const c = p.caca[k], cruz = m.v0 * c.velocidade;
    const delta = (q) => [0, 1, 2].map((d) => (d >= dims ? 0 : daVolta ? volta(q[d] - o.pos[d], W[d]) : q[d] - o.pos[d]));
    o.tempo -= dt;
    let q = null;
    if (o.presa !== null) {
      q = o.tempo > 0 ? onde(amostra, o.presa) : null;
      if (!q && o.tempo > 0) { o.presa = escolher(amostra, c, delta); q = o.presa === null ? null : onde(amostra, o.presa); } // outro pegou primeiro
      if (!q) descansar(o, c.descanso);
    } else if (o.tempo <= 0 && o.fim <= amostra.visto) {
      o.presa = escolher(amostra, c, delta);
      if (o.presa === null) o.tempo = 0.25; else { o.tempo = c.folego; o.limpar = true; o.investidas++; q = onde(amostra, o.presa); }
    }
    const a = [0, 0, 0];
    if (q) {
      const d = delta(q), D = Math.hypot(...d) || 1;
      for (let x = 0; x < dims; x++) a[x] += ((d[x] / D) * cruz * 2.6 - o.vel[x] * 1.6) * c.agilidade;
    }
    if (!daVolta) for (let d = 0; d < dims; d++) {
      const x = (o.pos[d] * 2) / W[d] - 1;
      if (Math.abs(x) > 0.75) a[d] -= Math.sign(x) * (Math.abs(x) - 0.75) * cruz * 24;
    }
    if (dims === 3) a[1] -= o.vel[1] * 1.2;
    for (let d = 0; d < dims; d++) o.vel[d] += a[d] * dt;
    const v = Math.hypot(...o.vel) || 1e-9, alvo = v + (cruz * (o.presa === null ? 0.5 : 1) - v) * Math.min(1, 2 * dt);
    const lado = dims === 3 ? (-o.vel[2] * a[0] + o.vel[0] * a[2]) / v : (o.vel[1] * a[0] - o.vel[0] * a[1]) / v;
    o.rolo += (Math.max(-1, Math.min(1, lado / (cruz * 3))) - o.rolo) * 4 * dt;
    for (let d = 0; d < dims; d++) {
      o.vel[d] *= alvo / v;
      o.pos[d] += o.vel[d] * dt;
      if (daVolta) o.pos[d] -= Math.floor(o.pos[d] / W[d]) * W[d];
      else o.pos[d] = Math.max(0, Math.min(W[d], o.pos[d]));
      o.boca.pos[d] = o.pos[d] + (o.vel[d] / (alvo || 1)) * L * 0.4;
    }
    o.boca.raio = o.presa === null ? 0 : m.corpo * 1.1; // igual para todas as espécies: encostou na cabeça, meio corpo de folga
    if (o.boca.raio) o.fim = amostra.passo + 1;
    o.fase = (o.fase + dt) % 6.2831853;
  });
}
