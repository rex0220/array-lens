import type { Grating, StepUnit } from '../engine';
import type { ExperimentId } from '../samples';
import type { Show } from '../share/view';

// 画面の文（docs/architecture.md 4.2）。数は、書き方をそろえるため、文字にしてから渡す。

export const ja = {
  title: 'Array Lens',
  experiment: '実験',
  experiments: {
    'front-1': '正面',
    'steer-30-1': '30° に曲げる',
    'wide-1': '間隔が広すぎる',
    'cancel-1': '正面を消す',
    'switch-1': '向きを切り替えた瞬間',
  } satisfies Record<ExperimentId, string>,
  /** まだ作っていない欄 */
  pending: 'この欄は、まだ作っていません。',
  none: '無し',
  unsure: '決まらない',
  /** 2 つの値を並べる */
  both: (values: readonly string[]) => values.join(' と '),
  /** 切り替えの前と後（PHY-08） */
  change: '→',
  controls: {
    title: '操作',
    run: '▶ Run',
    pause: '⏸ Pause',
    stepBack: '◀ Step Back',
    step: 'Step ▶',
    reset: 'Reset',
    resetNote: '実験の初めの状態に戻します。Step Back で取り消せます。',
    more: 'ほかの操作',
    unit: '1 区間',
    unitNote: 'Step で進む長さ',
    units: { element: '素子を足す', sixteenth: '1/16 周期', period: '1 周期' } satisfies Record<StepUnit, string>,
    one: '1 個から',
    oneNote: '波を出す素子を 1 個に戻します。Step で 1 つずつ足せます。',
    speed: '1 秒に',
    speeds: { 0.25: '1/4', 0.5: '1/2', 1: '1' },
    periods: '周期',
    time: (periods: string) => `時刻 ${periods} 周期`,
    sinceSwitch: (periods: string) => `切り替えから ${periods} 周期`,
    /** 押せないわけ（UI-12） */
    why: {
      atStart: '記録の先頭なので、これより前には戻れません。',
      allActive: '素子を全部出しているので、もう足せません。「1 個から」で始められます。',
      onlyOne: 'もう、1 個だけです。',
      isFirst: 'もう、実験の初めの状態です。',
      notSwitching: '向きを切り替えている間だけ選べます。落ち着いた波は、1 周期で元に戻るためです。',
    },
  },
  sliders: { angle: '目標の角度', phase: '位相差', spacing: '間隔', elements: '素子の数', active: '出す素子' },
  /** 間隔の読み上げ */
  wavelengths: (count: string) => `${count} 波長`,
  /** 出している数と、全部の数 */
  outOf: (active: number, elements: number) => `${active}/${elements}`,
  story: { title: '解説' },
  values: { title: '詳しい値' },
  wave: {
    title: '波の図',
    /** 図の読み上げの名前。beam は、ビームが無ければ `null` */
    name: (beam: string | null) => (beam === null ? '波の図。ビームは無し' : `波の図。ビームの向き ${beam}`),
    show: '見せ方',
    shows: { wave: '波', mean: '平均の強さ' } satisfies Record<Show, string>,
    crest: '山',
    trough: '谷',
    top: '山の頂上',
    dials: '下の針は、素子ごとの波のずれ。真上が山です。',
    mean: '明るさは、振れ幅（強さの平方根）に比例します。切り替えの間は、いま届いている波が続くとしたときの平均です。',
    /** 単純にした点（GEN-04、UI-07、PHY-06） */
    notes: {
      wave: '遠くで弱まる分は、戻しています。素子のすぐ近くは、いちばん濃い色で止めます。裏側にも同じ波が出ますが、描いていません。',
      mean: '遠くで弱まる分は、戻しています。素子のすぐ近くは、いちばん明るい色で止めます。裏側にも同じ波が出ますが、描いていません。',
    } satisfies Record<Show, string>,
    front: '新しい波の先',
  },
  meters: {
    title: '計測',
    beam: 'ビームの向き',
    phase: '位相差',
    width: 'ビームの幅',
    side: 'サイドローブ',
    grating: '別の向きのビーム',
    gratings: { none: '無し', spilling: '端に出かかっている', appears: 'ある' } satisfies Record<Grating, string>,
    look: '見る向きの強さ',
    zero: 'ほぼ 0',
  },
};

export type Text = typeof ja;
