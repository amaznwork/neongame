# NEON DROP

Juego arcade roguelike vertical (`9:16`) de física 2D construido con **Vite**, **React**, **TypeScript**, **HTML5 Canvas 2D** y **Web Audio API** procedural.

## Características

- **Estética Arcade Neón (9:16)**: Lienzo adaptado a `devicePixelRatio` sobre `#07070d`, cuadrícula dinámica que pulsa con el daño, estelas aditivas (`lighter`), explosiones de partículas, ondas expansivas, rayos encadenados, *screen shake*, *hitstop* de `25ms` y números flotantes con escala y color por combo.
- **Física 2D Propia (`src/game/PhysicsEngine.ts`)**: Simulación con 4 sub-pasos por frame, apuntado de un solo pulgar con trayectoria punteada real, watchdog anti-atasco (`0.6s`), límite de rendimiento móvil de 90 bolas con fusión a **Orbe Supernova** y control de velocidad `1x / 2x / 3x`.
- **Bucle Roguelike (`src/game/`)**: Jefes geométricos evolutivos, 5 tipos de clavijas (normal, bomba, portal `x2`, eléctrica y corrupta), 5 ranuras recolectoras (`x1`, `x2`, `x5`, `REBOTE`, `x2`), **14 reliquias acumulables** y progresión permanente en `localStorage` con Fragmentos de Neón.
- **Audio Procedural (`src/audio/SynthAudio.ts`)**: Web Audio API con escala pentatónica ascendente por combo, sub-graves en bombas, arcos eléctricos, láseres escalados por daño y acorde de oleada completada.

## Desarrollo local

```bash
npm install
npm run dev
```

## Build de producción (Vercel / GitHub)

```bash
npm run build
```
