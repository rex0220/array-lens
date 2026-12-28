import { type ReactNode, useId } from 'react';

const TONES = {
  usual: 'border-line text-ink not-aria-disabled:hover:bg-raised',
  run: 'border-ok text-ok not-aria-disabled:hover:bg-ok/15',
} as const;

/** 押せないわけ。重ねるか、フォーカスを移すと出す（layout.css）。読み上げでは、ボタンの説明になる */
function Why({ id, children }: { readonly id: string; readonly children: string }) {
  return (
    <span id={id} aria-hidden="true" className="why rounded border border-changed bg-raised px-2 py-1 text-xs leading-4.5 font-normal text-ink">
      {children}
    </span>
  );
}
/** 押せないボタンの属性。`disabled` にすると、押したばかりのボタンからキーボードの位置が外れ、わけも読めないので、`aria-disabled` にする */
const blocked = (why: string | undefined, id: string) => (why === undefined ? {} : { 'aria-disabled': true, 'aria-describedby': id });

interface ButtonProps {
  readonly onClick: () => void;
  /** 押せないわけ。省くと、押せる */
  readonly why?: string | undefined;
  /** 目立たせる操作（Run） */
  readonly tone?: keyof typeof TONES;
  /** 重ねると出す説明 */
  readonly note?: string | undefined;
  readonly className?: string;
  readonly children: ReactNode;
}

/** 操作のボタン。形は、ほかの Lens にそろえる（UI-12） */
export function Button({ onClick, why, tone = 'usual', note, className = '', children }: ButtonProps) {
  const id = useId();
  return (
    <button
      type="button"
      onClick={why === undefined ? onClick : undefined}
      title={why === undefined ? note : undefined}
      {...blocked(why, id)}
      className={`rounded border px-2 py-1 text-sm font-semibold whitespace-nowrap aria-disabled:cursor-not-allowed aria-disabled:border-line aria-disabled:text-faint ${TONES[tone]} ${className}`}
    >
      {children}
      {why === undefined ? null : <Why id={id}>{why}</Why>}
    </button>
  );
}

interface Choice<T> {
  readonly key: T;
  readonly label: string;
  /** 選べないわけ。省くと、選べる */
  readonly why?: string | undefined;
}
interface SegmentsProps<T> {
  readonly label: string;
  readonly choices: readonly Choice<T>[];
  readonly current: T;
  readonly onChoose: (key: T) => void;
}

/** 区切り線でつないだ、1 列のボタン。1 つを選ぶ */
export function Segments<T extends string | number>({ label, choices, current, onChoose }: SegmentsProps<T>) {
  const id = useId();
  return (
    <div role="group" aria-label={label} className="flex max-w-full flex-wrap overflow-hidden rounded border border-line">
      {choices.map(({ key, label: text, why }) => (
        <button
          key={key}
          type="button"
          aria-pressed={key === current}
          onClick={why === undefined ? () => onChoose(key) : undefined}
          {...blocked(why, `${id}${key}`)}
          className={`border-line px-1.5 text-[0.8125rem] leading-5.5 font-semibold whitespace-nowrap not-first:border-l focus-visible:-outline-offset-2 aria-disabled:cursor-not-allowed aria-disabled:text-faint ${key === current ? 'bg-here/20 text-here underline underline-offset-4' : 'text-ink not-aria-disabled:hover:bg-raised'}`}
        >
          {text}
          {why === undefined ? null : <Why id={`${id}${key}`}>{why}</Why>}
        </button>
      ))}
    </div>
  );
}
