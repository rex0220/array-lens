import { useId } from 'react';
import { emissionsOf, RANGES, strengthsOf } from '../../engine';
import { type Levels, taperOf } from '../../explain';
import type { Text } from '../../text';
import { decibels, plainDegrees, plainPercent } from '../../text/format';
import type { PlayerHandle } from '../hooks/use-player';
import { Button } from './Button';
import { Slider } from './Slider';

/** 強さ（UI-20、7.6）。素子ごとの強さと、どの素子も 100% のときとのくらべ */
export function StrengthTab({ player, act, text }: Pick<PlayerHandle, 'player' | 'act'> & { readonly text: Text }) {
  const t = text.strength;
  const { now } = emissionsOf(player.state);
  const { edge = 100, elements } = now.setting;
  const noteAt = useId();
  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <Slider
          label={t.slider}
          range={RANGES.edge}
          value={edge}
          written={plainPercent(edge)}
          className="min-w-[min(13rem,100%)] flex-1"
          onHold={() => act((p) => p.hold('edge'))}
          onSlide={(value) => act((p) => p.slide('edge', value))}
          onRelease={() => act((p) => p.release('edge'))}
        />
        <Button whyAt={edge === 100 ? noteAt : undefined} onClick={() => act((p) => p.restoreEdge())}>
          {t.restore}
        </Button>
      </div>
      <div className="strength-values">
        <div>
          <ol aria-label={t.bars} className="strength-bars">
            {strengthsOf(now.setting).map((strength, n) => (
              <li key={n} aria-label={t.bar(n, plainPercent(strength * 100))} data-on={n < now.active}>
                <i style={{ height: `${strength * 100}%` }} />
                <span aria-hidden="true">{Math.round(strength * 100)}</span>
              </li>
            ))}
          </ol>
          <p id={noteAt}>{edge === 100 ? t.even : elements === 2 ? t.pair : t.shape(plainPercent(edge))}</p>
        </div>
        <Comparison {...taperOf(now)} text={text} />
      </div>
    </div>
  );
}

/** どの素子も 100% のときと、いま */
function Comparison({ even, now, text }: { readonly even: Levels; readonly now: Levels; readonly text: Text }) {
  const t = text.strength;
  const level = (each: number | null): string => (each === null ? text.none : decibels(each));
  const rows: readonly (readonly [label: string, write: (each: Levels) => string])[] = [
    [t.beam, ({ beam }) => level(beam)],
    [t.width, ({ width }) => (width === null ? text.unsure : plainDegrees(width))],
    [t.side, ({ side }) => level(side)],
    [t.gap, ({ beam, side }) => (beam === null || side === null ? '—' : decibels(side - beam))],
  ];
  return (
    <table className="each-table">
      <thead>
        <tr>
          <td />
          {t.columns.map((column) => (
            <th key={column} scope="col">
              {column}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map(([label, write]) => (
          <tr key={label}>
            <th scope="row">{label}</th>
            <td>{write(even)}</td>
            <td>{write(now)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
