# Boids: technical documentation
[![en](https://img.shields.io/badge/lang-en-red.svg)](TECHNICAL.md) [![pt-br](https://img.shields.io/badge/lang-pt--br-green.svg)](TECHNICAL.pt-br.md)

[Back to README](../README.md)

Schools, flocks and swarms in 2D and 3D, from three rules: separation, alignment and cohesion.

**Open in the browser:** https://augustobosa.github.io/boids/

```
npm install
npm run dev      # opens the app
npm test         # physics, link, models and translations
npm run build    # writes dist/
```

- **GPU (WebGPU):** physics, level-of-detail selection and drawing run on the graphics card, with up to 1,000,000 animals. Without WebGPU it uses the processor and WebGL, with up to 5,000. `?cpu` forces that mode.
- **Animals:** sardine, starling, bat, bee and arrow, plus predators. Modeled with [Sculta](https://pypi.org/project/sculta/) in `scripts/animais.py`, which writes `src/modelos/animais.json` with three levels of detail.
- **Magnifier:** enlarges one animal and shows who it sees and the strength of each rule.
- **Predators:** up to 8, with their own rules, catches and scoreboard. See [Predators](#predators).
- **Automatic amount:** a test of about one second when the simulator opens finds how many animals the device can handle. If it gets heavy later, the amount goes down without restarting.
- **Six languages** and an accessibility menu: color blind mode, more contrast and less motion.

## Predators

Each predator repeats four stages: it picks a prey, chases it, catches it (or gives up) and rests. Whoever touches its mouth during the chase leaves the group, even if it was not the chosen prey. Only one animal leaves per chase.

| Rule | Default | Limits | What it changes |
| --- | --- | --- | --- |
| `velocidade` (speed) | 2 | 1 to 3 | Compared to the normal speed of the group |
| `agilidade` (agility) | 1 | 0.3 to 3 | How tight the turn is |
| `visao` (sight) | 0.6 | 0.1 to 1.6 | Maximum distance to pick a prey |
| `folego` (stamina) | 4 s | 1 to 15 | Chase time before giving up |
| `descanso` (rest) | 3 s | 0.5 to 15 | Break after catching or giving up |
| `confusao` (confusion) | 0.2 | 0 to 1 | Catch chance per step: `1 / (1 + 5 × confusao × neighbors of the prey)` |
| `alvo` (target) | `perto` | `perto` (closest), `isolada` (most isolated), `qualquer` (any) | How it picks the prey |

- **On the graphics card:** the boids step checks who touched the mouth and marks the caught one with `pos.w = -1`. The next step takes it out of the grid. The CPU moves the predators and reads the catches a few frames later.
- **In the link:** `p` is the number of predators. `x` holds the rules of each one, in the order of the table, separated by `_`; predators are separated by `!`. It only appears if a rule was changed.
- **Comparison:** each group setting that runs for 1 simulation minute goes into the list with its catches per minute. The list keeps the last 5. Changing the predators, the animal, the size or the amount clears the list.

## Where things are

| File | What it does |
| --- | --- |
| `src/boids.js` | Reference physics (CPU), also used by the magnifier and the guide |
| `src/gpu/sim.js`, `src/gpu/render.js` | The same physics and the drawing in WebGPU |
| `src/motorCpu.js` | Fallback engine |
| `src/predadores.js` | Rules, movement and catch records, shared by both engines |
| `src/caca.ts`, `src/components/PlacarCaca.tsx` | Hunting marks in the scene and comparison scoreboard |
| `src/cena.js` | Skies, light and body animation, shared by both engines |
| `src/params.js` | Formations, limits and shareable link |
| `src/lupa.ts`, `src/useSimulador.ts` | Magnifier, main loop, mouse, touch and keyboard |

If you change a force or the catch rule in `src/boids.js`, change it in `src/gpu/sim.js` too: both must give the same result.

## Project status

Finished on December 25, 2026. Left for a future version, with no date:

- Check on real phones. So far, only on a simulated phone screen.
- Check how the predators panel looks in English, Spanish, French, German and Italian.
- Show the predators in the link preview (`public/previa.jpg`).
