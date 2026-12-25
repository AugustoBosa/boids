import * as THREE from 'three';
import { ANIMAIS, malha } from './animais.js';
import { capturadosEm, criarEstado, medidas, passo } from './boids.js';
import { createCamera } from './camera.js';
import { COMUM } from './cena.js';
import { MAX_PREDADORES, moverPredadores, registrar, tamanhoPredador } from './predadores.js';

// Motor de reserva, sem WebGPU: física em JS e desenho em WebGL (Three.js), com a mesma aparência e a mesma interface.
const VS = `${COMUM}
attribute vec4 q; attribute vec3 nor; attribute vec3 cor;
attribute vec4 iPos; attribute vec4 iVel; attribute float iId;
uniform mat4 vp; uniform vec4 anim; uniform vec4 corFixa; uniform float tam, tres, lateral, usaRumo, dalt, atraso; uniform int sel;
varying vec3 vN, vCor, vP; varying float vId, vMeu;
void main() {
  vMeu = gl_InstanceID == sel ? 1.0 : 0.0;
  vec3 f = normalize(iVel.xyz + vec3(1e-9, 0.0, 0.0));
  vec3 u = paraCima(f, iVel.w, lateral, tres);
  vec3 l = cross(f, u);
  vec3 m = deforma(q.xyz, q.w, iPos.w, iId, anim) * tam * (1.0 + 0.7 * vMeu);
  vec3 n = normalDe(nor, q.xyz, q.w, iPos.w, iId, anim);
  vP = iPos.xyz - iVel.xyz * atraso + f * m.x + u * m.y + l * m.z;
  vN = f * n.x + u * n.y + l * n.z;
  vCor = mix(mix(cor, corFixa.rgb, corFixa.a), rumo(f, tres, dalt) * (0.55 + 0.45 * dot(cor, vec3(0.34))), usaRumo);
  vId = iId;
  gl_Position = iPos.w < 0.0 ? vec4(2.0, 2.0, 2.0, 1.0) : vp * vec4(vP, 1.0); // capturado: fora da tela
  gl_Position.z = mix(gl_Position.z, -0.98 * gl_Position.w, 0.9 * vMeu);
}`;
const FS = `${COMUM}
uniform vec3 olho, frente; uniform float tres, amb, tempo, neblina, apaga;
varying vec3 vN, vCor, vP; varying float vId, vMeu;
void main() {
  vec3 o = tres > 0.5 ? normalize(olho - vP) : vec3(0.0, 0.0, 1.0);
  vec3 n = normalize(vN);
  if (dot(n, o) < 0.0) n = -n;
  vec3 c = pintar(mix(vCor, vec3(1.0, 0.66, 0.24), vMeu * 0.8), n, o, amb, vId) + vec3(0.30, 0.17, 0.04) * vMeu;
  float d = distance(olho, vP);
  gl_FragColor = vec4(mix(c, ceu(normalize(tres > 0.5 ? vP - olho : frente), amb, tempo), max(apaga, tres * neblina * (1.0 - exp(-max(d - 0.7, 0.0) * 0.42))) * (1.0 - vMeu)), 1.0);
}`;
const VS_FUNDO = `varying vec2 uv2; void main() { uv2 = position.xy; gl_Position = vec4(position.xy, 1.0, 1.0); }`;
const FS_FUNDO = `${COMUM}
uniform vec3 frente, dir, cima; uniform float amb, tempo; varying vec2 uv2;
void main() { gl_FragColor = vec4(ceu(normalize(frente + dir * uv2.x + cima * uv2.y), amb, tempo) + (acaso(gl_FragCoord.xy) - 0.5) / 200.0, 1.0); }`;

