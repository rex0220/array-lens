import { arrowsAt, decibelsOf, emissionsOf, type Reading, readingOf, type State } from '../../engine';
import { beamAngleOf } from '../../explain';
import type { Text } from '../../text';
import { decibels, degrees, plainDegrees } from '../../text/format';

/** これより弱ければ、0 とみなす（強さの 100 万分の 1、−60 dB） */
const ZERO = 1e-6;

/** 計測（UI-09、4.10）。切り替えの間、向き・位相差・幅は、前と後を並べる */
export function MetersPanel({ state, text }: { readonly state: State; readonly text: Text }) {
  const t = text.meters;
  const { before, now } = emissionsOf(state);
  const [old, reading] = [before === null ? null : readingOf(before), readingOf(now)];
  const both = (write: (each: Reading) => string): readonly string[] => (old === null ? [write(reading)] : [`${write(old)} ${text.change}`, write(reading)]);
  const { strength } = arrowsAt(now, beamAngleOf(now));
  const rows: readonly (readonly [label: string, values: readonly string[]])[] = [
    [t.beam, both(({ main }) => (main.length === 0 ? text.none : text.both(main.map(degrees))))],
    [t.phase, both(({ phase }) => degrees(phase))],
    [t.width, both(({ width }) => (width === null ? text.unsure : plainDegrees(width)))],
    [t.side, [reading.side === null ? text.none : decibels(decibelsOf(reading.side.strength))]],
    [t.grating, [t.gratings[reading.grating]]],
    [t.look, [strength < ZERO ? t.zero : decibels(decibelsOf(strength))]],
  ];
  return (
    <section aria-label={t.title} className="meters-panel rounded-md border border-line bg-panel px-2.5 py-1.5">
      <dl className="meters">
        {rows.map(([label, values]) => (
          <div key={label} className="min-w-0">
            <dt className="truncate text-[0.71875rem] leading-4 text-muted">{label}</dt>
            {/* 前と後は、狭ければ 2 行に分ける */}
            <dd className="font-mono text-[0.84rem] leading-5 font-semibold tabular-nums">
              {values.map((value, index) => (
                <span key={index} className="whitespace-nowrap">
                  {index === 0 ? value : ` ${value}`}
                </span>
              ))}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
