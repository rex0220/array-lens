import { useId, useRef } from 'react';
import { RANGES } from '../../engine';
import type { Text } from '../../text';
import { degrees } from '../../text/format';
import type { PlayerHandle } from '../hooks/use-player';
import { Button } from './Button';
import { Slider } from './Slider';

interface SwitchTabProps extends Pick<PlayerHandle, 'player' | 'act'> {
  /** 切り替える先の角度（度） */
  readonly target: number;
  readonly onTarget: (angle: number) => void;
  readonly text: Text;
}

/** 向きの切り替え（UI-10、4.10）。どの設定からでも、向きを選んで始められる */
export function SwitchTab({ player, act, target, onTarget, text }: SwitchTabProps) {
  const t = text.switching;
  const why = player.whyNotSwitch(target);
  const whyAt = useId();
  const start = useRef<HTMLButtonElement>(null);
  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <Slider label={t.target} range={RANGES.angle} value={target} written={degrees(target)} className="min-w-[min(15rem,100%)] flex-1" onSlide={onTarget} />
        <Button ref={start} whyAt={why === null ? undefined : whyAt} onClick={() => act((p) => p.switchTo(target))}>
          {t.start}
        </Button>
        {why === 'not-all-active' ? (
          <Button
            onClick={() => {
              act((p) => p.startAll());
              start.current?.focus(); // このボタンは無くなる
            }}
          >
            {t.all}
          </Button>
        ) : null}
        {why === 'focus' ? (
          <Button
            onClick={() => {
              act((p) => p.restoreFar());
              start.current?.focus(); // このボタンは無くなる
            }}
          >
            {text.focus.restore}
          </Button>
        ) : null}
        {why === 'frequency' ? (
          <Button
            onClick={() => {
              act((p) => p.restoreFrequency());
              start.current?.focus(); // このボタンは無くなる
            }}
          >
            {text.frequency.restore}
          </Button>
        ) : null}
      </div>
      <p id={whyAt}>{why === null ? t.before : t.why[why]}</p>
      {why === 'switching' ? <p className="text-muted">{t.during}</p> : null}
    </div>
  );
}
