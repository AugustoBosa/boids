// Física dos boids (Reynolds, 1987) na CPU. É a referência do motor de GPU (gpu/sim.js): mesma conta, mesmas constantes.
// Mundo: caixa W = [wx, wy, wz]; no 2D wz não conta. Cada boid só enxerga quem está a menos de `raio` e dentro do ângulo de visão.
//   separação   foge de quem está perto demais (menos de RS do raio)
//   alinhamento copia a direção média das vizinhas
//   coesão      vai para o centro das vizinhas
export const FISICA = {
  DT: 1 / 60,
  K: 4, // força das regras: quantas vezes por segundo a velocidade se corrige
  RS: 0.42, // distância pessoal, em raios de visão
  SEP: 3, COE: 2, // equilibram as três regras com peso 1
  AMAX: 3.5, // limite da curva (acima disso o boid não consegue virar)
  VMIN: 0.6, VMAX: 1.35, PANICO: 1.9, // limites de velocidade, em velocidades de cruzeiro
  MEDO: 2.2, FUGA: 9, // predador: distância do medo (em raios) e força da fuga
  PONTEIRO: 5, PAREDE: 4, BORDA: 0.72, NIVEL: 0.9, RUIDO: 0.3,
};
const F = FISICA;
export const DENSIDADE_REF = { 2: 1500, 3: 8000 };
const BASE = { 2: { v: 0.17, corpo: 0.028 }, 3: { v: 0.24, corpo: 0.036 } };
export const MAX_FILA = { 2: 60, 3: 24 }; // boids lidos por fila de células; acima disso, uma amostra espaçada

// acima da referência tudo encolhe junto (raio, corpo) para caber mais boids na mesma densidade
const escala = (n, dims) => (n <= DENSIDADE_REF[dims] ? 1 : (DENSIDADE_REF[dims] / n) ** (1 / dims));

// medidas do passo, comuns aos dois motores
export function medidas(p, n, dims, W) {
  const s = escala(n, dims);
  const menor = dims === 3 ? Math.min(...W) : Math.min(W[0], W[1]);
  const R = Math.min(p.raio * s, menor / 2.6); // a varredura de ±2 células não pode dar a volta
  const cap = dims === 3 ? 128 : 1024;
  return {
    s, R, RS: R * F.RS,
    v0: BASE[dims].v * Math.sqrt(s),
    corpo: BASE[dims].corpo * s * p.tamanho,
    cos: Math.cos((p.angulo * Math.PI) / 360), // angulo = campo de visão inteiro, em graus
    medo: Math.max(F.MEDO * R, 0.14), // muitos boids: o medo não encolhe até sumir
    meio: menor / 2,
    celulas: [0, 1, 2].map((d) => (d < dims ? Math.max(5, Math.min(cap, Math.floor((2 * W[d]) / R))) : 1)),
  };
}

// número 0..1 que só depende do boid e do passo: igual na CPU e na GPU
function sorteio(id, passo) {
  let x = (Math.imul(id, 747796405) + Math.imul(passo, 2891336453 | 0) + 1) >>> 0;
  x = Math.imul((x >>> ((x >>> 28) + 4)) ^ x, 277803737) >>> 0;
  return (((x >>> 22) ^ x) >>> 0) / 4294967296;
}

// `roda`: começa girando em volta do centro (a roda se mantém sozinha, mas nem sempre nasce de um começo sorteado)
export function criarEstado(n, dims, W, seed = 1, roda = false) {
  let a = seed >>> 0;
  const rnd = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const pos = new Float32Array(n * 4), vel = new Float32Array(n * 4), v0 = BASE[dims].v * Math.sqrt(escala(n, dims));
  for (let i = 0; i < n; i++) {
    for (let d = 0; d < dims; d++) pos[i * 4 + d] = rnd() * W[d];
    pos[i * 4 + 3] = rnd() * 6.2832; // fase da asa ou da cauda
    const ang = rnd() * 6.2832, z = dims === 3 ? rnd() * 2 - 1 : 0, c = Math.sqrt(1 - z * z);
    // 3D: y é a altura; quase todos começam perto da horizontal
    const v = dims === 3 ? [Math.cos(ang) * c, z * 0.4, Math.sin(ang) * c] : [Math.cos(ang), Math.sin(ang), 0];
    if (roda) {
      const h = dims === 3 ? 2 : 1, a = rnd() * 6.2832, r = 0.35 + rnd() * 0.45;
      pos[i * 4] = W[0] / 2 + (Math.cos(a) * r * W[0]) / 2; pos[i * 4 + h] = W[h] / 2 + (Math.sin(a) * r * W[h]) / 2;
      if (dims === 3) pos[i * 4 + 1] = W[1] * (0.35 + rnd() * 0.3);
      v[0] = -Math.sin(a) * W[0]; v[1] = v[2] = 0; v[h] = Math.cos(a) * W[h];
    }
    const m = Math.hypot(...v);
    for (let d = 0; d < 3; d++) vel[i * 4 + d] = (v[d] / m) * v0;
  }
  return { n, dims, W: [...W], pos, vel, passo: 0 };
}

