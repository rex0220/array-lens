import { useMemo } from 'react';
import type { State } from '../../engine';
import { explain, type Look } from '../../explain';
import { tellStory, type Text } from '../../text';
import { unbroken } from '../../text/format';
import { useTop } from '../hooks/use-top';
import { Panel } from './Panel';

/** 解説（UI-08、4.11）。何を書くかは src/explain/、文は src/text/ が決める。読み上げでは知らせない。知らせると、動いている間、読み上げが続く */
export function StoryPanel({ state, look, text }: { readonly state: State; readonly look: Look; readonly text: Text }) {
  const { setting, active, switching } = state;
  const story = useMemo(() => explain({ setting, active, switching }, look), [setting, active, switching, look]); // 時刻が進んだだけでは、変わらない
  const { title, paragraphs } = useMemo(() => tellStory(story, text), [story, text]);
  const body = useTop(story.scene.kind);
  return (
    <Panel title={text.story.title} heading={unbroken(title)} isStrong area="story" scrolls>
      <div ref={body} className="text-[0.8125rem] leading-[1.45]">
        {paragraphs.map((paragraph, i) => (
          <p key={i} className={i === 0 ? '' : 'mt-1'}>
            {unbroken(paragraph)}
          </p>
        ))}
      </div>
    </Panel>
  );
}
