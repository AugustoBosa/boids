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
- **Automatic amount:** a test of about one second when the simulator opens finds how many animals the device can handle. If it gets heavy later, the amount goes down without restarting.
- **Six languages** and an accessibility menu: color blind mode, more contrast and less motion.

If you change a force in `src/boids.js`, change it in `src/gpu/sim.js` too: both must give the same result.