export const volta = (d, w) => (d > w / 2 ? d - w : d < -w / 2 ? d + w : d); // menor distância num mundo que dá a volta

// ---- soma das vizinhas: acumuladores do módulo, para o laço não alocar nada
let N = 0, SX = 0, SY = 0, SZ = 0, AX = 0, AY = 0, AZ = 0, CX = 0, CY = 0, CZ = 0;
const zerar = () => { N = SX = SY = SZ = AX = AY = AZ = CX = CY = CZ = 0; };

// soma P/V[a..b) de `salto` em `salto` sobre o boid `eu`, que está em P/V também
function somar(P, V, a, b, salto, eu, m, W, daVolta, dims) {
  const px = P[eu * 4], py = P[eu * 4 + 1], pz = P[eu * 4 + 2], vx = V[eu * 4], vy = V[eu * 4 + 1], vz = V[eu * 4 + 2];
  const R2 = m.R * m.R, RS = m.RS, corte = m.cos * Math.sqrt(vx * vx + vy * vy + vz * vz);
  for (let t = a; t < b; t += salto) {
    let dx = P[t * 4] - px, dy = P[t * 4 + 1] - py, dz = P[t * 4 + 2] - pz;
    if (daVolta) { dx = volta(dx, W[0]); dy = volta(dy, W[1]); if (dims === 3) dz = volta(dz, W[2]); }
    const d2 = dx * dx + dy * dy + dz * dz;
    if (d2 === 0 || d2 >= R2) continue;
    const d = Math.sqrt(d2);
    if (dx * vx + dy * vy + dz * vz < corte * d) continue; // atrás: ponto cego
    N += salto;
    AX += V[t * 4] * salto; AY += V[t * 4 + 1] * salto; AZ += V[t * 4 + 2] * salto;
    CX += dx * salto; CY += dy * salto; CZ += dz * salto;
    if (d < RS) { const k = (salto * (1 - d / RS)) / d; SX -= dx * k; SY -= dy * k; SZ -= dz * k; }
  }
}

