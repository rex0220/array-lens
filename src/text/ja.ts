import type { Grating, StepUnit, SwitchRefusal } from '../engine';
import type { Follow } from '../explain';
import type { ExperimentId } from '../samples';
import type { FigureKey, Show, Tab } from '../share/view';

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
  /** とても弱い強さ */
  zero: 'ほぼ 0',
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
  sliders: { angle: '目標の角度', phase: '位相差', spacing: '間隔', elements: '素子の数', active: '出す素子', look: '見る向き' },
  /** 間隔の読み上げ */
  wavelengths: (count: string) => `${count} 波長`,
  /** 出している数と、全部の数 */
  outOf: (active: number, elements: number) => `${active}/${elements}`,
  story: { title: '解説' },
  figures: {
    choose: '大きく見る図',
    titles: { wave: '波の図', pattern: '放射パターン', arrows: '矢印の足し算' } satisfies Record<FigureKey, string>,
  },
  /** 見る向きの決め方（4.9） */
  looks: {
    title: '見る向き',
    names: { beam: 'ビーム', zero: '消える向き', side: 'サイドローブ' } satisfies Record<Follow, string>,
    /** 選べないわけ */
    why: { zero: 'いまの設定では、強さが 0 になる向きがありません。', side: 'いまの設定では、サイドローブがありません。' } satisfies Record<Exclude<Follow, 'beam'>, string>,
    /** 無いもの。見る向きの横に書く */
    lacks: { beam: 'ビームは無し', zero: '消える向きは無し', side: 'サイドローブは無し' } satisfies Record<Follow, string>,
    /** 見ている向きと、その強さ */
    line: (angle: string, level: string, lacks: readonly string[]) => `見る向き ${angle}${lacks.length === 0 ? '' : `（${lacks.join('、')}）`}: ${level}`,
  },
  wave: {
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
  pattern: {
    name: (look: string) => `放射パターン。${look}`,
    /** 単純にした点（PHY-05・06） */
    note: '十分に遠い所での強さ（dB）。波の図の範囲は近いので、同じにはなりません。裏側にも同じ形で出ますが、描いていません。押した向きが「見る向き」になります。',
    before: '破線は、切り替えの前です。',
  },
  arrows: {
    name: (look: string) => `矢印の足し算。${look}`,
    each: '素子 1 つの波',
    sum: '足した波',
    note: '時刻で回る分は止めて、素子 0 を右向きに固定しています。',
    /** 隣との差。道のりとずらした分が打ち消し合うと、そろう（GEN-01） */
    gap: (path: string, shift: string, total: string) => `隣との差: 道のり ${path} ＋ ずらした分 ${shift} ＝ ${total}`,
    same: (total: string, same: string) => `${total} は、${same} と同じ向き`,
    alone: '出している素子は 1 個なので、足す相手がありません',
  },
  values: {
    title: '詳しい値',
    tabs: { values: '値', each: '素子ごと', switch: '切り替え' } satisfies Record<Tab, string>,
    /** 切り替えの間の断り */
    after: '切り替えた後の値です。',
    unwrapped: '折り返す前の位相差',
    aligned: 'そろう向き',
    side: 'いちばん強いサイドローブ',
    spill: '端に出かかっている強さ',
    gathers: '波の図の中で、ビームにまとまるか',
    gathering: { yes: 'まとまる', no: 'まとまらない' },
    width: 'アレイの幅',
    target: '目標の角度',
    byPhase: '位相差で操作中',
    /** 素子ごとの表の、上に書く文 */
    eachOf: (look: string) => `${look} の向きで、素子 0 とくらべた角度です。`,
    columns: ['素子', '道のりの分', 'ずらした分', '矢印の向き'],
  },
  /** 向きの切り替え（UI-10、PHY-07・08） */
  switching: {
    target: '切り替える先の角度',
    start: '切り替えて動かす',
    all: '全部出す',
    /** 始める前の説明 */
    before: '波の図で、変化が波の速さで広がる様子を見られます。ふだんは、設定を変えると、図の全体がすぐに変わります。実物では、位相を変える部品にも、少し時間がかかります。',
    /** 始められないわけ */
    why: {
      switching: 'いまは、切り替えの途中です。終わると、次の切り替えを始められます。',
      'not-all-active': '素子を一部だけ出しているので、始められません。「全部出す」を押すと、始められます。',
      'same-phase': 'いまと同じ位相差になるので、切り替えても何も変わりません。ほかの角度を選んでください。',
    } satisfies Record<SwitchRefusal, string>,
    during: '止めると、新しい波の先が点線で出ます。その外は、まだ前の波だけです。白い線の無い帯では、前の波と新しい波が混ざっています。素子ごとに場所が違い、波の着く時がずれるためです。途中で設定を変えると、切り替えは終わります。',
  },
  /** 眺める（UI-11） */
  gaze: {
    title: '眺める',
    open: '⛶ 眺める',
    note: '窓いっぱいの波の図で、ビームの向きが順に変わり続けます。',
    back: '戻る（Esc）',
    beam: (angle: string) => `ビームの向き ${angle}`,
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
  },
};

export type Text = typeof ja;
