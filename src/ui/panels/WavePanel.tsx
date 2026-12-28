import { emissionsOf, readingOf } from '../../engine';
import { type Show, SHOWS } from '../../share/view';
import type { Text } from '../../text';
import { degrees } from '../../text/format';
import type { PlayerHandle } from '../hooks/use-player';
import { Segments } from './Button';
import { Panel } from './Panel';
import { WaveFigure } from './WaveFigure';

interface WavePanelProps {
  readonly handle: PlayerHandle;
  readonly show: Show;
  readonly onShow: (show: Show) => void;
  readonly text: Text;
}

/** 大きい図の欄。波の図と、見せ方と、単純にした点（GEN-04、UI-07） */
export function WavePanel({ handle, show, onShow, text }: WavePanelProps) {
  const t = text.wave;
  const { main } = readingOf(emissionsOf(handle.player.state).now);
  return (
    <Panel
      title={t.title}
      area="figure"
      tools={
        <>
          <span aria-hidden="true" className="text-[0.8125rem] leading-6 font-semibold text-muted">
            {t.title}
          </span>
          <div className="ml-auto">
            <Segments label={t.show} current={show} choices={SHOWS.map((key) => ({ key, label: t.shows[key] }))} onChoose={onShow} />
          </div>
        </>
      }
    >
      <div className="flex h-full min-h-0 flex-col gap-1">
        <div className="min-h-0 flex-1">
          <WaveFigure handle={handle} show={show} name={t.name(main.length === 0 ? null : text.both(main.map(degrees)))} text={text} />
        </div>
        <p className="figure-note text-xs leading-4 text-muted">
          {show === 'wave' ? (
            <>
              <i className="key bg-crest" />
              {t.crest}
              <i className="key bg-trough outline outline-line" />
              {t.trough}
              <i className="key is-line bg-ink" />
              {t.top}　{t.dials}
            </>
          ) : (
            t.mean
          )}
          {t.notes[show]}
        </p>
      </div>
    </Panel>
  );
}