// forças sobre o boid `eu`, por regra, a partir das somas; `f` é reaproveitado
const novasForcas = () => ({ n: 0, panico: 0, sep: [0, 0, 0], ali: [0, 0, 0], coe: [0, 0, 0], fuga: [0, 0, 0], mouse: [0, 0, 0], lugar: [0, 0, 0], total: [0, 0, 0] });
function fechar(f, P, V, eu, p, m, dims, W) {
  const g = m.v0 * F.K, { v0, R } = m;
  f.n = N; f.panico = 0;
  for (let d = 0; d < 3; d++) f.sep[d] = f.ali[d] = f.coe[d] = f.fuga[d] = f.mouse[d] = f.lugar[d] = 0;
  if (N) {
    const s = g * p.separacao * F.SEP, a = (g * p.alinhamento) / v0, c = (g * p.coesao * F.COE) / R / N;
    f.sep[0] = SX * s; f.sep[1] = SY * s; f.sep[2] = SZ * s;
    f.ali[0] = a * (AX / N - V[eu * 4]); f.ali[1] = a * (AY / N - V[eu * 4 + 1]); f.ali[2] = a * (AZ / N - V[eu * 4 + 2]);
    f.coe[0] = c * CX; f.coe[1] = c * CY; f.coe[2] = c * CZ;
  }
  for (const o of p.predadores) {
    const k = afastar(P, eu, o.pos, m.medo, p, dims, W);
    if (!k) continue;
    f.panico = Math.max(f.panico, k);
    for (let d = 0; d < 3; d++) f.fuga[d] += DIR[d] * k * g * F.FUGA;
  }
  if (p.ponteiro) {
    const s = p.ponteiro.sinal, k = afastar(P, eu, p.ponteiro.pos, p.ponteiro.raio, p, dims, W);
    if (k) {
      if (s < 0) f.panico = Math.max(f.panico, k);
      const q = -s * (s > 0 ? Math.min(1, 3 * (1 - k)) : 0.4 + k) * g * F.PONTEIRO;
      for (let d = 0; d < 3; d++) f.mouse[d] = DIR[d] * q;
    }
  }
  if (!p.volta) { // borda arredondada, como um tanque redondo: 1 = encostado na elipse que cabe no mundo
    let r = 0;
    for (let d = 0; d < dims; d++) { DIR[d] = (P[eu * 4 + d] * 2) / W[d] - 1; r += DIR[d] * DIR[d]; }
    r = Math.sqrt(r);
    if (r > F.BORDA) for (let d = 0; d < dims; d++) f.lugar[d] = (-DIR[d] / r) * Math.min(3, (r - F.BORDA) / (1 - F.BORDA)) * g * F.PAREDE;
  }
  // o lugar: bordas, ponto de encontro no centro (abrigo) e preferência pela horizontal
  for (let d = 0; d < dims; d++) {
    const q = P[eu * 4 + d];
    if (dims === 2 || d !== 1) f.lugar[d] -= ((q - W[d] / 2) / m.meio) * g * p.abrigo;
  }
  if (dims === 3) f.lugar[1] -= V[eu * 4 + 1] * F.NIVEL + ((P[eu * 4 + 1] - W[1] / 2) / m.meio) * g * p.abrigo * 0.3;
  // as três regras juntas têm limite: um corpo não vira na hora
  const tx = f.sep[0] + f.ali[0] + f.coe[0], ty = f.sep[1] + f.ali[1] + f.coe[1], tz = f.sep[2] + f.ali[2] + f.coe[2];
  const t = Math.sqrt(tx * tx + ty * ty + tz * tz), k = t > g * F.AMAX ? (g * F.AMAX) / t : 1;
  f.total[0] = tx * k + f.fuga[0] + f.mouse[0] + f.lugar[0];
  f.total[1] = ty * k + f.fuga[1] + f.mouse[1] + f.lugar[1];
  f.total[2] = tz * k + f.fuga[2] + f.mouse[2] + f.lugar[2];
  return f;
}
const DIR = [0, 0, 0]; // direção de `o` até o boid
// 0 = fora do alcance; perto de 1 = encostado
function afastar(P, eu, o, alcance, p, dims, W) {
  let dx = P[eu * 4] - o[0], dy = P[eu * 4 + 1] - o[1], dz = dims === 3 ? P[eu * 4 + 2] - o[2] : 0;
  if (p.volta) { dx = volta(dx, W[0]); dy = volta(dy, W[1]); if (dims === 3) dz = volta(dz, W[2]); }
  const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
  if (d === 0 || d >= alcance) return 0;
  DIR[0] = dx / d; DIR[1] = dy / d; DIR[2] = dz / d;
  return 1 - d / alcance;
}

// forças sobre um boid só, com todas as candidatas em P/V (modo lupa)
export function forcasDe(P, V, eu, p, m, dims, W) {
  zerar();
  somar(P, V, 0, P.length / 4, 1, eu, m, W, p.volta, dims);
  return fechar(novasForcas(), P, V, eu, p, m, dims, W);
}

