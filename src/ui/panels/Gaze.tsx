import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { emissionsOf, readingOf, type State } from '../../engine';
import type { Show } from '../../share/view';
import type { Text } from '../../text';
import { useAddressChange } from '../hooks/use-address';
import { useAwake } from '../hooks/use-awake';
import { useIsCalm } from '../hooks/use-calm';
import { useGaze } from '../hooks/use-gaze';
import { anglesText } from '../model/words';
import { type Brush, WaveCanvas } from './WaveFigure';

interface GazeProps {
  readonly brush: Brush;
  readonly show: Show;
  readonly speed: number;
  readonly text: Text;
}

/** 「眺める」のボタン（UI-11、4.12）。onStart では、再生を止める */
export function GazeButton({ onStart, ...props }: GazeProps & { readonly onStart: () => void }) {
  const button = useRef<HTMLButtonElement>(null);
  const [isOpen, setIsOpen] = useState(false);
  const { open, note } = props.text.gaze;
  return (
    <>
      <button
        ref={button}
        type="button"
        aria-haspopup="dialog"
        title={note}
        onClick={() => {
          onStart();
          setIsOpen(true);
        }}
        className="rounded border border-line px-1.5 text-[0.8125rem] leading-5.5 font-semibold whitespace-nowrap hover:bg-raised"
      >
        {open}
      </button>
      {/* 図の欄の並びの決まりが掛からないように、ページの終わりに置く */}
      {isOpen
        ? createPortal(
            <GazeDialog
              {...props}
              onClose={() => {
                setIsOpen(false);
                button.current?.focus({ preventScroll: true });
              }}
            />,
            document.body,
          )
        : null}
    </>
  );
}

/** 波の上に書く字の地 */
const LABEL = 'rounded border border-line bg-panel/85 px-2.5 py-1 text-sm font-semibold';

/** ビームの向き。切り替えの間は、前と後を並べる */
function beamText(state: State, text: Text): string {
  const { before, now } = emissionsOf(state);
  return [before, now].flatMap((each) => (each === null ? [] : [anglesText(text, readingOf(each).main)])).join(` ${text.change} `);
}

/**
 * 窓いっぱいの波。描かれたら開き、閉じたら onClose を呼ぶので、親が外す。
 * ブラウザーの `<dialog>` を `showModal()` で開く。後ろの操作を止めることと、Esc で閉じることは、ブラウザーに任せる。
 */
function GazeDialog({ brush, show, speed, text, onClose }: GazeProps & { readonly onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const isFinished = useRef(false);
  /** 指かマウスで、文字と「戻る」が消えている間に押したか。指では、押してすぐに出した「戻る」に、そのままクリックが届く */
  const isBlind = useRef(false);
  const state = useGaze(speed);
  const isCalm = useIsCalm();
  const [isAwake, wake] = useAwake();
  const [isOnBack, setIsOnBack] = useState(false);

  useEffect(() => {
    const { current } = dialog;
    // StrictMode は、この処理を 2 回行う。後始末で閉じると、close が来て、親が外してしまう
    if (current === null || current.open) return;
    current.showModal();
    current.focus(); // 「戻る」に置くと、いつまでも消えない
  }, []);

  /** 閉じて、すぐに親に知らせる。close の出来事は後から届く */
  const finish = (): void => {
    if (isFinished.current) return;
    isFinished.current = true;
    dialog.current?.close();
    onClose();
  };
  useAddressChange(finish); // 別の URL を開くか、開けないことを知らせるので、終える（4.12）

  const beam = useMemo(() => beamText(state, text), [state.setting, state.switching?.from, text]);
  const isShown = isAwake || isOnBack;
  return (
    <dialog
      ref={dialog}
      tabIndex={-1}
      aria-label={text.gaze.title}
      onCancel={finish}
      onClose={finish}
      onPointerMove={wake}
      onPointerDown={() => {
        isBlind.current = !isShown;
        wake();
      }}
      onKeyDown={wake}
      className={`fixed inset-0 m-0 size-full max-h-none max-w-none overflow-hidden bg-canvas p-0 text-ink outline-none ${isShown ? '' : 'cursor-none'}`}
    >
      {/* 下の端（アレイの側）と左右の真ん中を合わせ、窓を余らせないように広げる。はみ出した分は切る */}
      <div role="img" aria-label={text.wave.name(beam)} className="size-full">
        <WaveCanvas brush={brush} state={state} show={isCalm ? 'mean' : show} className="block size-full object-cover object-bottom" />
      </div>
      {/* 狭い窓では、「戻る」を次の行に送る */}
      <div data-part="notes" className={`pointer-events-none absolute inset-x-3 top-3 flex flex-wrap gap-2 transition-opacity duration-300 ${isShown ? '' : 'opacity-0'}`}>
        <p className={`${LABEL} tabular-nums`}>{text.gaze.beam(beam)}</p>
        <button
          type="button"
          onClick={({ detail }) => {
            if (isBlind.current && detail > 0) isBlind.current = false; // 初めの 1 回は、出すだけ。キーと読み上げソフトから押すと、detail は 0
            else finish();
          }}
          onFocus={() => setIsOnBack(true)}
          onBlur={() => setIsOnBack(false)}
          className={`${LABEL} ml-auto hover:bg-raised ${isShown ? 'pointer-events-auto' : ''}`}
        >
          {text.gaze.back}
        </button>
      </div>
    </dialog>
  );
}
