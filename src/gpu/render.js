import { ANIMAIS, malha } from '../animais.js';
import { COMUM, wgsl } from '../cena.js';
import { createCamera } from '../camera.js';
import { medidas } from '../boids.js';
import { MAX_PREDADORES, tamanhoPredador } from '../predadores.js';

// Desenho WebGPU: lê posições e velocidades direto dos buffers da simulação, sem passar pela CPU.
// Antes de desenhar, um despacho (`separar`) descarta quem está fora da tela e divide os boids em 3 listas pelo tamanho na
// tela: perto (~900 triângulos), médio (~170) e longe (~10). O desenho é indireto: a CPU nem sabe quantos há em cada lista.
const NIVEIS = 3, WG = 256;

const VISTA = /* wgsl */ `
struct V {
  vp: mat4x4f,
  olho: vec3f, tres: f32,
  luz: vec3f, amb: f32,
  dir: vec3f, neblina: f32,
  cima: vec3f, tempo: f32,
  anim: vec4f,
  cor: vec3f, usaCor: f32,
  tam: f32, proj: f32, minPx: f32, lateral: f32,
  rumo: f32, dalt: f32, n: u32, atraso: f32,
  tela: vec2f, sel: u32, apaga: f32, // boid da lupa (índice + 1) e quanto apagar os outros
};
@group(0) @binding(0) var<uniform> v: V;
@group(0) @binding(1) var<storage, read> pos: array<vec4f>;
@group(0) @binding(2) var<storage, read> vel: array<vec4f>;
`;
const SEPARAR = /* wgsl */ `${VISTA}
struct Args { idx: u32, inst: atomic<u32>, a: u32, b: u32, c: u32 };
@group(0) @binding(3) var<storage, read_write> perto: array<u32>;
@group(0) @binding(4) var<storage, read_write> medio: array<u32>;
@group(0) @binding(5) var<storage, read_write> longe: array<u32>;
@group(0) @binding(6) var<storage, read_write> args: array<Args, 3>;
@compute @workgroup_size(${WG}) fn separar(@builtin(global_invocation_id) g: vec3u) {
  let i = g.x;
  if (i >= v.n || pos[i].w < 0.0) { return; } // capturado
  let q = v.vp * vec4f(pos[i].xyz, 1.0);
  let folga = v.tam * v.proj / max(q.w, 0.001) / min(v.tela.x, v.tela.y) * 2.0;
  if (q.w <= 0.0 || abs(q.x) > q.w * (1.0 + folga) || abs(q.y) > q.w * (1.0 + folga) || q.z > q.w) { return; }
  let px = v.tam * v.proj / q.w;
  if (px > 64.0) { perto[atomicAdd(&args[0].inst, 1u)] = i; }
  else if (px > 16.0) { medio[atomicAdd(&args[1].inst, 1u)] = i; }
  else { longe[atomicAdd(&args[2].inst, 1u)] = i; }
}`;
const DESENHO = /* wgsl */ `${VISTA}${wgsl(COMUM)}
@group(0) @binding(3) var<storage, read> lista: array<u32>;
@group(0) @binding(4) var<storage, read> ids: array<u32>;
struct F { @builtin(position) clip: vec4f, @location(0) n: vec3f, @location(1) cor: vec3f, @location(2) p: vec3f, @location(3) id: f32, @location(4) @interpolate(flat) meu: f32 };
@vertex fn vsBoid(@builtin(instance_index) k: u32, @location(0) q: vec4f, @location(1) n: vec3f, @location(2) c: vec3f) -> F {
  let i = lista[k];
  let P = pos[i];
  let U = vel[i];
  let id = fract(f32(ids[i] % 4096u) * 0.618034); // cada boid tem tom e ritmo próprios
  let f = normalize(U.xyz + vec3f(1e-9, 0.0, 0.0));
  let u = paraCima(f, U.w, v.lateral, v.tres);
  let l = cross(f, u);
  let onde = P.xyz - U.xyz * v.atraso;
  let w = (v.vp * vec4f(onde, 1.0)).w;
  let meu = select(0.0, 1.0, ids[i] + 1u == v.sel);
  let tam = (1.0 + 0.7 * meu) * max(v.tam, v.minPx * w / v.proj); // longe demais: nunca menor que um ponto
  let m = deforma(q.xyz, q.w, P.w, id, v.anim) * tam;
  let nn = normalDe(n, q.xyz, q.w, P.w, id, v.anim);
  var o: F;
  o.p = onde + f * m.x + u * m.y + l * m.z;
  o.clip = v.vp * vec4f(o.p, 1.0);
  o.n = f * nn.x + u * nn.y + l * nn.z;
  o.cor = mix(mix(c, v.cor, v.usaCor), rumo(f, v.tres, v.dalt) * (0.55 + 0.45 * dot(c, vec3f(0.34))), v.rumo);
  o.id = id;
  o.meu = meu;
  o.clip.z *= 1.0 - 0.9 * meu; // o da lupa aparece mesmo atrás dos outros
  return o;
}
@fragment fn fsBoid(i: F) -> @location(0) vec4f {
  let olho = select(vec3f(0.0, 0.0, 1.0), normalize(v.olho - i.p), v.tres > 0.5);
  var n = normalize(i.n);
  if (dot(n, olho) < 0.0) { n = -n; } // asas e nadadeiras são finas: os dois lados
  var c = pintar(mix(i.cor, vec3f(1.0, 0.66, 0.24), i.meu * 0.8), n, olho, v.amb, i.id) + vec3f(0.30, 0.17, 0.04) * i.meu;
  let d = distance(v.olho, i.p);
  let fundo = ceu(select(normalize(v.luz), normalize(i.p - v.olho), v.tres > 0.5), v.amb, v.tempo);
  let longe = v.tres * v.neblina * (1.0 - exp(-max(d - 0.7, 0.0) * 0.42));
  c = mix(c, fundo, max(longe, v.apaga) * (1.0 - i.meu));
  return vec4f(c, 1.0);
}
struct T { @builtin(position) clip: vec4f, @location(0) uv: vec2f };
@vertex fn vsFundo(@builtin(vertex_index) k: u32) -> T {
  let p = vec2f(f32((k << 1u) & 2u), f32(k & 2u)) * 2.0 - 1.0;
  return T(vec4f(p, 1.0, 1.0), p);
}
@fragment fn fsFundo(i: T) -> @location(0) vec4f {
  // 'luz' = frente da câmera, 'dir' = direita e 'cima' = para cima, já na escala da tela
  let c = ceu(normalize(v.luz + v.dir * i.uv.x + v.cima * i.uv.y), v.amb, v.tempo);
  return vec4f(c + (acaso(i.clip.xy) - 0.5) / 200.0, 1.0);
}`;

