import { type ReactNode, useState } from 'react';
import { arrowsAt, emissionsOf, phaseOf, readingOf, type Setting, type State } from '../../engine';
import { lackOf, seenOf, unwrappedPhaseOf } from '../../explain';
import { TABS, type View } from '../../share/view';
import type { Text } from '../../text';
import { degrees, fixed } from '../../text/format';
import type { PlayerHandle } from '../hooks/use-player';
import { anglesText, peakText, whenAll } from '../model/words';
import { Segments } from './Button';
import { FocusTab } from './FocusTab';
import { FrequencyTab } from './FrequencyTab';
import { Panel } from './Panel';
import { StrengthTab } from './StrengthTab';
import { SwitchTab } from './SwitchTab';

/** 切り替える先の角度の、初めの値（4.10） */
const FIRST_TARGET = -30;

interface ValuesPanelProps extends Pick<PlayerHandle, 'player' | 'act'> {
  readonly view: View;
  readonly onView: (change: Partial<View>) => void;
  readonly text: Text;
}

/** 詳しい値（UI-09、4.10）。切り替えの間は、後の向きの値を出し、そう断る */
export function ValuesPanel({ player, act, view, onView, text }: ValuesPanelProps) {
  const t = text.values;
  const { tab } = view;
  const { state } = player;
  /** 切り替える先の角度。欄を替えても、実験を選んでも、残す */
  const [target, setTarget] = useState(FIRST_TARGET);
  const choose = (key: View['tab']): void => {
    // つまみが画面から消えると、離したことが届かない（6.6・7.6）
    if (tab === 'freq' && key !== 'freq') act((p) => p.release('frequency'));
    if (tab === 'edge' && key !== 'edge') act((p) => p.release('edge'));
    if (tab === 'focus' && key !== 'focus') act((p) => p.release('focus'));
    onView({ tab: key });
  };
  return (
    <Panel title={t.title} area="values" scrolls tools={<Segments label={t.title} current={tab} choices={TABS.map((key) => ({ key, label: t.tabs[key] }))} onChoose={choose} />}>
      <div className="text-[0.8125rem] leading-5">
        {/* 切り替えの間は、集めていないので、「集める」の欄には、断る値が無い（9.6） */}
        {state.switching === null || tab === 'change' || tab === 'focus' ? null : <p className="text-muted">{t.after}</p>}
        {tab === 'values' ? <Values state={state} text={text} /> : null}
        {tab === 'each' ? <EachElement state={state} view={view} text={text} /> : null}
        {tab === 'freq' ? <FrequencyTab player={player} act={act} text={text} /> : null}
        {tab === 'edge' ? <StrengthTab player={player} act={act} text={text} /> : null}
        {tab === 'focus' ? <FocusTab player={player} act={act} text={text} /> : null}
        {tab === 'change' ? <SwitchTab player={player} act={act} target={target} onTarget={setTarget} text={text} /> : null}
      </div>
    </Panel>
  );
}

interface TabProps {
  readonly state: State;
  readonly text: Text;
}

function Values({ state, text }: TabProps) {
  const t = text.values;
  const { before, now } = emissionsOf(state);
  const reading = readingOf(now);
  const { aligned, side, spill, gathers } = reading;
  const lack = lackOf(now, reading);
  const { elements, spacing, steer } = now.setting;
  const unwrapped = [before, now].flatMap((each) => (each === null ? [] : [each.setting]));
  const rows: readonly (readonly [label: string, value: ReactNode])[] = [
    // 前か後のどちらかが折り返していれば、前と後を並べる
    ...(unwrapped.some((each) => unwrappedPhaseOf(each) !== null) ? [[t.unwrapped, unwrapped.map((each) => degrees(rawPhaseOf(each))).join(` ${text.change} `)] as const] : []),
    [t.aligned, anglesText(text, aligned)],
    [t.side, peakText(text, side)],
    [t.spill, whenAll(text, now, peakText(text, spill))],
    [t.gathers, lack !== null ? text.looks.lacks[lack] : now.setting.focus !== undefined ? t.gathering.focused : gathers ? t.gathering.yes : t.gathering.no],
    [t.width, text.wavelengths(fixed((elements - 1) * spacing, 2))],
    [t.target, steer.by === 'angle' ? degrees(steer.angle) : t.byPhase],
  ];
  return (
    <dl className="value-list">
      {rows.map(([label, value]) => (
        <div key={label}>
          <dt className="text-muted">{label}</dt>
          <dd className="text-right tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
const rawPhaseOf = (setting: Setting): number => unwrappedPhaseOf(setting) ?? phaseOf(setting.spacing, setting.steer);

/** 素子ごとの、道のりの分・ずらした分・矢印の向き。和が見えるように、±180° に直さない */
function EachElement({ state, view: { look }, text }: TabProps & Pick<ValuesPanelProps, 'view'>) {
  const t = text.values;
  const { now } = emissionsOf(state);
  const { angle } = seenOf(now, look);
  return (
    <table className="each-table">
      <caption className="text-left text-muted">{t.eachOf(degrees(angle))}</caption>
      <thead>
        <tr>
          {t.columns.map((column) => (
            <th key={column} scope="col">
              {column}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {arrowsAt(now, angle).arrows.map(({ path, shift }, n) => (
          <tr key={n}>
            <th scope="row">{n}</th>
            {[path, shift, path + shift].map((value, index) => (
              <td key={index}>{degrees(value)}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