let grade = null; // memória do grid, reaproveitada entre passos
const FF = novasForcas();
export function passo(e, p) {
  const { n, dims, W, pos, vel } = e, m = medidas(p, n, dims, W), [cx, cy, cz] = m.celulas, T = cx * cy * cz;
  if (!grade || grade.n < n || grade.T < T) grade = { n, T, cel: new Uint32Array(n), ini: new Uint32Array(T + 1), prox: new Uint32Array(T), pos: new Float32Array(n * 4), vel: new Float32Array(n * 4), id: new Uint32Array(n) };
  const { cel, ini, prox, pos: P, vel: V, id: ID } = grade;
  const c = (v, w, k) => Math.max(0, Math.min(k - 1, Math.floor((v / w) * k)));
  ini.fill(0, 0, T + 1);
  for (let i = 0; i < n; i++) {
    if (pos[i * 4 + 3] < 0) continue; // capturado: fora da grade, ninguém mais o enxerga
    const k = (cel[i] = (c(pos[i * 4 + 2], W[2], cz) * cy + c(pos[i * 4 + 1], W[1], cy)) * cx + c(pos[i * 4], W[0], cx));
    ini[k + 1]++;
  }
  for (let k = 0; k < T; k++) { prox[k] = ini[k]; ini[k + 1] += ini[k]; }
  for (let i = 0; i < n; i++) {
    if (pos[i * 4 + 3] < 0) continue;
    const s = prox[cel[i]]++;
    for (let d = 0; d < 4; d++) { P[s * 4 + d] = pos[i * 4 + d]; V[s * 4 + d] = vel[i * 4 + d]; }
    ID[s] = i;
  }
  const oz = dims === 3 ? 2 : 0, cap = MAX_FILA[dims];
  const trecho = (a, b, s) => {
    if (a >= b) return;
    const salto = Math.ceil((b - a) / cap);
    somar(P, V, a + (s % salto), b, salto, s, m, W, p.volta, dims);
  };
  for (let s = 0, vivos = ini[T]; s < vivos; s++) {
    const ix = c(P[s * 4], W[0], cx), iy = c(P[s * 4 + 1], W[1], cy), iz = c(P[s * 4 + 2], W[2], cz);
    zerar();
    for (let dz = -oz; dz <= oz; dz++) {
      let z = iz + dz;
      if (z < 0 || z >= cz) { if (!p.volta) continue; z = (z + cz) % cz; }
      for (let dy = -2; dy <= 2; dy++) {
        let y = iy + dy;
        if (y < 0 || y >= cy) { if (!p.volta) continue; y = (y + cy) % cy; }
        const b = (z * cy + y) * cx; // as células de uma fila são vizinhas na memória: um trecho só
        trecho(ini[b + Math.max(0, ix - 2)], ini[b + Math.min(cx - 1, ix + 2) + 1], s);
        if (p.volta && ix < 2) trecho(ini[b + cx + ix - 2], ini[b + cx], s);
        if (p.volta && ix + 2 >= cx) trecho(ini[b], ini[b + ix + 3 - cx], s);
      }
    }
    fechar(FF, P, V, s, p, m, dims, W);
    if (!capturado(e, ID[s], P, s, FF.n, p, dims, W)) mover(e, ID[s], P, V, s, FF, m, p);
  }
  e.passo++;
}

// encostou na boca de um predador que está caçando? Vizinhas confundem o bote. Um por investida.
function capturado(e, i, P, s, vizinhas, p, dims, W) {
  return p.predadores.some(({ boca }, k) => {
    if (!boca?.raio || !afastar(P, s, boca.pos, boca.raio, p, dims, W) || sorteio(i + 104729, e.passo) * (1 + 5 * p.caca[k].confusao * vizinhas) >= 1) return false;
    boca.raio = 0;
    e.aoCapturar(k, i, P.slice(s * 4, s * 4 + 3));
    e.pos.fill(0, i * 4, i * 4 + 4); e.vel.fill(0, i * 4, i * 4 + 4);
    e.pos[i * 4 + 3] = -1;
    return true;
  });
}

