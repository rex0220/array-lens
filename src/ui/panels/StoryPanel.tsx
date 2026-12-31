import { useMemo } from 'react';
import { explain } from '../../explain';
import type { View } from '../../share/view';
import { tellGuide, tellStory, type Text } from '../../text';
import { unbroken } from '../../text/format';
import type { PlayerHandle } from '../hooks/use-player';
import { useTop } from '../hooks/use-top';
import { guideOf } from '../model/guide';
import { Panel } from './Panel';

interface StoryPanelProps extends Pick<PlayerHandle, 'player'> {
  readonly view: View;
  /** 狭い窓で、「ほかの操作」を開いているか */
  readonly isMoreOpen: boolean;
  readonly text: Text;
}

/**
 * 解説（UI-08、4.11）。何を書くかは src/explain/、文は src/text/ が決める。
 * 実験の初めの設定のままなら、題のすぐ下に見どころを出し、2 段落めは出さない（UI-14、5.4）。
 * 読み上げでは知らせない。知らせると、動いている間、読み上げが続く
 */
export function StoryPanel({ player, view, isMoreOpen, text }: StoryPanelProps) {
  const { setting, active, switching } = player.state;
  const { look } = view;
  const story = useMemo(() => explain({ setting, active, switching }, look), [setting, active, switching, look]); // 時刻が進んだだけでは、変わらない
  const { title, paragraphs } = useMemo(() => tellStory(story, text), [story, text]);
  const guide = guideOf(player, view, isMoreOpen);
  const told = guide && tellGuide(guide, text);
  const body = useTop(`${story.scene.kind} ${guide?.experiment ?? ''}`);
  return (
    <Panel title={text.story.title} heading={unbroken(title)} isStrong area="story" scrolls>
      <div ref={body} className="text-[0.8125rem] leading-[1.45]">
        {told === null ? null : (
          <p data-part="guide">
            {unbroken(told.body)}
            {/* つまみを隠すのと同じ境目で隠す（ControlPanel、AD-28） */}
            {told.inNarrow === '' ? null : <span className="md:hidden">{unbroken(told.inNarrow)}</span>}
          </p>
        )}
        {(told === null ? paragraphs : paragraphs.slice(0, 1)).map((paragraph, i) => (
          <p key={i} className={i === 0 && told === null ? '' : 'mt-1'}>
            {unbroken(paragraph)}
          </p>
        ))}
      </div>
    </Panel>
  );
}
