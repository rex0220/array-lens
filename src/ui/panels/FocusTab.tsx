import { useId, useRef } from 'react';
import { emissionsOf, leadsOf, RANGES } from '../../engine';
import { gatherOf } from '../../explain';
import type { Text } from '../../text';
import { decibels, fixed, sizeDegrees } from '../../text/format';
import { reachText } from '../../text/story';
import type { PlayerHandle } from '../hooks/use-player';
import { FAR } from '../model/player';
import { focusMarkOf } from '../model/plot';
import { Button } from './Button';
import { Slider } from './Slider';

/** 右の端が「遠く」 */
const RANGE = { ...RANGES.focus, max: FAR };
/** 値が無い所 */
const BLANK = '—';
/** これ以上の数は 4 桁になるので、棒の場所を、数の幅に合わせて分ける（layout.css） */
const LONG = 1000;

/** 集める（UI-23、9.6）。素子ごとに先に出す分と、集めないときとのくらべ。集められない間は、値の代わりに、そのわけを書く */
export function FocusTab({ player, act, text }: Pick<PlayerHandle, 'player' | 'act'> & { readonly text: Text }) {
  const t = text.focus;
  const { now } = emissionsOf(player.state);
  const { focus } = now.setting;
  const whys = player.whyNotFocus();
  const gather = gatherOf(now);
  const leads = leadsOf(now.setting);
  const most = Math.max(...leads);
  const noteAt = useId();
  const restore = useRef<HTMLButtonElement>(null);
  const [why] = whys;
  const mark = focusMarkOf(player.state);
  /** 集めないときと、いま */
  const pairs: readonly (readonly [label: string, before: string, now: string])[] = [
    [t.spot, gather === null ? BLANK : decibels(gather.before), gather === null ? BLANK : decibels(gather.now)],
    [t.away, gather === null ? BLANK : decibels(gather.now), gather === null ? BLANK : decibels(gather.before)], // ずっと遠くでは、ちょうど逆になる（PHY-15）
  ];
  /** いまだけ。出しているのが 1 個なら、どちらも無い */
  const sizes: readonly (readonly [label: string, value: string])[] = [
    [t.across, !gather?.depth ? BLANK : gather.across === null ? text.unsure : text.wavelengths(fixed(gather.across, 1))],
    [t.depth, !gather?.depth ? BLANK : t.range(...reachText(gather.depth))],
  ];
  /** 集められるようにする。押したボタンは無くなるので、キーボードの位置を移す */
  const fix = (go: () => void) => (): void => {
    go();
    restore.current?.focus();
  };
  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <Slider
          label={t.slider}
          range={RANGE}
          value={focus ?? FAR}
          written={focus === undefined ? text.far : text.wavelengths(String(focus))}
          isBlocked={whys.length > 0}
          className="min-w-[min(15rem,100%)] flex-1"
          onHold={() => act((p) => p.hold('focus'))}
          onSlide={(value) => act((p) => p.slide('focus', value))}
          onRelease={() => act((p) => p.release('focus'))}
        />
        <Button ref={restore} whyAt={focus === undefined ? noteAt : undefined} onClick={() => act((p) => p.restoreFar())}>
          {t.restore}
        </Button>
        {whys.includes('frequency') ? <Button onClick={fix(() => act((p) => p.restoreFrequency()))}>{text.frequency.restore}</Button> : null}
        {whys.includes('phase') ? <Button onClick={fix(() => act((p) => p.steerByAngle()))}>{t.byAngle}</Button> : null}
      </div>
      {why !== undefined ? (
        <p id={noteAt}>{t.why[whys.length > 1 ? 'both' : why]}</p>
      ) : (
        <div className="strength-values is-focus">
          <div>
            <ol aria-label={t.bars} className="strength-bars" data-long={most >= LONG}>
              {leads.map((lead, n) => (
                <li key={n} aria-label={t.bar(n, sizeDegrees(Math.round(lead)))} data-on={n < now.active}>
                  <i style={{ height: `${most === 0 ? 0 : (lead / most) * 100}%` }} />
                  <span aria-hidden="true">{Math.round(lead)}</span>
                </li>
              ))}
            </ol>
            <p id={noteAt}>{mark === null ? t.far : mark.spot === null ? t.near + text.gap + t.outside : t.near}</p>
          </div>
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
              {pairs.map(([label, before, after]) => (
                <tr key={label}>
                  <th scope="row">{label}</th>
                  <td>{before}</td>
                  <td>{after}</td>
                </tr>
              ))}
              {sizes.map(([label, value]) => (
                <tr key={label}>
                  <th scope="row">{label}</th>
                  <td colSpan={2}>{value}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
