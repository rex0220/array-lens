import { useState } from 'react';
import { FIRST_VIEW, type View } from '../share/view';
import { TEXTS } from '../text';
import { useLanguage } from './hooks/use-language';
import { usePlayer } from './hooks/use-player';
import { ControlPanel } from './panels/ControlPanel';
import { FigurePanel, MiniFigures } from './panels/Figures';
import { Header } from './panels/Header';
import { MetersPanel } from './panels/MetersPanel';
import { StoryPanel } from './panels/StoryPanel';
import { ValuesPanel } from './panels/ValuesPanel';
import { createBrush } from './panels/WaveFigure';

/** 画面の全体（docs/architecture.md 4.5）。並びは layout.css が決める */
export function App() {
  const handle = usePlayer('front-1');
  const { player, act } = handle;
  const [view, setView] = useState(FIRST_VIEW);
  const change = (part: Partial<View>): void => setView((before) => ({ ...before, ...part }));
  const [brush] = useState(createBrush);
  const [language, setLanguage] = useLanguage();
  const text = TEXTS[language];
  const { look } = view;
  return (
    <div className="page">
      <Header
        text={text}
        language={language}
        onLanguage={setLanguage}
        experiment={player.experiment}
        onExperiment={(next) => {
          act((p) => p.open(next));
          change({ look: FIRST_VIEW.look }); // ほかの見え方は、変えない（4.4）
        }}
      />
      <ControlPanel player={player} act={act} look={look} onLook={(next) => change({ look: next })} text={text} />
      <main className="screen">
        <div className="lead">
          <StoryPanel state={player.state} look={look} text={text} />
          <FigurePanel handle={handle} brush={brush} view={view} onView={change} text={text} />
        </div>
        <MiniFigures handle={handle} brush={brush} view={view} text={text} />
        <ValuesPanel player={player} act={act} view={view} onView={change} text={text} />
        <MetersPanel state={player.state} look={look} text={text} />
      </main>
    </div>
  );
}
