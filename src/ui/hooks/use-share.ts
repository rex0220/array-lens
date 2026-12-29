import { useEffect, useRef, useState } from 'react';
import type { State } from '../../engine';
import { EXPERIMENTS } from '../../samples';
import { decodeShare, encodeShare, type Shared, type ShareProblem } from '../../share/url';
import { FIRST_VIEW, type View } from '../../share/view';
import type { Player } from '../model/player';
import { addressText, addressWith, clearAddress, useAddressChange } from './use-address';
import type { PlayerHandle } from './use-player';

// 共有 URL を開く・コピーする（SHR-01〜03、docs/architecture.md 4.13）。

/** 題名の下に出す知らせ。言語を替えられるように、文ではなく種類で持つ */
export type Notice =
  /** 開けなかった。isStart は、代わりに「正面」を出したか。偽なら、画面はそのまま */
  | { readonly kind: 'problem'; readonly problem: ShareProblem; readonly isStart: boolean }
  /** 自動でコピーできなかった */
  | { readonly kind: 'manual'; readonly address: string };

/** 何も書かれていない URL で開くもの */
export const START: Shared = { experiment: 'front-1', state: EXPERIMENTS.find(({ id }) => id === 'front-1')!.state, view: FIRST_VIEW, unit: 'sixteenth' };
/** `#` の後ろの文字を開く。だめなら、そのわけ */
function sharedIn(text: string): Shared | ShareProblem {
  if (text === '') return START;
  const result = decodeShare(text);
  return result.ok ? result.shared : result.problem;
}
/** ページを開いたときの画面 */
export function openPage(): { readonly opened: Shared; readonly notice: Notice | null } {
  const opened = sharedIn(addressText());
  return typeof opened === 'string' ? { opened: START, notice: { kind: 'problem', problem: opened, isStart: true } } : { opened, notice: null };
}

/** 知らせとコピーの結果を、出しておく間。実験を選ぶか、URL を開くか、設定を変えると、別のものになる */
interface Stay {
  /** 開くたびに、新しい写しになる（`openSession`） */
  readonly start: State;
  readonly setting: string;
}
const stayOf = ({ session: { start }, state: { setting } }: Player): Stay => ({ start, setting: JSON.stringify(setting) });
const isSameStay = (one: Stay, other: Stay): boolean => one.start === other.start && one.setting === other.setting;

export interface ShareHandle {
  readonly notice: Notice | null;
  readonly closeNotice: () => void;
  /**
   * いま見ているものの URL をコピーし、できたかを tell で知らせる。できなければ、知らせを出す。
   * 待つ間に、もう一度コピーするか、別のものを開くか、設定を変えたら、何も出さず、tell も呼ばない
   */
  readonly copy: (tell: (isCopied: boolean) => void) => void;
}
interface ShareOptions {
  readonly handle: Pick<PlayerHandle, 'player' | 'act'>;
  readonly view: View;
  /** ページを開いたときの知らせ */
  readonly first: Notice | null;
  /** 開いた後に、アドレスが変わって、別のものを開いた */
  readonly onOpen: (view: View) => void;
}

export function useShare({ handle: { player, act }, view, first, onOpen }: ShareOptions): ShareHandle {
  const { session, running } = player;
  const [told, setTold] = useState<{ readonly notice: Notice | null; readonly stay: Stay }>(() => ({ notice: first, stay: stayOf(player) }));
  const tell = (notice: Notice | null): void => setTold({ notice, stay: stayOf(player) });
  // 別のものに替わったら、描く前に消す
  if (told.notice !== null && !isSameStay(told.stay, stayOf(player))) tell(null);

  /** アドレスに書いてある記録と動き。どちらかが変わったら、アドレスから消す */
  const written = useRef({ session, running });
  useEffect(() => {
    if (written.current.session === session && written.current.running === running) return;
    written.current = { session, running };
    clearAddress();
  }, [session, running]);

  /** コピーの番号。替わっていたら、前のコピーの結果は出さない */
  const turn = useRef(0);
  useAddressChange((text) => {
    turn.current += 1;
    const opened = sharedIn(text);
    if (typeof opened === 'string') {
      tell({ kind: 'problem', problem: opened, isStart: false });
      return;
    }
    act((p) => p.open(opened.experiment, opened));
    written.current = { session: player.session, running: null };
    onOpen(opened.view);
  });

  const copy: ShareHandle['copy'] = (done) => {
    const mine = (turn.current += 1);
    const { experiment, state, unit } = player;
    const address = addressWith(encodeShare({ experiment, state, view, unit }));
    const stay = stayOf(player);
    const send = async (): Promise<void> => {
      let isCopied = true;
      try {
        await navigator.clipboard.writeText(address);
      } catch {
        isCopied = false; // 許されていないか、https でない
      }
      if (mine !== turn.current || !isSameStay(stay, stayOf(player))) return;
      tell(isCopied ? null : { kind: 'manual', address });
      done(isCopied);
    };
    void send();
  };
  return { notice: told.notice, closeNotice: () => tell(null), copy };
}
