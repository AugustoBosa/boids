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
- **Predadores:** até 8, com regras próprias, captura e placar. Veja [Predadores](#predadores).
- **Quantidade automática:** um teste de cerca de um segundo, ao abrir o simulador, descobre quantos animais o aparelho aguenta. Se pesar depois, a quantidade diminui sem recomeçar.
- **Seis idiomas** e menu de acessibilidade: modo daltônico, mais contraste e menos movimento.

## Predadores

Cada predador repete quatro etapas: escolhe uma presa, persegue, captura (ou desiste) e descansa. Quem encostar na boca dele durante a perseguição sai do bando, mesmo sem ser a presa escolhida. Só um animal sai por investida.

| Regra | Padrão | Limites | O que muda |
| --- | --- | --- | --- |
| `velocidade` | 2 | 1 a 3 | Em relação à velocidade normal do bando |
| `agilidade` | 1 | 0,3 a 3 | Quão fechada é a curva |
| `visao` | 0,6 | 0,1 a 1,6 | Distância máxima para escolher uma presa |
| `folego` | 4 s | 1 a 15 | Tempo de perseguição antes de desistir |
| `descanso` | 3 s | 0,5 a 15 | Pausa depois de capturar ou desistir |
| `confusao` | 0,2 | 0 a 1 | Chance de captura por passo: `1 / (1 + 5 × confusao × vizinhas da presa)` |
| `alvo` | `perto` | `perto`, `isolada`, `qualquer` | Como escolhe a presa |

- **Na placa:** o passo dos boids confere o toque na boca e marca o capturado com `pos.w = -1`. O passo seguinte o tira da grade. A CPU move os predadores e lê as capturas alguns quadros depois.
- **No link:** `p` é o número de predadores. `x` leva as regras de cada um, na ordem da tabela, separadas por `_`; os predadores são separados por `!`. Só aparece se alguma regra mudou.
- **Comparação:** cada configuração do bando que roda 1 minuto da simulação entra na lista com as capturas por minuto. A lista guarda as 5 últimas. Mudar os predadores, o animal, o tamanho ou a quantidade limpa a lista.

## Onde fica cada coisa

| Arquivo | O que faz |
| --- | --- |
| `src/boids.js` | Física de referência (CPU), usada também pela lupa e pelo guia |
| `src/gpu/sim.js`, `src/gpu/render.js` | A mesma física e o desenho em WebGPU |
| `src/motorCpu.js` | Motor de reserva |
| `src/predadores.js` | Regras, movimento e registro das capturas, comum aos dois motores |
| `src/caca.ts`, `src/components/PlacarCaca.tsx` | Marcas da caça na cena e placar comparativo |
| `src/cena.js` | Céus, luz e animação dos corpos, comum aos dois motores |
| `src/params.js` | Formações, limites e link compartilhável |
| `src/lupa.ts`, `src/useSimulador.ts` | Lupa, laço principal, mouse, toque e teclado |

Mudou uma força ou a regra de captura em `boids.js`? Mude também em `gpu/sim.js`: os dois devem dar o mesmo resultado.

## Estado do projeto

Concluído em 25/12/2026. Ficou para uma versão futura, sem data:

- Conferir em celulares reais. Até aqui, só em tela de celular simulada.
- Conferir o visual do painel de predadores em inglês, espanhol, francês, alemão e italiano.
- Mostrar os predadores na prévia do link (`public/previa.jpg`).
