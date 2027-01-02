import { useId, useRef } from 'react';
import { emissionsOf, RANGES } from '../../engine';
import { driftOf } from '../../explain';
import type { Text } from '../../text';
import { fixed, isTinyMove, percent } from '../../text/format';
import type { PlayerHandle } from '../hooks/use-player';
import { anglesText, levelText } from '../model/words';
import { Button } from './Button';
import { Slider } from './Slider';

/** 周波数（UI-16、6.6）。もとの周波数での向きと、いまの向きを並べる。集めている間は、値の代わりに、変えられないわけを書く（UI-23） */
export function FrequencyTab({ player, act, text }: Pick<PlayerHandle, 'player' | 'act'> & { readonly text: Text }) {
  const t = text.frequency;
  const { now } = emissionsOf(player.state);
  const { frequency = 0, focus } = now.setting;
  const { ratio, from, to, strength } = driftOf(now);
  const noteAt = useId();
  const restore = useRef<HTMLButtonElement>(null);
  const isKept = from.length > 0 && from.length === to.length;
  /** 動いた角度。小さすぎれば、解説の「ほとんど動きません」と同じに書く（2C-03） */
  const moved = (): string => (to.every((angle, i) => isTinyMove(from[i]!, angle)) ? t.tiny : anglesText(text, to.map((angle, i) => angle - from[i]!)));
  const rows: readonly (readonly [label: string, value: string])[] = [
    [t.from, anglesText(text, from)],
    [t.to, anglesText(text, to)],
    [t.moved, isKept ? moved() : text.unsure],
    [t.left, strength === null ? text.none : levelText(text, strength)],
  ];
  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <Slider
          label={t.slider}
          range={RANGES.frequency}
          value={frequency}
          written={percent(frequency)}
          className="min-w-[min(13rem,100%)] flex-1"
          isBlocked={focus !== undefined}
          onHold={() => act((p) => p.hold('frequency'))}
          onSlide={(value) => act((p) => p.slide('frequency', value))}
          onRelease={() => act((p) => p.release('frequency'))}
        />
        <Button ref={restore} whyAt={frequency === 0 ? noteAt : undefined} onClick={() => act((p) => p.restoreFrequency())}>
          {t.restore}
        </Button>
        {focus === undefined ? null : (
          <Button
            onClick={() => {
              act((p) => p.restoreFar());
              restore.current?.focus(); // このボタンは無くなる
            }}
          >
            {text.focus.restore}
          </Button>
        )}
      </div>
      <p id={noteAt}>{focus !== undefined ? t.focused : frequency === 0 ? t.same : t.ratio(fixed(ratio, 2), fixed(1 / ratio, 2))}</p>
      {focus !== undefined ? null : (
        <dl className="value-list">
          {rows.map(([label, value]) => (
            <div key={label}>
              <dt className="text-muted">{label}</dt>
              <dd className="text-right tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
      )}
      <p className="text-muted">{t.note}</p>
    </div>
  );
}
