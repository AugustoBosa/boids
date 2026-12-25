import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { menosMovimento } from './movimento.js';

// largura coberta pelo painel lateral (no celular ele é uma gaveta: 0)
export function larguraDoPainel(w) {
  const r = document.querySelector('.sim-painel:not(.recolhido)')?.getBoundingClientRect();
  return r && r.left > w / 2 ? w - r.left : 0;
}

// Câmera do simulador, comum aos dois desenhos. 2D: de cima, com aproximação. 3D: perspectiva + OrbitControls.
// `webgpu`: a profundidade vai de 0 a 1 (no WebGL, de −1 a 1).
export function createCamera(canvas, dims, W, webgpu) {
  const is3d = dims === 3, centro = new THREE.Vector3(W[0] / 2, W[1] / 2, is3d ? W[2] / 2 : 0);
  const mk = (c) => { if (webgpu) c.coordinateSystem = THREE.WebGPUCoordinateSystem; return c; };
  const camera = mk(is3d ? new THREE.PerspectiveCamera(50, 1, 0.01, 20) : new THREE.OrthographicCamera());
  const lupa = mk(is3d ? new THREE.PerspectiveCamera(36, 1, 0.01, 20) : new THREE.OrthographicCamera());
  const inicial = [W[0] * 0.5 + 0.35, W[1] * 0.62, W[2] * 0.5 + 1.75];
  let controls = null, seguindo = null, largura = 1, altura = 1, zoom = 1, livre = 1;
  const meio2d = [W[0] / 2, W[1] / 2]; // 2D: centro da vista
  if (is3d) {
    camera.position.set(...inicial);
    controls = new OrbitControls(camera, canvas);
    controls.target.copy(centro);
    controls.enableDamping = true;
    controls.enablePan = false;
    controls.minDistance = 0.12;
    controls.maxDistance = 3.4;
    controls.maxPolarAngle = 2.4;
    controls.autoRotate = !menosMovimento(); // gira devagar até alguém pegar a câmera
    controls.autoRotateSpeed = 0.5;
    controls.keyRotateSpeed = 8;
    controls.listenToKeyEvents(canvas);
    controls.addEventListener('start', () => { controls.autoRotate = false; });
  }
  const raio = new THREE.Raycaster(), ndc = new THREE.Vector2(), v = new THREE.Vector3();
  const meiaAltura = () => Math.max(W[1], W[0] / (livre / altura)) / 2 / zoom; // zoom 1: o mundo inteiro cabe na área livre

  const cam = {
    camera, lupa,
    get zoom() { return zoom; },
    get auto() { return !!controls?.autoRotate; },
    resize(w, h) {
      largura = w; altura = h;
      // desktop: centra a cena na área livre, à esquerda do painel
      const ocupado = larguraDoPainel(w);
      livre = w - ocupado;
      if (!is3d) return;
      camera.setViewOffset(w, h, ocupado / 2, 0, w, h);
      camera.aspect = w / h;
      camera.fov = w < h ? 74 : 50;
      camera.updateProjectionMatrix();
    },
    update() {
      if (is3d) {
        if (seguindo) controls.target.lerp(v.set(...seguindo), 0.12);
        controls.update();
        // seguindo: corta quem passa entre a câmera e o animal
        const perto = seguindo ? camera.position.distanceTo(controls.target) * 0.62 : 0.01;
        if (camera.near !== perto) { camera.near = perto; camera.updateProjectionMatrix(); }
      } else {
        if (seguindo) for (const d of [0, 1]) {
          const salto = seguindo[d] - meio2d[d];
          meio2d[d] += Math.abs(salto) > W[d] / 2 ? salto : salto * 0.12; // deu a volta no mundo: pula junto
        }
        const h = meiaAltura(), w = (h * livre) / altura;
        // não mostra além da borda do mundo
        meio2d[0] = w * 2 >= W[0] ? W[0] / 2 : Math.max(w, Math.min(W[0] - w, meio2d[0]));
        meio2d[1] = h * 2 >= W[1] ? W[1] / 2 : Math.max(h, Math.min(W[1] - h, meio2d[1]));
        Object.assign(camera, { left: meio2d[0] - w, right: meio2d[0] - w + (2 * h * largura) / altura, top: meio2d[1] + h, bottom: meio2d[1] - h, near: -1, far: 1 });
        camera.updateProjectionMatrix();
      }
      camera.updateMatrixWorld();
    },
    // câmera da lupa: corta quem está na frente e olha o boid na mesma direção da câmera principal; alcance = raio de visão
    mirarLupa(p, alcance, aspecto, corpo) {
      if (is3d) {
        const d = (alcance * 1.18) / Math.tan((18 * Math.PI) / 180);
        v.copy(camera.position).sub(controls.target).normalize();
        lupa.position.set(p[0], p[1], p[2]).addScaledVector(v, d);
        Object.assign(lupa, { near: Math.max(0.005, d - corpo * 1.3), far: d + alcance * 1.8, aspect: aspecto });
        lupa.lookAt(p[0], p[1], p[2]);
      } else Object.assign(lupa, { left: p[0] - alcance * 1.12 * aspecto, right: p[0] + alcance * 1.12 * aspecto, top: p[1] + alcance * 1.12, bottom: p[1] - alcance * 1.12, near: -1, far: 1 });
      lupa.updateProjectionMatrix();
      lupa.updateMatrixWorld();
    },
    // ponto do mundo sob o cursor. 3D: o ponto do raio da câmera mais perto do centro (ou do boid seguido)
    paraMundo(clientX, clientY) {
      const r = canvas.getBoundingClientRect(), u = (clientX - r.left) / r.width, t = (clientY - r.top) / r.height;
      if (!is3d) return [camera.left + u * (camera.right - camera.left), camera.top - t * (camera.top - camera.bottom), 0];
      raio.setFromCamera(ndc.set(u * 2 - 1, 1 - t * 2), camera);
      raio.ray.closestPointToPoint(controls.target, v);
      return [0, 1, 2].map((d) => Math.max(0, Math.min(W[d], v.getComponent(d))));
    },
    // mundo → pixels CSS (null: atrás da câmera). `qual`: camera ou lupa, com o tamanho do quadro dela
    paraTela(p, qual = camera, w = largura, h = altura) {
      v.set(p[0], p[1], p[2]).project(qual);
      return v.z > 1 ? null : [((v.x + 1) / 2) * w, ((1 - v.y) / 2) * h];
    },
    // pixels por unidade do mundo na profundidade de p
    escala(p, qual = camera, h = altura) {
      if (!is3d) return h / (qual.top - qual.bottom);
      const z = -v.set(p[0], p[1], p[2]).applyMatrix4(qual.matrixWorldInverse).z;
      return (h * qual.projectionMatrix.elements[5]) / 2 / Math.max(z, 0.01);
    },
    // boid sob o cursor: no 3D, entre os que estão a até `perto` da linha do cursor, o da frente
    escolher(clientX, clientY, pos, perto) {
      const w = cam.paraMundo(clientX, clientY), r2 = perto * perto;
      let melhor = -1, menor = Infinity;
      for (let i = 0; i * 4 < pos.length; i++) {
        let nota;
        if (is3d) {
          v.set(pos[i * 4], pos[i * 4 + 1], pos[i * 4 + 2]);
          const d2 = raio.ray.distanceSqToPoint(v);
          nota = d2 < r2 ? v.distanceTo(camera.position) - 100 : d2;
        } else nota = (pos[i * 4] - w[0]) ** 2 + (pos[i * 4 + 1] - w[1]) ** 2;
        if (nota < menor) { menor = nota; melhor = i; }
      }
      return melhor;
    },
    // durante o gesto de atrair ou assustar, a câmera não gira
    travar(sim) {
      if (!controls) return;
      controls.enabled = !sim;
      if (sim) controls.autoRotate = false;
    },
    // p: posição a acompanhar, ou null para soltar. `chegar`: aproxima ao começar
    seguir(p, chegar) {
      if (p && !seguindo && chegar) {
        if (is3d) {
          controls.autoRotate = false;
          v.copy(camera.position).sub(controls.target).setLength(chegar);
          controls.target.set(...p);
          camera.position.copy(controls.target).add(v);
        } else zoom = Math.max(zoom, 3.5);
      }
      seguindo = p;
    },
    get seguindo() { return !!seguindo; },
    reset() {
      seguindo = null;
      zoom = 1;
      if (!controls) return;
      camera.position.set(...inicial);
      controls.target.copy(centro);
      controls.autoRotate = !menosMovimento();
    },
    // f < 1 aproxima, f > 1 afasta. No 2D, em volta do ponto (clientX, clientY), se houver
    aproximar(f, clientX, clientY) {
      if (is3d) { camera.position.sub(controls.target).multiplyScalar(f).clampLength(0.12, 3.4).add(controls.target); return; }
      const antes = clientX === undefined ? null : cam.paraMundo(clientX, clientY);
      zoom = Math.max(1, Math.min(14, zoom / f));
      cam.update();
      if (!antes || seguindo) return;
      const depois = cam.paraMundo(clientX, clientY);
      meio2d[0] += antes[0] - depois[0]; meio2d[1] += antes[1] - depois[1];
      cam.update();
    },
    // Início: a câmera só gira sozinha; a página continua rolando por cima
    decorar() { if (controls) { controls.enabled = false; canvas.style.touchAction = 'pan-y'; } },
    get livre() { return livre; },
    dispose: () => controls?.dispose(),
  };
  return cam;
}
