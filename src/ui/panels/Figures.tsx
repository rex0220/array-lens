import type { ReactNode } from 'react';
import { arrowsAt, type Emission, type Emissions, ratioOf, readingOf } from '../../engine';
import { type Follow, FOLLOWS, gapOf, lackOf, type Look, seenOf } from '../../explain';
import { type FigureKey, FIGURES, SHOWS, type View } from '../../share/view';
import type { Text } from '../../text';
import { degrees } from '../../text/format';
import { type PlayerHandle, useEmissions } from '../hooks/use-player';
import { anglesText, lookText } from '../model/words';
import { ArrowsFigure } from './ArrowsFigure';
import { Segments } from './Button';
import { GazeButton } from './Gaze';
import { Panel } from './Panel';
import { PatternFigure } from './PatternFigure';
import { type Brush, WaveFigure } from './WaveFigure';

interface FiguresProps {
  readonly handle: PlayerHandle;
  readonly brush: Brush;
  readonly view: View;
  readonly onView: (change: Partial<View>) => void;
  readonly text: Text;
}

/** 大きい図の欄。図を選ぶボタンと、図と、単純にした点（GEN-04、UI-04・07） */
export function FigurePanel({ handle, brush, view, onView, text }: FiguresProps) {
  const { figure, show, look } = view;
  const emissions = useEmissions(handle);
  const { now } = emissions;
  const { titles } = text.figures;
  return (
    <Panel
      title={titleOf(figure, now, text)}
      area="figure"
      tools={
        <>
          <Segments label={text.figures.choose} current={figure} choices={FIGURES.map((key) => ({ key, label: titles[key] }))} onChoose={(key) => onView({ figure: key })} />
          <div className="ml-auto flex max-w-full flex-wrap gap-x-2 gap-y-1">
            {figure === 'wave' ? (
              <>
                <Segments label={text.wave.show} current={show} choices={SHOWS.map((key) => ({ key, label: text.wave.shows[key] }))} onChoose={(key) => onView({ show: key })} />
                <GazeButton brush={brush} show={show} speed={handle.player.speed} onStart={() => handle.act((p) => p.pause())} text={text} />
              </>
            ) : (
              <Looks emission={now} look={look} onLook={(next) => onView({ look: next })} text={text} />
            )}
          </div>
        </>
      }
    >
      <div className="flex h-full min-h-0 flex-col gap-1">
        <div className="min-h-0 flex-1">
          <Figure figure={figure} handle={handle} brush={brush} view={view} onLook={(angle) => onView({ look: angle })} isSmall={false} text={text} />
        </div>
        {figure === 'arrows' ? <SumLines emission={now} look={look} text={text} /> : null}
        <p className="figure-note scroll-pane shrink-0 text-xs leading-4 text-muted">
          <Notes view={view} emissions={emissions} text={text} />
        </p>
      </div>
    </Panel>
  );
}

/** 図の題。集めている間の放射パターンは、その距離での強さになるので、題を替える。図を選ぶボタンの名前は変えない（UI-24） */
const titleOf = (figure: FigureKey, { setting: { focus } }: Emission, text: Text): string => (figure === 'pattern' && focus !== undefined ? text.pattern.around(String(focus)) : text.figures.titles[figure]);

/** 選んでいない 2 つの図。広い窓だけに出る（layout.css） */
export function MiniFigures(props: Omit<FiguresProps, 'onView'>) {
  const { now } = useEmissions(props.handle);
  return (
    <div className="minis">
      {FIGURES.filter((key) => key !== props.view.figure).map((key) => (
        <Panel key={key} title={titleOf(key, now, props.text)}>
          <Figure figure={key} {...props} isSmall />
        </Panel>
      ))}
    </div>
  );
}

interface FigureProps extends Omit<FiguresProps, 'onView'> {
  readonly figure: FigureKey;
  readonly onLook?: (angle: number) => void;
  readonly isSmall: boolean;
}

