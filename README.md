# Array Lens

**How can an antenna steer its beam without moving?** — [日本語](README.ja.md)

Array Lens will be a browser teaching tool. You step the waves from a row of small antennas forward and back, and see how they add up to a beam. If each element sends its wave slightly shifted from its neighbor, the crests line up in one direction and cancel in others. Change the shift, and the beam turns while the antenna stays still. This is how radar, satellite links and 5G base stations can change direction so quickly. It is a sibling of [Z80 Lens](https://github.com/rex0220/z80-lens), which steps through a Z80 CPU one instruction at a time, [Watch Lens](https://github.com/rex0220/watch-lens), which steps through a mechanical watch one beat at a time, and [Engine Lens](https://github.com/rex0220/engine-lens), which steps through a gasoline engine.

> **Work in progress.** Only the calculation engine is finished. There is no page to open yet.

## What the engine does

- **Waves from 2 to 12 elements.** It adds up the wave from every element at any point in front of the antenna. You choose the spacing, and either the direction of the beam or the phase shift between neighbors.
- **A beam that turns at the speed of the wave.** When you switch direction, waves that have already left keep going the old way. The new beam grows outward from the antenna, one wavelength per period.
- **The reason for each direction.** For a chosen direction, it shows the wave from each element as an arrow and joins the arrows. They form a straight line where the beam is strong, and close into a loop where the waves cancel.
- **Beam readings.** It finds the direction and width of the main beam, the strongest side lobe, and any extra beam of the same strength (a grating lobe).
- **Forward and back.** You move by adding one element, or by 1/16 of a period. While the beam is switching, you can also move by a whole period. When you go back, every value is exactly as it was.

## Five experiments

Spacing is measured in wavelengths. 0° is straight ahead.

| Experiment | What happens |
|---|---|
| Straight ahead | 8 elements, spacing 0.5, no shift. The beam points to 0° and is 12.8° wide. The largest side lobes are 12.8 dB weaker |
| Turned to 30° | The same antenna with a shift of 90° between neighbors. The beam points to +30° and is 14.8° wide. Add the elements one at a time, and the beam grows stronger and narrower |
| Too far apart | 4 elements, spacing 1.2. **Beams of the same strength also appear at ±56.4°** |
| Silence straight ahead | 2 elements, spacing 0.5, shift 180°. The waves cancel at 0° and are strongest at ±90° |
| The moment of switching | 8 elements turn from 0° to 30°. After 8 periods, the beam has turned at 5 wavelengths from the antenna, but at 16 wavelengths it still points straight ahead |

## How this differs from a real antenna

- The waves spread over a flat surface, so they weaken with the square root of the distance. Real radio waves spread in three dimensions and weaken in proportion to the distance.
- Every element sends equally in all directions. The effect of elements on each other, polarization, reflections and reception are left out.
- The phase changes instantly. In a real antenna, the parts that shift the phase also take time.
- Apart from switching direction, a change of settings applies to the whole picture at once.

It does not reproduce a real product, and it is not a tool for designing antennas.

## Development

You need Node.js 22.12 or later (except 23 and 25).

```sh
npm install
npm run typecheck
npm run lint
npm test
```

The engine in `src/engine/` is TypeScript that uses neither the DOM nor any external package. The settings of the five experiments are in [`src/samples/`](src/samples/).

```ts
import { currentOf, emissionsOf, fieldAt, openSession, play, readingOf, STANDARD, startSwitch } from './src/engine';

const front = openSession(STANDARD); // 8 elements, half a wavelength apart, pointing straight ahead
const start = startSwitch(front, { by: 'angle', angle: 30 });
if (!start.ok) throw new Error(start.reason);

const state = currentOf(play(start.session, 8 * 64, 1)); // 8 periods later (64 ticks each)
fieldAt(state, 0, 16).mean; // average strength 16 wavelengths straight ahead: still strong
fieldAt(state, 0, 5).mean; // 5 wavelengths straight ahead: the beam has already turned away

const { before, now } = emissionsOf(state); // far from the antenna, before and after the switch
before && readingOf(before).main; // [0]
readingOf(now).main; // [30]
readingOf(now).width; // about 14.8 degrees
```

The [requirements](docs/requirements.md) and the [design](docs/architecture.md) are written in Japanese.

## License

[MIT](LICENSE)
