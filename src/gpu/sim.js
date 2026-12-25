import { FISICA as F, MAX_FILA, medidas } from '../boids.js';

// Boids em WebGPU: a mesma conta de boids.js, com posições e velocidades sempre na placa. O desenho lê os mesmos buffers.
// Por passo, 5 despachos: limpar contagens → contar por célula → somar (prefixos) → espalhar → regras + mover.
// O espalhar reordena os boids por célula a cada passo: quem está perto no espaço fica perto na memória, e o cache aguenta 1 milhão.
// Capturado por um predador: pos.w = −1. O passo seguinte o deixa fora da grade, e os vivos ficam juntos no começo dos buffers.
// Fora do passo: `amostrar` copia 1.024 boids de id seguido (medidas do bando e alvo dos predadores) e `achar` + `coletar`, as vizinhas da lupa.
const WG = 256;
const AMOSTRA = 1024;
const MAX_CAPTURA = 4096;
const f = (v) => (Number.isInteger(v) ? `${v}.0` : `${v}`);

const WGSL = /* wgsl */ `
struct U {
  n: u32, dims: u32, passo: u32, volta: u32,
  cel: vec3u, nPred: u32,
  W: vec3f, R: f32,
  RS: f32, v0: f32, cosv: f32, g: f32,
  sep: f32, ali: f32, coe: f32, ruido: f32,
  medo: f32, meio: f32, abrigo: f32, cap: u32,
  ptr: vec3f, ptrR: f32,
  ptrS: f32, sel: u32, base: u32, _b: u32,
  pred: array<vec4f, 8>, // w: raio da boca; 0 = não está caçando
  boca: array<vec4f, 8>, // w: quanto cada vizinha confunde o bote
};
@group(0) @binding(0) var<uniform> u: U;
@group(0) @binding(1) var<storage, read_write> pos: array<vec4f>; // w: fase da asa ou da cauda
@group(0) @binding(2) var<storage, read_write> vel: array<vec4f>; // w: inclinação na curva
@group(0) @binding(3) var<storage, read_write> ids: array<u32>;
@group(0) @binding(4) var<storage, read_write> cellOf: array<u32>;
@group(0) @binding(5) var<storage, read_write> cnt: array<atomic<u32>>;
@group(0) @binding(6) var<storage, read_write> start: array<u32>;
@group(0) @binding(7) var<storage, read_write> spos: array<vec4f>;
@group(0) @binding(8) var<storage, read_write> svel: array<vec4f>;
@group(0) @binding(9) var<storage, read_write> sids: array<u32>;
@group(0) @binding(10) var<storage, read_write> amostra: array<vec4f>; // pos e vel alternados
@group(0) @binding(11) var<storage, read_write> alvo: array<vec4f, 2>; // pos e vel do boid da lupa
@group(0) @binding(12) var<storage, read_write> total_: array<atomic<u32>, 4>;
struct Captura { id: atomic<u32>, pos: vec4f }; // id + 1; 0 = boca livre
@group(0) @binding(13) var<storage, read_write> capturas: array<Captura, 8>;

const DT = ${f(F.DT)};
fn total() -> u32 { return u.cel.x * u.cel.y * u.cel.z; }
fn celula(p: vec3f) -> vec3u {
  let c = vec3u(clamp(floor(p / u.W * vec3f(u.cel)), vec3f(0.0), vec3f(u.cel) - 1.0));
  return vec3u(c.xy, select(0u, c.z, u.dims == 3u));
}
fn perto(d: vec3f) -> vec3f {
  if (u.volta == 0u) { return d; }
  return select(d, d - sign(d) * u.W, abs(d) > u.W * 0.5);
}
fn sorteio(id: u32, passo: u32) -> f32 {
  var x = id * 747796405u + passo * 2891336453u + 1u;
  x = ((x >> ((x >> 28u) + 4u)) ^ x) * 277803737u;
  return f32((x >> 22u) ^ x) / 4294967296.0;
}

@compute @workgroup_size(${WG}) fn limpar(@builtin(global_invocation_id) g: vec3u) {
  if (g.x < total()) { atomicStore(&cnt[g.x], 0u); }
}
@compute @workgroup_size(${WG}) fn contar(@builtin(global_invocation_id) g: vec3u) {
  if (g.x >= u.n || pos[g.x].w < 0.0) { return; }
  let q = celula(pos[g.x].xyz);
  let c = (q.z * u.cel.y + q.y) * u.cel.x + q.x;
  cellOf[g.x] = c;
  atomicAdd(&cnt[c], 1u);
}
// um grupo só: cada fio soma um trecho, o fio 0 soma os 256 parciais, cada fio escreve o seu
var<workgroup> parcial: array<u32, ${WG}>;
@compute @workgroup_size(${WG}) fn somar(@builtin(local_invocation_index) t: u32) {
  let T = total();
  let chunk = (T + ${WG - 1}u) / ${WG}u;
  let a = min(t * chunk, T);
  let b = min(a + chunk, T);
  var s = 0u;
  for (var c = a; c < b; c++) { s += atomicLoad(&cnt[c]); }
  parcial[t] = s;
  workgroupBarrier();
  if (t == 0u) {
    var acc = 0u;
    for (var k = 0u; k < ${WG}u; k++) { let v = parcial[k]; parcial[k] = acc; acc += v; }
    start[T] = acc;
  }
  workgroupBarrier();
  var acc = parcial[t];
  for (var c = a; c < b; c++) {
    let v = atomicLoad(&cnt[c]);
    start[c] = acc;
    atomicStore(&cnt[c], acc);
    acc += v;
  }
}
@compute @workgroup_size(${WG}) fn espalhar(@builtin(global_invocation_id) g: vec3u) {
  let i = g.x;
  if (i >= u.n || pos[i].w < 0.0) { return; }
  let s = atomicAdd(&cnt[cellOf[i]], 1u);
  spos[s] = pos[i];
  svel[s] = vel[i];
  sids[s] = ids[i];
}

var<private> N: f32; var<private> S: vec3f; var<private> A: vec3f; var<private> C: vec3f;
fn trecho(a: u32, b: u32, eu: u32, p: vec3f, v: vec3f, corte: f32) {
  if (a >= b) { return; }
  let salto = (b - a + u.cap - 1u) / u.cap; // fila cheia demais: amostra espaçada
  let w = f32(salto);
  let R2 = u.R * u.R;
  for (var t = a + eu % salto; t < b; t += salto) {
    let d = perto(spos[t].xyz - p);
    let d2 = dot(d, d);
    if (d2 == 0.0 || d2 >= R2) { continue; }
    let r = sqrt(d2);
    if (dot(d, v) < corte * r) { continue; } // atrás: ponto cego
    N += w;
    A += svel[t].xyz * w;
    C += d * w;
    if (r < u.RS) { S -= d * (w * (1.0 - r / u.RS) / r); }
  }
}
fn afastar(p: vec3f, o: vec3f, alcance: f32) -> vec4f {
  let d = perto(p - o);
  let r = length(d);
  if (r == 0.0 || r >= alcance) { return vec4f(0.0); }
  return vec4f(d / r, 1.0 - r / alcance);
}

fn apagar(i: u32) {
  pos[i] = vec4f(0.0, 0.0, 0.0, -1.0);
  vel[i] = vec4f(0.0);
  ids[i] = 0xffffffffu;
}

@compute @workgroup_size(${WG}) fn regras(@builtin(global_invocation_id) gid: vec3u) {
  let i = gid.x;
  if (i >= u.n) { return; }
  if (i >= start[total()]) { apagar(i); return; } // sobra dos capturados
  let p = spos[i].xyz;
  let v = svel[i].xyz;
  let g = u.g;
  N = 0.0; S = vec3f(0.0); A = vec3f(0.0); C = vec3f(0.0);
  let corte = u.cosv * length(v);
  let q = vec3i(celula(p));
  let K = vec3i(u.cel);
  let da = u.volta == 1u;
  let oz = select(0, 2, u.dims == 3u);
  for (var dz = -oz; dz <= oz; dz++) {
    var z = q.z + dz;
    if (z < 0 || z >= K.z) { if (!da) { continue; } z = (z + K.z) % K.z; }
    for (var dy = -2; dy <= 2; dy++) {
      var y = q.y + dy;
      if (y < 0 || y >= K.y) { if (!da) { continue; } y = (y + K.y) % K.y; }
      let b = (z * K.y + y) * K.x; // as células de uma fila são vizinhas na memória: um trecho só
      trecho(start[b + max(0, q.x - 2)], start[b + min(K.x - 1, q.x + 2) + 1], i, p, v, corte);
      if (da && q.x < 2) { trecho(start[b + K.x + q.x - 2], start[b + K.x], i, p, v, corte); }
      if (da && q.x + 2 >= K.x) { trecho(start[b], start[b + q.x + 3 - K.x], i, p, v, corte); }
    }
  }
  var t = vec3f(0.0);
  if (N > 0.0) { t = S * (g * u.sep) + (A / N - v) * (g * u.ali / u.v0) + C * (g * u.coe / u.R / N); }
  let tm = length(t);
  if (tm > g * ${f(F.AMAX)}) { t *= g * ${f(F.AMAX)} / tm; }
  var panico = 0.0;
  for (var k = 0u; k < u.nPred; k++) {
    let l = afastar(p, u.pred[k].xyz, u.medo);
    panico = max(panico, l.w);
    t += l.xyz * (l.w * g * ${f(F.FUGA)});
  }
  if (u.ptrS != 0.0) {
    let l = afastar(p, u.ptr, u.ptrR);
    if (l.w > 0.0) {
      if (u.ptrS > 0.0) { t -= l.xyz * (min(1.0, 3.0 * (1.0 - l.w)) * g * ${f(F.PONTEIRO)}); }
      else { panico = max(panico, l.w); t += l.xyz * ((0.4 + l.w) * g * ${f(F.PONTEIRO)}); }
    }
  }
  let tres = u.dims == 3u;
  let vale = select(vec3f(1.0, 1.0, 0.0), vec3f(1.0), tres);
  if (!da) {
    let e = (p * 2.0 / u.W - 1.0) * vale;
    let r = length(e);
    if (r > ${f(F.BORDA)}) { t -= e / r * (min(3.0, (r - ${f(F.BORDA)}) / ${f(1 - F.BORDA)}) * g * ${f(F.PAREDE)}); }
  }
  t -= (p - u.W * 0.5) / u.meio * vale * select(vec3f(1.0), vec3f(1.0, 0.3, 1.0), tres) * (g * u.abrigo);
  if (tres) { t.y -= v.y * ${f(F.NIVEL)}; }

  let id = sids[i];
  // encostou na boca de um predador que está caçando? Vizinhas confundem o bote. Um por investida.
  for (var k = 0u; k < u.nPred; k++) {
    if (afastar(p, u.boca[k].xyz, u.pred[k].w).w > 0.0 && sorteio(id + 104729u, u.passo) * (1.0 + 5.0 * u.boca[k].w * N) < 1.0
      && atomicCompareExchangeWeak(&capturas[k].id, 0u, id + 1u).exchanged) {
      capturas[k].pos = vec4f(p, 1.0);
      apagar(i);
      return;
    }
  }
  var nv = v + t * DT;
  if (u.ruido > 0.0) {
    let a = sorteio(id, u.passo) * 6.2831853;
    let z = select(0.0, sorteio(id + 7919u, u.passo) * 2.0 - 1.0, tres);
    let c = sqrt(1.0 - z * z);
    nv += vec3f(cos(a) * c, sin(a) * c, z) * (u.ruido * u.v0);
  }
  let vm = max(length(nv), 1e-9);
  let cruz = u.v0 * (1.0 + ${f(F.PANICO - 1)} * panico);
  let al = clamp(vm + (cruz - vm) * 2.0 * DT, ${f(F.VMIN)} * u.v0, u.v0 * (${f(F.VMAX)} + ${f(F.PANICO - F.VMAX)} * panico));
  nv *= al / vm;
  let lado = select((nv.y * t.x - nv.x * t.y) / al, (nv.x * t.z - nv.z * t.x) / (length(nv.xz) + 1e-9), tres);
  let rolo = svel[i].w + (clamp(lado / g, -1.0, 1.0) - svel[i].w) * 5.0 * DT;
  var np = p + nv * DT;
  if (da) { np -= floor(np / u.W) * u.W; } else {
    nv = select(select(nv, -abs(nv), np > u.W), abs(nv), np < vec3f(0.0));
    np = clamp(np, vec3f(0.0), u.W);
  }
  np *= vale;
  nv *= vale;
  pos[i] = vec4f(np, (spos[i].w + al / u.v0 * DT) % 6.2831853);
  vel[i] = vec4f(nv, rolo);
  ids[i] = id;
}

@compute @workgroup_size(${WG}) fn amostrar(@builtin(global_invocation_id) g: vec3u) {
  if (g.x >= u.n) { return; }
  let k = ids[g.x] - u.base; // o mesmo lugar é sempre o mesmo boid: o predador não perde a presa de vista
  if (k >= ${AMOSTRA}u) { return; }
  amostra[k * 2u] = pos[g.x];
  amostra[k * 2u + 1u] = vel[g.x];
}
@compute @workgroup_size(${WG}) fn achar(@builtin(global_invocation_id) g: vec3u) {
  if (g.x < u.n && ids[g.x] == u.sel) { alvo[0] = pos[g.x]; alvo[1] = vel[g.x]; }
}
@compute @workgroup_size(${WG}) fn coletar(@builtin(global_invocation_id) g: vec3u) {
  let i = g.x;
  if (i >= u.n || ids[i] == u.sel || pos[i].w < 0.0) { return; }
  let d = perto(pos[i].xyz - alvo[0].xyz);
  if (dot(d, d) >= u.R * u.R) { return; }
  let k = atomicAdd(&total_[0], 1u);
  if (k >= ${MAX_CAPTURA}u) { return; }
  amostra[k * 2u] = pos[i];
  amostra[k * 2u + 1u] = vel[i];
}
`;
const USADOS = {
  limpar: [0, 5], contar: [0, 1, 4, 5], somar: [0, 5, 6], espalhar: [0, 1, 2, 3, 4, 5, 7, 8, 9], regras: [0, 1, 2, 3, 6, 7, 8, 9, 13],
  amostrar: [0, 1, 2, 3, 10], achar: [0, 1, 2, 3, 11], coletar: [0, 1, 2, 3, 10, 11, 12],
};