function mover(e, i, P, V, s, f, m, p) {
  const { dims, W, pos, vel } = e, { v0 } = m, dt = F.DT;
  let vx = V[s * 4] + f.total[0] * dt, vy = V[s * 4 + 1] + f.total[1] * dt, vz = V[s * 4 + 2] + f.total[2] * dt;
  if (p.ruido > 0) { // acaso: um empurrão em direção sorteada
    const a = sorteio(i, e.passo) * 6.2831853, z = dims === 3 ? sorteio(i + 7919, e.passo) * 2 - 1 : 0, r = p.ruido * F.RUIDO * v0, c = Math.sqrt(1 - z * z) * r;
    vx += Math.cos(a) * c; vy += Math.sin(a) * c; vz += z * r;
  }
  const v = Math.sqrt(vx * vx + vy * vy + vz * vz) || 1e-9, teto = v0 * (F.VMAX + (F.PANICO - F.VMAX) * f.panico), cruz = v0 * (1 + (F.PANICO - 1) * f.panico);
  const alvo = Math.max(F.VMIN * v0, Math.min(teto, v + (cruz - v) * 2 * dt));
  vx *= alvo / v; vy *= alvo / v; vz *= alvo / v;
  // inclina nas curvas: quanto a aceleração puxa para o lado direito
  const ax = f.total[0], ay = f.total[1], az = f.total[2];
  const lado = dims === 3 ? (-vz * ax + vx * az) / (Math.sqrt(vx * vx + vz * vz) + 1e-9) : (vy * ax - vx * ay) / alvo;
  const rolo = V[s * 4 + 3] + (Math.max(-1, Math.min(1, lado / (v0 * F.K))) - V[s * 4 + 3]) * 5 * dt;
  const q = Q, nv = NV;
  q[0] = P[s * 4] + vx * dt; q[1] = P[s * 4 + 1] + vy * dt; q[2] = dims === 3 ? P[s * 4 + 2] + vz * dt : 0;
  nv[0] = vx; nv[1] = vy; nv[2] = vz;
  for (let d = 0; d < dims; d++) {
    if (p.volta) q[d] -= Math.floor(q[d] / W[d]) * W[d];
    else if (q[d] < 0) { q[d] = 0; nv[d] = Math.abs(nv[d]); } else if (q[d] > W[d]) { q[d] = W[d]; nv[d] = -Math.abs(nv[d]); }
    pos[i * 4 + d] = q[d];
  }
  for (let d = 0; d < 3; d++) vel[i * 4 + d] = nv[d];
  pos[i * 4 + 3] = (P[s * 4 + 3] + (alvo / v0) * dt) % 6.2831853;
  vel[i * 4 + 3] = rolo;
}
const Q = [0, 0, 0], NV = [0, 0, 0];

// ids de quem já foi capturado
export const capturadosEm = (pos) => { const s = new Set(); for (let i = 0; i * 4 < pos.length; i++) if (pos[i * 4 + 3] < 0) s.add(i); return s; };

// Medidas do bando a partir de uma amostra (4 valores por boid).
// Capturados (pos.w < 0) não contam. ordem: 0 = cada um para um lado, 1 = todos na mesma direção. giro: 1 = todos em roda em volta do centro.
export function medir(pos, vel, n) {
  let ox = 0, oy = 0, oz = 0, vivos = 0;
  const c = [0, 0, 0];
  for (let i = 0; i < n; i++) {
    if (pos[i * 4 + 3] < 0) continue;
    vivos++;
    const m = Math.hypot(vel[i * 4], vel[i * 4 + 1], vel[i * 4 + 2]) || 1;
    ox += vel[i * 4] / m; oy += vel[i * 4 + 1] / m; oz += vel[i * 4 + 2] / m;
    for (let d = 0; d < 3; d++) c[d] += pos[i * 4 + d];
  }
  if (!vivos) return { ordem: 0, giro: 0 };
  const L = [0, 0, 0];
  for (let i = 0; i < n; i++) {
    if (pos[i * 4 + 3] < 0) continue;
    const r = [0, 1, 2].map((d) => pos[i * 4 + d] - c[d] / vivos), v = [0, 1, 2].map((d) => vel[i * 4 + d]), k = Math.hypot(...r) * Math.hypot(...v) || 1;
    L[0] += (r[1] * v[2] - r[2] * v[1]) / k; L[1] += (r[2] * v[0] - r[0] * v[2]) / k; L[2] += (r[0] * v[1] - r[1] * v[0]) / k;
  }
  return { ordem: Math.hypot(ox, oy, oz) / vivos, giro: Math.hypot(...L) / vivos };
}

// quem o boid enxerga (índices em P): a menos de R e dentro do ângulo de visão
export function quemVe(P, V, eu, p, m, dims, W) {
  const v = [V[eu * 4], V[eu * 4 + 1], V[eu * 4 + 2]], vm = Math.hypot(...v), r = [];
  for (let t = 0; t < P.length / 4; t++) {
    const d = [0, 1, 2].map((k) => { const x = P[t * 4 + k] - P[eu * 4 + k]; return p.volta && k < dims ? volta(x, W[k]) : x; }), dm = Math.hypot(...d);
    if (t !== eu && dm > 0 && dm < m.R && d[0] * v[0] + d[1] * v[1] + d[2] * v[2] >= m.cos * dm * vm) r.push(t);
  }
  return r;
}
