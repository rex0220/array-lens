import { useState } from 'react';
import type { Show } from '../share/view';
import { ja } from '../text';
import { usePlayer } from './hooks/use-player';
import { ControlPanel } from './panels/ControlPanel';
import { Header } from './panels/Header';
import { MetersPanel } from './panels/MetersPanel';
import { Panel } from './panels/Panel';
import { WavePanel } from './panels/WavePanel';

/** 画面の全体（docs/architecture.md 4.5）。並びは layout.css が決める */
export function App() {
  const handle = usePlayer('front-1');
  const { player, act } = handle;
  const [show, setShow] = useState<Show>('wave');
  const text = ja;
  const pending = <p className="text-[0.8125rem] text-faint">{text.pending}</p>;
  return (
    <div className="page">
      <Header text={text} experiment={player.experiment} onExperiment={(next) => act((p) => p.open(next))} />
      <ControlPanel player={player} act={act} text={text} />
      <main className="screen">
        <div className="lead">
          <Panel title={text.story.title} area="story" scrolls>
            {pending}
          </Panel>
          <WavePanel handle={handle} show={show} onShow={setShow} text={text} />
        </div>
        {/* 放射パターンと、矢印の足し算の場所（4.17 の 2） */}
        <div className="minis">
          <div className="rounded-md border border-line bg-panel px-2.5 py-1.5">{pending}</div>
          <div className="rounded-md border border-line bg-panel px-2.5 py-1.5">{pending}</div>
        </div>
        <Panel title={text.values.title} area="values" scrolls>
          {pending}
        </Panel>
        <MetersPanel state={player.state} text={text} />
      </main>
    </div>
  );
}