/** 図 1 つ。どの図も、同じ描き替えのときの同じ状態から描く（UI-03） */
function Figure({ figure, handle, brush, view: { show, look }, onLook, isSmall, text }: FigureProps) {
  const emissions = useEmissions(handle);
  const { now } = emissions;
  const seen = seenOf(now, look);
  const { angle } = seen;
  if (figure === 'wave') {
    const reading = readingOf(now);
    const lack = lackOf(now, reading);
    return <WaveFigure handle={handle} brush={brush} show={show} angle={angle} onLook={onLook} isSmall={isSmall} name={lack === null ? text.wave.name(anglesText(text, reading.main)) : text.wave.lacks[lack]} text={text} />;
  }
  const name = text[figure].name(lookText(text, now, look, seen, arrowsAt(now, angle)));
  return figure === 'pattern' ? <PatternFigure emissions={emissions} angle={angle} onLook={onLook} isSmall={isSmall} name={name} /> : <ArrowsFigure emission={now} angle={angle} isSmall={isSmall} name={name} />;
}

interface LooksProps {
  readonly emission: Emission;
  readonly look: Look;
  readonly onLook: (look: Look) => void;
  readonly text: Text;
}

/** 見る向きの決め方を選ぶ（4.9）。いまの設定に無いものは、押せない */
function Looks({ emission, look, onLook, text }: LooksProps) {
  const { title, names, why } = text.looks;
  const whyOf = (key: Follow): string | undefined => (key !== 'beam' && seenOf(emission, key).isMissing ? why[key] : undefined);
  return <Segments<Look> label={title} current={look} choices={FOLLOWS.map((key) => ({ key, label: names[key], why: whyOf(key) }))} onChoose={onLook} />;
}

/** 矢印の図の下の 3 行。使わない行の場所も取り、図の大きさが変わらないようにする（4.8） */
function SumLines({ emission, look, text }: Omit<LooksProps, 'onLook'>) {
  const t = text.arrows;
  const seen = seenOf(emission, look);
  const sum = arrowsAt(emission, seen.angle);
  const gap = gapOf(sum);
  const isVaried = emission.setting.focus !== undefined && sum.arrows.length > 2; // 2 本なら、差は 1 つの値（P107）
  return (
    <div className="sum-lines shrink-0 text-center tabular-nums">
      <p className="font-semibold">{lookText(text, emission, look, seen, sum)}</p>
      <p>{gap === null ? t.alone : isVaried ? t.varies : t.gap(degrees(gap.path), degrees(gap.shift), degrees(gap.total))}</p>
      <p className="text-muted">{gap === null || gap.same === null || isVaried ? null : t.same(degrees(gap.total), degrees(gap.same))}</p>
    </div>
  );
}

/** 図の見かたと、単純にした点 */
function Notes({ view: { figure, show }, emissions: { before, now }, text }: Pick<FiguresProps, 'view' | 'text'> & { readonly emissions: Emissions }): ReactNode {
  const { edge, focus } = now.setting;
  const isTapered = edge !== undefined;
  if (figure === 'pattern') {
    const t = text.pattern;
    if (focus !== undefined) return t.far + text.gap + t.aroundNote;
    const isShifted = ratioOf(now.setting) !== 1;
    const line = before !== null ? t.before : isShifted && isTapered ? t.both : isShifted ? t.original : isTapered ? t.even : null;
    return line === null ? t.note : line + text.gap + t.note;
  }
  if (figure === 'arrows') {
    return (
      <>
        <i className="key is-line bg-arrow" />
        {text.arrows.each}
        <i className="key bg-here/55" />
        {text.arrows.sum}　{text.arrows.note}
      </>
    );
  }
  const t = text.wave;
  if (show === 'mean') return t.mean + text.gap + t.notes.mean;
  return (
    <>
      <i className="key bg-crest" />
      {t.crest}
      <i className="key bg-trough outline outline-line" />
      {t.trough}
      <i className="key is-line bg-ink" />
      {t.top}　{(isTapered ? t.hands : t.dials) + text.gap + t.notes.wave}
    </>
  );
}
