// Ritmo da simulação: quantos passos rodar em cada quadro. A velocidade muda os passos por segundo, nunca o
// tamanho do passo (dt): os padrões são os mesmos em 0,25x e em 10x.
export const VELOCIDADES = [0.25, 0.5, 0.75, 1, 1.5, 2, 3, 5, 7.5, 10];
export const PASSO_MS = 1000 / 60; // 60 passos/s em 1x, igual em telas de 60, 120 ou 144 Hz
const LENTO_MS = 40; // quadro mais demorado que isso: rodar menos passos no próximo

export function criarRitmo() {
  let acc = 0; // tempo de simulação ainda não gasto em passos
  let teto = 2; // máximo de passos por quadro: até 2 × velocidade, menos se a máquina não acompanha
  let desde = 0; // tempo desde o último quadro desenhado
  return {
    // passos deste quadro e a fração do próximo já decorrida. Abaixo de 1x, o desenho usa a fração para mostrar
    // a posição entre dois passos; a partir de 1x ela é sempre 1 (desenha o estado atual).
    quadro(ms, velocidade, pausado) {
      if (pausado) {
        desde = 0;
        return { passos: 0, fracao: velocidade < 1 ? Math.min(1, acc / PASSO_MS) : 1 };
      }
      teto = Math.min(teto, 2 * Math.max(1, velocidade));
      desde += ms;
      acc = Math.min(acc + ms * velocidade, (teto + 1) * PASSO_MS); // + 1: folga para quadros irregulares
      const passos = Math.min(Math.floor(teto), Math.floor(acc / PASSO_MS + 1e-9));
      return { passos, fracao: velocidade < 1 ? Math.max(0, Math.min(1, acc / PASSO_MS - passos)) : 1 };
    },
    // o quadro foi desenhado com esses passos (a GPU pode pular quadros: nada é gasto)
    feito(passos, velocidade) {
      acc = Math.max(0, acc - passos * PASSO_MS);
      teto = desde > LENTO_MS ? Math.max(2, teto * 0.7) : Math.min(2 * Math.max(1, velocidade), teto + 0.5);
      desde = 0;
    },
    // passo a passo: mostra o passo inteiro
    completar() { acc = PASSO_MS; },
  };
}
