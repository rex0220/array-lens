# Array Lens

**How can an antenna steer its beam without moving?** — [日本語](README.ja.md)

Array Lens is a browser teaching tool about antennas. You step the waves from a row of small antennas (elements) forward and back, and see how they add up to a beam. If each element sends its wave slightly shifted from its neighbor, the crests line up in one direction and cancel in others. Change the shift, and the beam turns while the antenna stays still. This is how radar, satellite links and 5G base stations can change direction so quickly. It is a sibling of [Z80 Lens](https://github.com/rex0220/z80-lens), which steps through a Z80 CPU one instruction at a time, [Watch Lens](https://github.com/rex0220/watch-lens), which steps through a mechanical watch one beat at a time, [Engine Lens](https://github.com/rex0220/engine-lens), which steps through an engine by crank angle, [Reactor Lens](https://github.com/rex0220/reactor-lens), which looks into a nuclear reactor, and [Acoustic Lens](https://github.com/rex0220/acoustic-lens), which looks into the sound of strings and pipes.

**Try it:** <https://rex0220.github.io/array-lens/>

![The screen 8.00 periods after switching direction. In the wave figure on the left, the new waves inside the dotted line head toward +30°, while the old waves outside it still head straight ahead. On the right are an explanation that waves that have already left cannot be bent, the pattern, the arrow sum and the part for switching](docs/images/switch-en.png)

## What you can do

- **Step forward and back.** `Step ▶` moves the waves by the `Section` you choose, such as 1/16 of a period, and `◀ Step Back` takes them back, with every value exactly as it was. `▶ Run` keeps them moving.
- **Add the elements one at a time.** `Start at 1` begins with waves that spread in circles. With each element you add, the waves gather and the beam gets narrower.
- **Steer the beam.** Move the `Target angle` or `Phase step` slider, and all the figures change together. You can choose 2 to 12 elements, 0.25 to 1.50 wavelengths apart.
- **Watch the waves travel.** Press `Switch and run`, and the waves that have already left keep going the old way. The new beam grows outward from the antenna, 1 wavelength per period.
- **Change the frequency.** Move the `Frequency` slider, and the beam shifts although the phase step stays the same. A dashed line on the pattern shows its shape at the original frequency.
- **Weaken the side lobes.** Use the `Edge strength` slider to make the elements at both ends weaker, and the waves that go out in directions other than the beam get weaker. In return, the beam gets wider and weaker.
- **Focus on a nearby spot.** Move the `Focus distance` slider away from `Far`, and the crests line up at one spot at the distance you choose. The waves get stronger there. In return, they get weaker very far away.
- **Read why it points that way.** The calculated values are turned into sentences that say why the crests line up, or why the waves cancel. The wave of each element is also shown as an arrow. Joined together, the arrows form a straight line where the waves are strong, and close into a loop where they cancel.
- **Compare three figures.** `Wave figure`, `Pattern` and `Arrow sum` always show the same settings at the same time.
- **Just watch.** Press `⛶ Just watch`, and the wave figure fills the whole page while the beam keeps changing direction.
- **Share it.** A link made with `Copy URL` opens the same settings at the same time, with the same view.
- **Read the guide.** The `?` at the top right opens a guide with first steps, the parts of the screen, the terms, where it is used, and what is calculated. Nothing stops while it is open.

You can switch the screen between English and Japanese.

## Eight experiments

When you choose an experiment, the figure that shows it best opens, and the explanation tells you what to look for. Spacing is measured in wavelengths at the original frequency. 0° is straight ahead.

| Experiment | What to look for |
|---|---|
| Straight ahead | 8 elements, spacing 0.50, no shift. The beam points to 0° and is 12.8° wide. The strongest side lobes are at −12.8 dB |
| Steer to 30° | The same antenna with a shift of 90° between neighbors. The beam points to +30° and is 14.8° wide. Add the elements one at a time, and the beam gets narrower |
| Spacing too wide | 4 elements, spacing 1.20. **Beams of the same strength also appear at ±56.4°** |
| Cancel the front | 2 elements, spacing 0.50, shift 180°. The waves cancel to 0 straight ahead and are strongest at ±90° |
| The moment it switches | 8 elements turn from 0° to 30°. After 8 periods, the beam has turned at 5 wavelengths from the antenna, but at 16 wavelengths it still points straight ahead |
| Change the frequency | 12 elements, spacing 0.45, beam at +45°. Raise the frequency by 20% without changing the phase step, and **the beam shifts to +36.1°** |
| Weaken the side lobes | The same 8 elements as “Straight ahead”. Lower the strength of the elements at both ends to 40%, and **the strongest side lobes drop from −12.8 dB to −25.1 dB**. In return, the beam widens from 12.8° to 15.3° and gets 3.6 dB weaker |
| Focus on a nearby spot | 12 elements, spacing 0.60, beam at 0°. Focus the waves 8 wavelengths from the antenna, and **the strength there rises from −10.0 dB to 0.0 dB, about 10 times**. In return, very far away, it drops from 0.0 dB to −10.0 dB |

![The screen of “Steer to 30°”, looking in a direction where the waves cancel out. On the left is the arrow sum toward +14.5°: 8 arrows each turn by 45° and make a loop back to where they started. On the right are an explanation that the waves cancel out in this direction, the wave figure, the pattern and the values](docs/images/arrows-en.png)

## Where it is used

Steering a beam by shifting waves is used in real equipment, too. What is the same is that shifting the waves, not moving the antenna, turns the beam. In ultrasound of the heart, focusing the waves on a nearby spot is the same, too. Real equipment is far more complex than this tool.

| Where it is used | What it does | How it differs from this tool | Source |
|---|---|---|---|
| Mobile phone base stations (high 5G frequencies) | Send narrow beams toward set directions in turn, to find which direction gets through well | The elements are placed in rows and columns. Reflections from buildings and so on are not calculated here | M. Giordani et al., “[A Tutorial on Beam Management for 3GPP NR at mmWave Frequencies](https://arxiv.org/abs/1804.01908v2)” (2019) |
| Ground antennas for satellites | Keep a beam on a satellite as it moves across the sky | When a real flat antenna stays still, the farther the beam is steered from straight ahead, the weaker it gets, even at the same total power. Here, it only gets wider, not weaker. Some antennas are moved mechanically instead, and some use the two methods together | G. Amendola et al., “[Low-Earth Orbit User Segment in the Ku and Ka-Band](https://doi.org/10.1109/MMM.2022.3217961)”, IEEE Microwave Magazine (2023) |
| Weather radar | Scans rain clouds from bottom to top in a short time | To face left or right, the radar in the source is turned mechanically. From the waves it receives, many narrow beams are worked out by calculation | H. Hanado et al., “[Development of Multi-Parameter Phased Array Weather Radar (MP-PAWR)](https://www.nict.go.jp/publication/shuppan/kihou-journal/houkoku65-1_HTML/2019R-02-01%2803%29.pdf)”, NICT (2019, in Japanese) |
| Ultrasound of the heart | Looks at a wide, fan-shaped area through the narrow gap between the ribs | It uses sound, not radio waves. Both to steer and to focus, the waves are delayed by a set time, not shifted by a set angle. The picture is made from the sound that comes back | “[Sector scan](https://studmed.uio.no/elaring/fag/ultralyd/en/teknologi/org/sektorskan.html)”, a teaching page of the University of Oslo, and J. A. Kisslo et al., “[Dynamic cardiac imaging using a focused, phased-array ultrasound system](https://pubmed.ncbi.nlm.nih.gov/879196/)”, The American Journal of Medicine (1977) |

Receiving is not calculated here. For the same antenna with no electronics in it, the directions where it sends strongly are also the directions where it is sensitive when receiving. This, and placing elements in rows and columns, are from A. B. Smolders et al., “[Modern Antennas and Microwave Circuits](https://arxiv.org/abs/1911.08484v5)” (January 2022 version).

The guide behind the `?` at the top right also says which experiment to try for each of these, and lists experiments by the problems that real antennas have.

## How this differs from a real antenna

- The waves are calculated as spreading over a flat plane, so their amplitude falls with the square root of the distance. Real radio waves spread in all directions of space, and fall with the distance.
- In the wave figure, the loss with distance is made up for, so that you can see the beam far away too. Very near an element, the color stops at its deepest.
- Every element sends equally in all directions. The effect of elements on each other, polarization, reflection and receiving are left out.
- A beam of the same shape also goes out behind. The figures show only the front.
- The phase changes in an instant. In a real antenna, the parts that shift the phase also take a little time.
- Apart from switching direction, a change of settings changes the whole figure at once.
- The phase step and the strength of the elements stay the same when the frequency changes. In a real antenna, they change a little.
- Only 1 frequency is sent at a time. A signal for communication covers a range of frequencies, so in a real antenna, the shift of the beam matters more when it is steered far to the side or when the antenna is large. If each wave is delayed by a set time, instead of being shifted by a set angle, the direction does not depend on the frequency. That method is not calculated.
- The strength and the phase step of each element are taken to be set exactly as chosen. In a real antenna, there are small errors, so the side lobes do not get as weak as calculated.
- You cannot set the strength of the elements one at a time. You choose only the `Edge strength`, and the other elements get smoothly stronger toward the middle.
- Lowering the `Edge strength` also lowers the total power sent to the elements. With 8 elements and an edge strength of 40%, it is 49% of what it is with every element at 100%. This is most of the reason why the beam gets weaker. Compared at the same total power, the beam gets only about 0.5 dB weaker (for radio waves that spread in all directions of space, at a spacing of 0.50).
- When the waves are focused nearby, too, the loss with distance is made up for before comparing strengths. Without that, the strongest place is usually nearer than the focus.
- Only nearby spots can be focused on. The wider the array, the farther away it can focus. The elements stand in a single row, so the waves do not gather in the direction perpendicular to the figure.
- While the waves are focused, the pattern and the arrow sum leave out that each wave weakens by a slightly different amount. The wave figure includes it, so weak waves may be left even in a direction where the arrow sum shows that they cancel out.
- The screen is slowed down enormously. For radio waves at 10 GHz, 1 period is 0.1 nanoseconds and 1 wavelength is about 3 cm.

It does not reproduce a real product, and it is not a tool for designing antennas. Everything that moves on the screen and every value comes from one and the same calculation.

Everything runs in your browser, and your settings are not sent to a server. Only your choice of language is remembered in the browser. It has been tested in Chrome on macOS.

## Sources

| Value | Source |
|---|---|
| Speed of light, 299,792,458 m/s | [The International System of Units (SI)](https://www.bipm.org/en/publications/si-brochure), 9th edition, BIPM. Used to work out the length of 1 wavelength at 10 GHz |
| That the phase step does not depend on the frequency, and how the beam shifts when the frequency changes | A. B. Smolders, H. J. Visser and U. Johannsen, [Modern Antennas and Microwave Circuits](https://arxiv.org/abs/1911.08484v5), January 2022 version, section 6.5.2. The same formula is used here |
| How the strength of each element is set when the ones at both ends are weakened, and that the beam gets wider as the side lobes get weaker | The same textbook as above, section 6.1.5. The cosine-squared form (m = 2) of formula 6.18 is used here |
| How to compare at the same total power, what small errors in strength and phase do to the side lobes, and why the strength of the side lobes guides a design | The same textbook as above, sections 6.1.6, 6.5.3 and 2.4 |
| That nearby, you can choose the distance as well as the direction, and focus the waves on one spot | H. Zhang et al., “[6G Wireless Communications: From Far-field Beam Steering to Near-field Beam Focusing](https://arxiv.org/abs/2203.13035v3)” (version 3, December 2022), section III-A. That a wider array can focus farther away follows from formula 2.4 of the same textbook as above |
| 0.05 wavelengths (at the original frequency) added to the distance on top of an element | A **placeholder value**, chosen for the look of the figure and not measured on a real antenna |

## Development

You need Node.js 22.12 or later (except 23 and 25).

```sh
npm install
npm run dev        # the screen, for development
npm run typecheck
npm run lint
npm test
npm run build
```

The calculation in `src/engine/` is TypeScript that uses neither the DOM nor any outside library, so it also runs in Node.js. The settings of the eight experiments are in [`src/samples/`](src/samples/).

```ts
import { currentOf, emissionsOf, fieldAt, openSession, play, readingOf, STANDARD, startSwitch } from './src/engine';

const front = openSession(STANDARD); // 8 elements, half a wavelength apart, pointing straight ahead
const start = startSwitch(front, { by: 'angle', angle: 30 });
if (!start.ok) throw new Error(start.reason);

const state = currentOf(play(start.session, 8 * 64, 1)); // 8 periods later (64 ticks each)
console.log(fieldAt(state, 0, 16).mean); // average strength 16 wavelengths straight ahead: still strong
console.log(fieldAt(state, 0, 5).mean); // 5 wavelengths straight ahead: the beam has already turned away

const { before, now } = emissionsOf(state); // far from the antenna, before and after the switch
console.log(before && readingOf(before).main); // [0]
console.log(readingOf(now).main); // [30]
console.log(readingOf(now).width); // about 14.8 degrees
```

After `npm install`, save this example as `example.ts` next to `package.json` to run it with Node.js 24. The imports inside `src/` leave out file extensions, so `hooks.mjs` is needed to fill them in.

```sh
node --import ./prototypes/phase1/hooks.mjs example.ts
```

The requirements are in [docs/requirements.md](docs/requirements.md) and the design is in [docs/architecture.md](docs/architecture.md). They are both in Japanese.

## License

[MIT](LICENSE). The licenses of the bundled libraries are on the site ([React](https://rex0220.github.io/array-lens/third-party-licenses.md), [Tailwind CSS](https://rex0220.github.io/array-lens/tailwindcss-license.txt)).
