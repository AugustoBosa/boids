import MODELOS from './modelos/animais.json' with { type: 'json' };

// Animais do simulador. `anim`: [amplitude do nado, amplitude da asa, batidas (rad por segundo, inteiro), onda do corpo].
// corpo: comprimento em relação à medida padrão. lateral: no 2D aparece de lado (peixe); os outros, de cima.
// ambiente: 0 mar, 1 entardecer, 2 noite, 3 campo, 4 prancheta.
const T = (modelo, corpo, anim, lateral = false) => ({ modelo, corpo, anim, lateral });
export const ANIMAIS = {
  peixe: { ...T('peixe', 1.15, [0.16, 0, 9, 7], true), ambiente: 0, predador: T('tubarao', 5, [0.13, 0, 4, 5], true) },
  estorninho: { ...T('estorninho', 0.85, [0, 0.95, 11, 0]), ambiente: 1, predador: T('falcao', 2.4, [0, 0.45, 7, 0]) },
  morcego: { ...T('morcego', 0.8, [0, 1.05, 10, 0]), ambiente: 2, predador: T('falcao', 2.6, [0, 0.45, 7, 0]) },
  abelha: { ...T('abelha', 0.75, [0, 0.8, 37, 0]), ambiente: 3, predador: T('estorninho', 5, [0, 0.9, 9, 0]) },
  dardo: { ...T('dardo', 0.95, [0, 0, 1, 0]), ambiente: 4, predador: { ...T('dardo', 2.6, [0, 0, 1, 0]), cor: [1, 0.36, 0.42] } },
};
export const NOMES_ANIMAIS = Object.keys(ANIMAIS);

const prontos = {};
// malha de um nível de detalhe: 10 números por vértice (x y z peso, normal, cor)
export function malha(modelo, nivel) {
  return (prontos[modelo + nivel] ??= (() => {
    const { p, n, c, i } = MODELOS[modelo][nivel], total = p.length / 4, v = new Float32Array(total * 10);
    for (let k = 0; k < total; k++) {
      for (let d = 0; d < 4; d++) v[k * 10 + d] = d < 3 ? p[k * 4 + d] / 1000 : p[k * 4 + 3] / 1000;
      for (let d = 0; d < 3; d++) { v[k * 10 + 4 + d] = n[k * 3 + d] / 100; v[k * 10 + 7 + d] = c[k * 3 + d] / 255; }
    }
    return { v, i: new Uint32Array(i) };
  })());
}
