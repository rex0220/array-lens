import { Fragment } from 'react';
import { arrowsAt, decibelsOf, emissionsOf, type Reading, readingOf, type State } from '../../engine';
import { type Look, seenOf } from '../../explain';
import type { Text } from '../../text';
import { chunks, decibels, degrees, plainDegrees } from '../../text/format';
import { anglesText, gratingText, levelText, phaseText } from '../model/words';

/** 計測（UI-09、4.10）。切り替えの間、向き・位相差・幅は、前と後を並べる */
export function MetersPanel({ state, look, text }: { readonly state: State; readonly look: Look; readonly text: Text }) {
  const t = text.meters;
  const { before, now } = emissionsOf(state);
  const [old, reading] = [before === null ? null : readingOf(before), readingOf(now)];
  const both = (write: (each: Reading) => string): string => (old === null ? write(reading) : `${write(old)} ${text.change} ${write(reading)}`);
  const { strength } = arrowsAt(now, seenOf(now, look).angle);
  const rows: readonly (readonly [label: string, value: string])[] = [
    [t.beam, both(({ main }) => anglesText(text, main))],
    [t.phase, before === null ? phaseText(text, now.setting) : both(({ phase }) => degrees(phase))],
    [t.width, both(({ width }) => (width === null ? text.unsure : plainDegrees(width)))],
    [t.side, reading.side === null ? text.none : decibels(decibelsOf(reading.side.strength))],
    gratingText(text, now, reading),
    [t.look, levelText(text, strength)],
  ];
  return (
    <section aria-label={t.title} className="meters-panel rounded-md border border-line bg-panel px-2.5 py-1.5">
      <dl className="meters">
        {rows.map(([label, value]) => (
          <div key={label} className="min-w-0">
            <dt className="truncate text-[0.71875rem] leading-4 text-muted">{label}</dt>
            {/* 狭ければ折り返す。数は、途中で折らない */}
            <dd className="font-mono text-[0.84rem] leading-5 font-semibold tabular-nums">
              {chunks(value).map((chunk, index) => (
                <Fragment key={index}>
                  {index === 0 ? null : ' '}
                  <span className={/\d/.test(chunk) ? 'whitespace-nowrap' : undefined}>{chunk}</span>
                </Fragment>
              ))}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
