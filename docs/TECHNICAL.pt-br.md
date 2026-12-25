# Boids: documentação técnica
[![en](https://img.shields.io/badge/lang-en-red.svg)](TECHNICAL.md) [![pt-br](https://img.shields.io/badge/lang-pt--br-green.svg)](TECHNICAL.pt-br.md)

[Voltar ao README](../README.pt-br.md)

Cardumes, revoadas e enxames em 2D e 3D, a partir de três regras: separação, alinhamento e coesão.

**Abrir no navegador:** https://augustobosa.github.io/boids/

```
npm install
npm run dev      # abre o app
npm test         # física, link, modelos e traduções
npm run build    # gera dist/
```

- **GPU (WebGPU):** física, seleção de detalhe e desenho rodam na placa, com até 1.000.000 de animais. Sem WebGPU, usa o processador e WebGL, com até 5.000. `?cpu` força esse modo.
- **Animais:** sardinha, estorninho, morcego, abelha e seta, mais os predadores. Modelados com [Sculta](https://pypi.org/project/sculta/) em `scripts/animais.py`, que gera `src/modelos/animais.json` com três níveis de detalhe.
- **Lupa:** amplia um animal, mostra quem ele vê e a força de cada regra.
- **Quantidade automática:** um teste de cerca de um segundo, ao abrir o simulador, descobre quantos animais o aparelho aguenta. Se pesar depois, a quantidade diminui sem recomeçar.
- **Seis idiomas** e menu de acessibilidade: modo daltônico, mais contraste e menos movimento.

## Onde fica cada coisa

| Arquivo | O que faz |
| --- | --- |
| `src/boids.js` | Física de referência (CPU), usada também pela lupa e pelo guia |
| `src/gpu/sim.js`, `src/gpu/render.js` | A mesma física e o desenho em WebGPU |
| `src/motorCpu.js` | Motor de reserva |
| `src/cena.js` | Céus, luz e animação dos corpos, comum aos dois motores |
| `src/params.js` | Formações, limites e link compartilhável |
| `src/lupa.ts`, `src/useSimulador.ts` | Lupa, laço principal, mouse, toque e teclado |

Mudou uma força em `boids.js`? Mude também em `gpu/sim.js`: os dois devem dar o mesmo resultado.