export function createGpuRenderer(device, canvas, dims, W, sim) {
  const is3d = dims === 3, B = GPUBufferUsage, STORAGE = B.STORAGE | B.COPY_DST;
  const format = navigator.gpu.getPreferredCanvasFormat();
  const abrir = (cv) => { const c = cv.getContext('webgpu'); c.configure({ device, format, alphaMode: 'opaque' }); return c; };
  const contexto = abrir(canvas), cam = createCamera(canvas, dims, W, true);
  const mk = (size, usage = STORAGE) => device.createBuffer({ size: Math.max(16, size), usage });

  const mDes = device.createShaderModule({ code: DESENHO });
  const pSep = device.createComputePipeline({ layout: 'auto', compute: { module: device.createShaderModule({ code: SEPARAR }), entryPoint: 'separar' } });
  const comum = { multisample: { count: 4 }, layout: 'auto' };
  const pBoid = device.createRenderPipeline({
    ...comum, primitive: { topology: 'triangle-list', cullMode: 'none' },
    vertex: { module: mDes, entryPoint: 'vsBoid', buffers: [{ arrayStride: 40, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x4' }, { shaderLocation: 1, offset: 16, format: 'float32x3' }, { shaderLocation: 2, offset: 28, format: 'float32x3' }] }] },
    fragment: { module: mDes, entryPoint: 'fsBoid', targets: [{ format }] },
    depthStencil: { format: 'depth24plus', depthWriteEnabled: true, depthCompare: 'less' },
  });
  const pFundo = device.createRenderPipeline({
    ...comum, vertex: { module: mDes, entryPoint: 'vsFundo' }, fragment: { module: mDes, entryPoint: 'fsFundo', targets: [{ format }] },
    depthStencil: { format: 'depth24plus', depthWriteEnabled: false, depthCompare: 'always' },
  });

  const malhas = {};
  function geometria(modelo, nivel) {
    return (malhas[modelo + nivel] ??= (() => {
      const { v, i } = malha(modelo, nivel), g = { v: mk(v.byteLength, B.VERTEX | B.COPY_DST), i: mk(i.byteLength, B.INDEX | B.COPY_DST), n: i.length };
      device.queue.writeBuffer(g.v, 0, v);
      device.queue.writeBuffer(g.i, 0, i);
      return g;
    })());
  }

  // uma vista = câmera + tela: a principal e a da lupa
  function criarVista(ctx, cv) {
    const uBoid = mk(256, B.UNIFORM | B.COPY_DST), uPred = mk(256, B.UNIFORM | B.COPY_DST), args = mk(60, STORAGE | B.INDIRECT);
    let listas = null, de = null, gSep, gBoid, gPred, msaa = null, fundo = null;
    const gFundo = device.createBindGroup({ layout: pFundo.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uBoid } }] });
    const entradas = (lista) => lista.map((buffer, binding) => ({ binding, resource: { buffer } }));
    return {
      uBoid, uPred,
      desenhar(animal, nPred) {
        if (de !== sim.buf) {
          de = sim.buf;
          listas?.forEach((b) => b.destroy());
          listas = [0, 1, 2].map(() => mk(sim.count * 4));
          gSep = device.createBindGroup({ layout: pSep.getBindGroupLayout(0), entries: entradas([uBoid, de.pos, de.vel, ...listas, args]).filter((e) => e.binding !== 2) });
          gBoid = listas.map((l) => device.createBindGroup({ layout: pBoid.getBindGroupLayout(0), entries: entradas([uBoid, de.pos, de.vel, l, de.ids]) }));
          gPred = device.createBindGroup({ layout: pBoid.getBindGroupLayout(0), entries: entradas([uPred, pred.pos, pred.vel, pred.lista, pred.ids]) });
        }
        const w = cv.width, h = cv.height;
        if (msaa?.width !== w || msaa.height !== h) {
          msaa?.destroy(); fundo?.destroy();
          const base = { size: [w, h], sampleCount: 4, usage: GPUTextureUsage.RENDER_ATTACHMENT };
          msaa = device.createTexture({ ...base, format });
          fundo = device.createTexture({ ...base, format: 'depth24plus' });
        }
        const geo = [0, 1, 2].map((k) => geometria(animal.modelo, k));
        device.queue.writeBuffer(args, 0, Uint32Array.from(geo.flatMap((g) => [g.n, 0, 0, 0, 0])));
        const enc = device.createCommandEncoder(), c = enc.beginComputePass();
        c.setPipeline(pSep); c.setBindGroup(0, gSep); c.dispatchWorkgroups(Math.ceil(sim.count / WG));
        c.end();
        const r = enc.beginRenderPass({
          colorAttachments: [{ view: msaa.createView(), resolveTarget: ctx.getCurrentTexture().createView(), loadOp: 'clear', storeOp: 'discard' }],
          depthStencilAttachment: { view: fundo.createView(), depthClearValue: 1, depthLoadOp: 'clear', depthStoreOp: 'discard' },
        });
        r.setPipeline(pFundo); r.setBindGroup(0, gFundo); r.draw(3);
        r.setPipeline(pBoid);
        for (let k = 0; k < NIVEIS; k++) {
          r.setBindGroup(0, gBoid[k]); r.setVertexBuffer(0, geo[k].v); r.setIndexBuffer(geo[k].i, 'uint32');
          r.drawIndexedIndirect(args, k * 20);
        }
        if (nPred) {
          const g = geometria(animal.predador.modelo, 0);
          r.setBindGroup(0, gPred); r.setVertexBuffer(0, g.v); r.setIndexBuffer(g.i, 'uint32'); r.drawIndexed(g.n, nPred);
        }
        r.end();
        device.queue.submit([enc.finish()]);
      },
      dispose() { for (const b of [uBoid, uPred, args, msaa, fundo, ...(listas ?? [])]) b?.destroy(); },
    };
  }
  const pred = { pos: mk(MAX_PREDADORES * 16), vel: mk(MAX_PREDADORES * 16), lista: mk(MAX_PREDADORES * 4), ids: mk(MAX_PREDADORES * 4) };
  for (const b of [pred.lista, pred.ids]) device.queue.writeBuffer(b, 0, Uint32Array.from({ length: MAX_PREDADORES }, (_, i) => i));
  const principal = criarVista(contexto, canvas);
  let lupa = null; // { cv, vista }

  const dados = new Float32Array(64), dadosU = new Uint32Array(dados.buffer);
  function escrever(buffer, c, altura, animal, p, tam, extra) {
    const m = c.projectionMatrix.clone().multiply(c.matrixWorldInverse), e = c.matrixWorld.elements;
    const aspecto = extra.w / extra.h, pe = c.projectionMatrix.elements;
    dados.fill(0);
    dados.set(m.elements, 0);
    dados.set([e[12], e[13], e[14], is3d ? 1 : 0], 16);
    // base do fundo: no 3D, os raios da câmera; no 2D, uma vista fixa do mesmo ambiente
    const tx = is3d ? 1 / pe[0] : 0.42 * aspecto, ty = is3d ? 1 / pe[5] : 0.42, dx = is3d ? pe[8] / pe[0] : 0, dy = is3d ? pe[9] / pe[5] : 0;
    const R = is3d ? [e[0], e[1], e[2]] : [1, 0, 0], U = is3d ? [e[4], e[5], e[6]] : [0, 1, 0], Z = is3d ? [e[8], e[9], e[10]] : [0, -0.30, 1];
    dados.set([0, 1, 2].map((d) => -Z[d] + R[d] * dx + U[d] * dy), 20); dados[23] = ANIMAIS[p.animal].ambiente;
    dados.set(R.map((x) => x * tx), 24); dados[27] = extra.neblina;
    dados.set(U.map((x) => x * ty), 28); dados[31] = extra.tempo;
    dados.set(animal.anim, 32);
    dados.set(animal.cor ?? [0, 0, 0], 36); dados[39] = animal.cor ? 1 : 0;
    // proj: pixels por unidade do mundo a uma distância w (no 2D, w = 1)
    dados.set([tam, (altura * pe[5]) / 2, extra.minPx, animal.lateral ? 1 : 0], 40);
    dados.set([extra.rumo, p.daltonico ? 1 : 0, 0, extra.atraso], 44); dadosU[46] = sim.count;
    dados.set([extra.w, extra.h], 48); dadosU[50] = extra.sel + 1; dados[51] = extra.apaga;
    device.queue.writeBuffer(buffer, 0, dados);
  }

  const inicio = performance.now();
  return {
    cam,
    // foco: { pos, R } do boid da lupa
    draw(p, foco) {
      const dpr = Math.min(window.devicePixelRatio || 1, 2), w = Math.max(1, Math.round(canvas.clientWidth * dpr)), h = Math.max(1, Math.round(canvas.clientHeight * dpr));
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      cam.resize(canvas.clientWidth, canvas.clientHeight);
      cam.update();
      const animal = ANIMAIS[p.animal], m = medidas(p, sim.count, dims, W), tempo = p.paused ? 0 : (performance.now() - inicio) / 1000;
      const lista = p.predadores;
      if (lista.length) {
        device.queue.writeBuffer(pred.pos, 0, Float32Array.from(lista.flatMap((o) => [...o.pos, o.fase])));
        device.queue.writeBuffer(pred.vel, 0, Float32Array.from(lista.flatMap((o) => [...o.vel, o.rolo])));
      }
      const tamPred = tamanhoPredador(p, m);
      const vista = (v, c, largura, altura, neblina, minPx, apaga) => {
        const extra = { w: largura, h: altura, tempo, neblina, minPx, atraso: p.atraso ?? 0, rumo: p.corRumo ? 1 : 0, sel: foco ? p.sel : -1, apaga };
        escrever(v.uBoid, c, altura, animal, p, m.corpo * animal.corpo, extra);
        escrever(v.uPred, c, altura, animal.predador, p, tamPred, { ...extra, rumo: 0, atraso: 0, sel: -1, apaga: 0 });
        v.desenhar(animal, lista.length);
      };
      vista(principal, cam.camera, w, h, 1, 1.6 * dpr, 0);
      if (lupa && foco && lupa.cv.clientWidth) {
        const cv = lupa.cv, lw = Math.round(cv.clientWidth * dpr), lh = Math.round(cv.clientHeight * dpr);
        if (cv.width !== lw || cv.height !== lh) { cv.width = lw; cv.height = lh; }
        cam.mirarLupa(foco.pos, foco.R, lw / lh, m.corpo * animal.corpo);
        vista(lupa.vista, cam.lupa, lw, lh, 0.25, 0, 0.5);
      }
    },
    usarLupa(cv) {
      if (lupa?.cv === cv) return;
      lupa?.vista.dispose();
      lupa = cv ? { cv, vista: criarVista(abrir(cv), cv) } : null;
    },
    dispose() {
      cam.dispose(); principal.dispose(); lupa?.vista.dispose();
      for (const b of Object.values(pred)) b.destroy();
      for (const g of Object.values(malhas)) { g.v.destroy(); g.i.destroy(); }
      contexto.unconfigure();
    },
  };
}
