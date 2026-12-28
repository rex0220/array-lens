import type { ReactNode } from 'react';
import { arrowsAt, emissionsOf, phaseOf, readingOf, type Setting, type State } from '../../engine';
import { seenOf, unwrappedPhaseOf } from '../../explain';
import { TABS, type View } from '../../share/view';
import type { Text } from '../../text';
import { degrees, fixed } from '../../text/format';
import { anglesText, peakText } from '../model/words';
import { Segments } from './Button';
import { Panel } from './Panel';

interface ValuesPanelProps {
  readonly state: State;
  readonly view: View;
  readonly onView: (change: Partial<View>) => void;
  readonly text: Text;
}

/** 詳しい値（UI-09、4.10）。切り替えの間は、後の向きの値を出し、そう断る */
export function ValuesPanel({ state, view, onView, text }: ValuesPanelProps) {
  const t = text.values;
  const { tab } = view;
  return (
    <Panel title={t.title} area="values" scrolls tools={<Segments label={t.title} current={tab} choices={TABS.map((key) => ({ key, label: t.tabs[key] }))} onChoose={(key) => onView({ tab: key })} />}>
      <div className="text-[0.8125rem] leading-5">
        {state.switching === null ? null : <p className="text-muted">{t.after}</p>}
        {tab === 'values' ? <Values state={state} text={text} /> : <EachElement state={state} view={view} text={text} />}
      </div>
    </Panel>
  );
}

function Values({ state, text }: Pick<ValuesPanelProps, 'state' | 'text'>) {
  const t = text.values;
  const { before, now } = emissionsOf(state);
  const { aligned, side, spill, gathers } = readingOf(now);
  const { elements, spacing, steer } = now.setting;
  const unwrapped = [before, now].flatMap((each) => (each === null ? [] : [each.setting]));
  const rows: readonly (readonly [label: string, value: ReactNode])[] = [
    // 前か後のどちらかが折り返していれば、前と後を並べる
    ...(unwrapped.some((each) => unwrappedPhaseOf(each) !== null) ? [[t.unwrapped, unwrapped.map((each) => degrees(rawPhaseOf(each))).join(` ${text.change} `)] as const] : []),
    [t.aligned, anglesText(text, aligned)],
    [t.side, peakText(text, side)],
    [t.spill, peakText(text, spill)],
    [t.gathers, gathers === null ? text.looks.lacks.beam : gathers ? t.gathering.yes : t.gathering.no],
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
function EachElement({ state, view: { look }, text }: Pick<ValuesPanelProps, 'state' | 'view' | 'text'>) {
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
