# The Car Game

Carreras arcade low poly con circuitos infinitos. Cada seed es una pista distinta y ganar depende solo de cómo conduces: no hay turbos, objetos ni rivales que se adapten a ti. Todos los coches corren exactamente igual.

Es un juego original: nombre, coches, mundos, modelos, música y sonidos están hechos desde cero en este repositorio y se generan por código, sin archivos de terceros salvo las fuentes (Lilita One y Nunito, licencia OFL).

## Jugar

| | Ordenador | Móvil |
| --- | --- | --- |
| Acelerar / frenar y marcha atrás | W, S o ↑, ↓ | Flechas de un lado |
| Girar | A, D o ←, → | Flechas del otro lado |
| Recolocarse en la pista | R | |
| Pausa | Esc o P | Botón de pausa |

Al girar, el coche derrapa un poco solo. Suelta la dirección o contravira para recuperarlo.

## Qué incluye

- **Nueve mundos**: Pradera Brisa, Cañón Cobre, Boca de Brasa, Pico Merengue, Bahía Papaya, Selva Tambor, Neón Distrito 9, Islas Algodón y Luna Queso. Cada uno cambia el trazado, los obstáculos, el terreno y el clima.
- **Circuitos por seed** con desniveles, puentes sobre la propia pista, atajos ocultos, rampas y saltos.
- **21 coches**: 3 desde el principio y 18 en la tienda, algunos con estela.
- **Minimapa** que se dibuja según avanzas; los atajos aparecen al encontrarlos.
- **Ciclo de día** entre carreras: unas 4 o 5 de día y 3 de noche, a veces con amanecer o atardecer.
- **Galería** con los mapas jugados, contrarreloj con medallas y fantasma, y carreras a medida (seed, rivales, vueltas y hora).
- **Editor de mapas**: dibuja el trazado, ajusta alturas, coloca objetos y pruébalo. Avisa si algo lo hace imposible.
- **Música generativa** sobre una base común que cambia con el mundo y la hora.

El progreso se guarda en el navegador. En Ajustes puedes copiarlo como código y llevarlo a otro dispositivo.

## Desarrollo

Necesita Node 22.

```sh
npm install
npm run dev      # servidor local
npm test         # generación, física, bots, validador y ciclo de día
npm run build    # deja el juego entero en dist/index.html
```

`dist/index.html` es un único archivo sin dependencias externas: se puede subir a cualquier alojamiento estático.

| Carpeta | Contenido |
| --- | --- |
| `src/track` | Generador, mundos, cintas de pista y validador |
| `src/game` | Física, bots, simulación, cámara y carrera |
| `src/world` | Terreno, decorado, clima, luz y partículas |
| `src/cars` | Catálogo y modelos |
| `src/audio` | Música y efectos |
| `src/ui` | Menús, controles, minimapa, galería y editor |

La simulación (`src/game/sim.js`) corre a 60 pasos por segundo y no depende del navegador. Los tests y el editor la usan para comprobar que un mapa se puede terminar.