export function createGpuSim(device, dims, W) {
  const B = GPUBufferUsage, STORAGE = B.STORAGE | B.COPY_DST | B.COPY_SRC;
  const modulo = device.createShaderModule({ code: WGSL });
  const pipe = Object.fromEntries(Object.keys(USADOS).map((e) => [e, device.createComputePipeline({ layout: 'auto', compute: { module: modulo, entryPoint: e } })]));
  const mk = (size, usage = STORAGE) => device.createBuffer({ size: Math.max(16, size), usage });
  const LER = B.COPY_DST | B.MAP_READ;
  const uBuf = mk(384, B.UNIFORM | B.COPY_DST), uData = new ArrayBuffer(384), uU = new Uint32Array(uData), uF = new Float32Array(uData);
  const amostra = mk(AMOSTRA * 32), leAmostra = mk(AMOSTRA * 32, LER);
  const captura = mk(MAX_CAPTURA * 32), alvo = mk(32), total = mk(16), leCaptura = mk(48 + MAX_CAPTURA * 32, LER);
  const bocas = mk(256), leBocas = mk(256, LER);
  let n = 0, passo = 0, buf = null, grupos = null, cnt = null, start = null, nCel = 0, lendo = false, sel = 0, vendo = false, houve = false;

  function ligar() {
    const r = { 0: uBuf, 1: buf.pos, 2: buf.vel, 3: buf.ids, 4: buf.cellOf, 5: cnt, 6: start, 7: buf.spos, 8: buf.svel, 9: buf.sids, 10: amostra, 11: alvo, 12: total, 13: bocas };
    grupos = Object.fromEntries(Object.keys(pipe).map((nome) => [nome, device.createBindGroup({
      layout: pipe[nome].getBindGroupLayout(0),
      entries: USADOS[nome].map((b) => ({ binding: b, resource: { buffer: nome === 'coletar' && b === 10 ? captura : r[b] } })),
    })]));
  }
  // parâmetros do passo; o grid só cresce (memória na medida do mundo)
  function escrever(p) {
    const m = medidas(p, n, dims, W), T = m.celulas[0] * m.celulas[1] * m.celulas[2];
    if (T > nCel) {
      cnt?.destroy(); start?.destroy();
      nCel = T; cnt = mk(T * 4); start = mk((T + 1) * 4);
      ligar();
    }
    const o = p.ponteiro;
    uU.set([n, dims, passo, p.volta ? 1 : 0, ...m.celulas, p.predadores.length]);
    uF.set([W[0], W[1], W[2], m.R, m.RS, m.v0, m.cos, m.v0 * F.K, p.separacao * F.SEP, p.alinhamento, p.coesao * F.COE, p.ruido * F.RUIDO, m.medo, m.meio, p.abrigo], 8);
    uU[23] = MAX_FILA[dims];
    uF.set(o ? [...o.pos, o.raio, o.sinal] : [0, 0, 0, 0, 0], 24);
    uU[29] = sel; uU[30] = amostras.base;
    p.predadores.forEach((q, k) => { uF.set([...q.pos, q.boca.raio], 32 + k * 4); uF.set([...q.boca.pos, p.caca[k].confusao], 64 + k * 4); });
    device.queue.writeBuffer(uBuf, 0, uData);
    return { gN: Math.ceil(n / WG), gT: Math.ceil(T / WG) };
  }
  function rodar(enc, lista) {
    const pass = enc.beginComputePass();
    for (const [nome, k] of lista) { pass.setPipeline(pipe[nome]); pass.setBindGroup(0, grupos[nome]); pass.dispatchWorkgroups(k); }
    pass.end();
  }

  const amostras = { n: 0, pos: new Float32Array(AMOSTRA * 4), vel: new Float32Array(AMOSTRA * 4), base: 0, passo: 0, lida: 0, visto: 0 };
  return {
    get count() { return n; },
    get buf() { return buf; },
    amostra: amostras,
    reset(count, estado) {
      if (buf) for (const b of Object.values(buf)) b.destroy();
      n = count;
      buf = { pos: mk(n * 16), vel: mk(n * 16), ids: mk(n * 4), cellOf: mk(n * 4), spos: mk(n * 16), svel: mk(n * 16), sids: mk(n * 4) };
      device.queue.writeBuffer(buf.pos, 0, estado.pos);
      device.queue.writeBuffer(buf.vel, 0, estado.vel);
      device.queue.writeBuffer(buf.ids, 0, Uint32Array.from({ length: n }, (_, i) => i));
      device.queue.writeBuffer(bocas, 0, new Uint32Array(64));
      amostras.n = amostras.base = 0;
      cnt?.destroy(); start?.destroy(); cnt = start = null; nCel = 0;
    },
    passo(p) {
      const { gN, gT } = escrever(p), enc = device.createCommandEncoder();
      p.predadores.forEach((o, k) => { houve = true; if (o.limpar) { o.limpar = false; device.queue.writeBuffer(bocas, k * 32, new Uint32Array(8)); } });
      rodar(enc, [['limpar', gT], ['contar', gN], ['somar', 1], ['espalhar', gN], ['regras', gN]]);
      device.queue.submit([enc.finish()]);
      amostras.passo = ++passo;
    },
    // quem foi capturado até aqui; a resposta chega alguns quadros depois, um aviso por boca ocupada
    verCapturas(aoCapturar) {
      if (vendo || !houve) return;
      vendo = true;
      const enc = device.createCommandEncoder(), origem = buf, ate = passo;
      enc.copyBufferToBuffer(bocas, 0, leBocas, 0, 256);
      device.queue.submit([enc.finish()]);
      leBocas.mapAsync(GPUMapMode.READ).then(() => {
        const bruto = leBocas.getMappedRange().slice(0), I = new Uint32Array(bruto), P = new Float32Array(bruto);
        leBocas.unmap();
        vendo = false;
        if (origem !== buf) return;
        for (let k = 0; k < 8; k++) if (I[k * 8]) aoCapturar(k, I[k * 8] - 1, P.subarray(k * 8 + 4, k * 8 + 7));
        amostras.visto = ate;
      }, () => {});
    },
    // pede uma amostra nova; chega alguns quadros depois em `amostra`. `vivos`: fração do bando que não foi capturada
    amostrar(p, vivos) {
      if (lendo || !n) return;
      lendo = true;
      const { gN } = escrever(p), enc = device.createCommandEncoder(), origem = buf, { base } = amostras, k = Math.min(n - base, AMOSTRA), feita = passo;
      enc.clearBuffer(amostra);
      rodar(enc, [['amostrar', gN]]);
      enc.copyBufferToBuffer(amostra, 0, leAmostra, 0, k * 32);
      device.queue.submit([enc.finish()]);
      leAmostra.mapAsync(GPUMapMode.READ).then(() => {
        const d = new Float32Array(leAmostra.getMappedRange());
        if (origem === buf) {
          let nela = 0;
          for (let i = 0; i < k; i++) {
            amostras.pos.set(d.subarray(i * 8, i * 8 + 4), i * 4); amostras.vel.set(d.subarray(i * 8 + 4, i * 8 + 8), i * 4);
            if (d[i * 8 + 4] || d[i * 8 + 5] || d[i * 8 + 6]) nela++; else amostras.pos[i * 4 + 3] = -1; // ninguém escreveu ali: capturado
          }
          amostras.n = k; amostras.lida = feita;
          // os predadores só escolhem presas da amostra: gasta demais, passa para o próximo trecho do bando
          if (nela < k * vivos * 0.5) { amostras.base = (base + AMOSTRA) % n; if (amostras.base < AMOSTRA) amostras.base = 0; amostras.n = 0; }
        }
        leAmostra.unmap();
        lendo = false;
      }, () => {});
    },
    // o boid `id` (índice 0 do resultado) e quem está ao alcance dele; uma captura por vez. null: os boids foram trocados
    async capturar(p, id) {
      const origem = buf;
      sel = id;
      const { gN } = escrever(p);
      device.queue.writeBuffer(total, 0, new Uint32Array(4));
      const enc = device.createCommandEncoder();
      rodar(enc, [['achar', gN], ['coletar', gN]]);
      enc.copyBufferToBuffer(total, 0, leCaptura, 0, 16);
      enc.copyBufferToBuffer(alvo, 0, leCaptura, 16, 32);
      enc.copyBufferToBuffer(captura, 0, leCaptura, 48, MAX_CAPTURA * 32);
      device.queue.submit([enc.finish()]);
      await leCaptura.mapAsync(GPUMapMode.READ);
      const bruto = leCaptura.getMappedRange(), k = Math.min(new Uint32Array(bruto, 0, 1)[0], MAX_CAPTURA) + 1;
      const d = new Float32Array(bruto.slice(16, 16 + k * 32)), P = new Float32Array(k * 4), V = new Float32Array(k * 4);
      leCaptura.unmap();
      for (let i = 0; i < k; i++) { P.set(d.subarray(i * 8, i * 8 + 4), i * 4); V.set(d.subarray(i * 8 + 4, i * 8 + 8), i * 4); }
      return buf === origem && id < n ? { P, V } : null;
    },
    // tudo de volta para a CPU, na ordem dos ids (capturados: w = −1): para achar o boid clicado e conferir contra boids.js
    async ler() {
      const enc = device.createCommandEncoder(), k = n, tmp = mk(k * 36, LER);
      enc.copyBufferToBuffer(buf.pos, 0, tmp, 0, k * 16);
      enc.copyBufferToBuffer(buf.vel, 0, tmp, k * 16, k * 16);
      enc.copyBufferToBuffer(buf.ids, 0, tmp, k * 32, k * 4);
      device.queue.submit([enc.finish()]);
      await tmp.mapAsync(GPUMapMode.READ);
      const bruto = tmp.getMappedRange(), P = new Float32Array(bruto, 0, k * 4), V = new Float32Array(bruto, k * 16, k * 4), I = new Uint32Array(bruto, k * 32, k);
      const pos = new Float32Array(k * 4), vel = new Float32Array(k * 4);
      for (let s = 3; s < k * 4; s += 4) pos[s] = -1;
      for (let s = 0; s < k; s++) if (I[s] < k) { pos.set(P.subarray(s * 4, s * 4 + 4), I[s] * 4); vel.set(V.subarray(s * 4, s * 4 + 4), I[s] * 4); }
      tmp.destroy();
      return { pos, vel };
    },
    dispose() {
      if (buf) for (const b of Object.values(buf)) b.destroy();
      for (const b of [uBuf, amostra, leAmostra, captura, alvo, total, leCaptura, bocas, leBocas, cnt, start]) b?.destroy();
    },
  };
}