export function createCpuMotor(canvas, dims, W) {
  const is3d = dims === 3, gl = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
  gl.outputColorSpace = THREE.LinearSRGBColorSpace; // as cores já vêm prontas dos shaders
  gl.autoClear = false;
  const cam = createCamera(canvas, dims, W, false), nada = new THREE.Camera();
  const U = (o) => Object.fromEntries(Object.entries(o).map(([k, value]) => [k, { value }]));
  const comuns = U({ amb: 0, tempo: 0, olho: new THREE.Vector3(), tres: is3d ? 1 : 0, vp: new THREE.Matrix4(), neblina: 1, dalt: 0, apaga: 0, frente: new THREE.Vector3() });
  const mat = () => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, side: THREE.DoubleSide, uniforms: { ...comuns, ...U({ anim: new THREE.Vector4(), corFixa: new THREE.Vector4(), tam: 1, lateral: 0, usaRumo: 0, atraso: 0, sel: -1 }) } });
  const uFundo = { frente: comuns.frente, ...U({ dir: new THREE.Vector3(), cima: new THREE.Vector3() }), amb: comuns.amb, tempo: comuns.tempo };
  const cenaFundo = new THREE.Scene(), cena = new THREE.Scene();
  const tela = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ vertexShader: VS_FUNDO, fragmentShader: FS_FUNDO, uniforms: uFundo, depthTest: false, depthWrite: false }));
  tela.frustumCulled = false;
  cenaFundo.add(tela);
  const mBoid = new THREE.Mesh(new THREE.BufferGeometry(), mat()), mPred = new THREE.Mesh(new THREE.BufferGeometry(), mat());
  for (const m of [mBoid, mPred]) { m.frustumCulled = false; cena.add(m); }

  function montar(mesh, modelo, nivel, pos, vel, n) {
    const { v, i } = malha(modelo, nivel), b = new THREE.InterleavedBuffer(v, 10), g = new THREE.InstancedBufferGeometry();
    g.setAttribute('q', new THREE.InterleavedBufferAttribute(b, 4, 0));
    g.setAttribute('nor', new THREE.InterleavedBufferAttribute(b, 3, 4));
    g.setAttribute('cor', new THREE.InterleavedBufferAttribute(b, 3, 7));
    g.setIndex(new THREE.BufferAttribute(i, 1));
    g.setAttribute('iPos', new THREE.InstancedBufferAttribute(pos, 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('iVel', new THREE.InstancedBufferAttribute(vel, 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('iId', new THREE.InstancedBufferAttribute(Float32Array.from({ length: n }, (_, k) => ((k % 4096) * 0.618034) % 1), 1));
    g.instanceCount = n;
    mesh.geometry.dispose();
    mesh.geometry = g;
  }

  let e = criarEstado(1, dims, W), ms = 0, montado = '', lupa = null;
  const pPos = new Float32Array(MAX_PREDADORES * 4), pVel = new Float32Array(MAX_PREDADORES * 4), amostra = { n: 0, pos: null, vel: null, base: 0, passo: 0, lida: 0, visto: Infinity };
  const inicio = performance.now();

  function vista(c, w, h, neblina, apaga) {
    comuns.apaga.value = apaga;
    const m = c.matrixWorld.elements, pe = c.projectionMatrix.elements, V = (a) => new THREE.Vector3(...a);
    comuns.vp.value.copy(c.projectionMatrix).multiply(c.matrixWorldInverse);
    comuns.olho.value.set(m[12], m[13], m[14]);
    comuns.neblina.value = neblina;
    const R = is3d ? V([m[0], m[1], m[2]]) : V([1, 0, 0]), C = is3d ? V([m[4], m[5], m[6]]) : V([0, 1, 0]), Z = is3d ? V([m[8], m[9], m[10]]) : V([0, -0.3, 1]);
    uFundo.frente.value.copy(Z).negate();
    if (is3d) uFundo.frente.value.addScaledVector(R, pe[8] / pe[0]).addScaledVector(C, pe[9] / pe[5]);
    uFundo.dir.value.copy(R).multiplyScalar(is3d ? 1 / pe[0] : (0.42 * w) / h);
    uFundo.cima.value.copy(C).multiplyScalar(is3d ? 1 / pe[5] : 0.42);
    gl.clear();
    gl.render(cenaFundo, nada);
    gl.render(cena, nada);
  }
  function draw(p, foco) {
    const w = canvas.clientWidth || 1, h = canvas.clientHeight || 1, dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) { gl.setPixelRatio(dpr); gl.setSize(w, h, false); }
    cam.resize(w, h);
    cam.update();
    const animal = ANIMAIS[p.animal], m = medidas(p, e.n, dims, W), chave = `${p.animal} ${e.n > 1200 ? 1 : 0}`;
    if (montado !== chave || mBoid.geometry.attributes.iPos?.array !== e.pos) {
      montado = chave;
      montar(mBoid, animal.modelo, e.n > 1200 ? 1 : 0, e.pos, e.vel, e.n);
      montar(mPred, animal.predador.modelo, 0, pPos, pVel, MAX_PREDADORES);
    }
    p.predadores.forEach((o, k) => { pPos.set([...o.pos, o.fase], k * 4); pVel.set([...o.vel, o.rolo], k * 4); });
    mPred.geometry.instanceCount = p.predadores.length;
    mPred.visible = p.predadores.length > 0;
    for (const g of [mBoid.geometry, mPred.geometry]) for (const a of ['iPos', 'iVel']) g.attributes[a].needsUpdate = true;
    comuns.amb.value = animal.ambiente;
    comuns.tempo.value = p.paused ? 0 : (performance.now() - inicio) / 1000;
    comuns.dalt.value = p.daltonico ? 1 : 0;
    for (const [mesh, a, tam] of [[mBoid, animal, m.corpo * animal.corpo], [mPred, animal.predador, tamanhoPredador(p, m)]]) {
      const u = mesh.material.uniforms;
      u.anim.value.set(...a.anim); u.corFixa.value.set(...(a.cor ?? [0, 0, 0]), a.cor ? 1 : 0);
      u.tam.value = tam; u.lateral.value = a.lateral ? 1 : 0;
      u.sel.value = mesh === mBoid && foco ? p.sel : -1;
      u.usaRumo.value = mesh === mBoid && p.corRumo ? 1 : 0; u.atraso.value = mesh === mBoid ? p.atraso ?? 0 : 0;
    }
    // a lupa é desenhada no próprio canvas e copiada, antes do quadro principal
    if (lupa && foco && lupa.clientWidth) {
      const lw = Math.round(lupa.clientWidth * dpr), lh = Math.round(lupa.clientHeight * dpr);
      if (lupa.width !== lw || lupa.height !== lh) { lupa.width = lw; lupa.height = lh; }
      cam.mirarLupa(foco.pos, foco.R, lw / lh, m.corpo * animal.corpo);
      gl.setViewport(0, 0, lw / dpr, lh / dpr);
      vista(cam.lupa, lw, lh, 0.25, 0.5);
      lupa.getContext('2d').drawImage(canvas, 0, canvas.height - lh, lw, lh, 0, 0, lw, lh);
      gl.setViewport(0, 0, w, h);
    }
    vista(cam.camera, w, h, 1, 0);
  }

  return {
    gpu: false, cam, amostra,
    get ms() { return ms; },
    reset(p, semente) {
      e = criarEstado(p.count, dims, W, semente, p.roda);
      // teste do aparelho: bando amontoado, como depois de formado; espalhado, a conta sairia otimista
      if (p.denso) for (let i = 0; i < e.pos.length; i++) if (i % 4 < dims) e.pos[i] = W[i % 4] / 2 + (e.pos[i] - W[i % 4] / 2) * (dims === 3 ? 0.4 : 0.55);
    },
    async reduzir(n) {
      const a = e;
      e = { ...a, n, pos: new Float32Array(n * 4), vel: new Float32Array(n * 4) };
      for (let i = 0; i < n; i++) { const j = Math.floor((i * a.n) / n) * 4; e.pos.set(a.pos.subarray(j, j + 4), i * 4); e.vel.set(a.vel.subarray(j, j + 4), i * 4); }
      return capturadosEm(e.pos);
    },
    esperar: () => new Promise((r) => setTimeout(r)),
    frame(p, passos, foco) {
      const t0 = performance.now();
      const m = medidas(p, e.n, dims, W);
      amostra.n = e.n; amostra.pos = e.pos; amostra.vel = e.vel;
      e.aoCapturar = (k, id, pos) => registrar(p, k, id, pos);
      for (let k = 0; k < passos; k++) { passo(e, p); moverPredadores(p, amostra, m, dims, W); }
      draw(p, foco);
      if (passos) ms = (performance.now() - t0) / passos;
      return true;
    },
    async capturar(p, id) {
      if (id >= e.n || e.pos[id * 4 + 3] < 0) return null;
      const R = medidas(p, e.n, dims, W).R, idx = [id];
      for (let i = 0; i < e.n; i++) {
        let d2 = 0;
        for (let d = 0; d < dims; d++) { let x = Math.abs(e.pos[i * 4 + d] - e.pos[id * 4 + d]); if (p.volta) x = Math.min(x, W[d] - x); d2 += x * x; }
        if (i !== id && e.pos[i * 4 + 3] >= 0 && d2 < R * R) idx.push(i);
      }
      const junta = (v) => Float32Array.from(idx.flatMap((i) => [...v.subarray(i * 4, i * 4 + 4)]));
      return { P: junta(e.pos), V: junta(e.vel) };
    },
    ler: async () => ({ pos: e.pos, vel: e.vel }),
    usarLupa(cv) { lupa = cv; },
    dispose() { cam.dispose(); mBoid.geometry.dispose(); mPred.geometry.dispose(); gl.dispose(); },
  };
}
